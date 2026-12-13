// Salut Marcel — réception du formulaire de contact (sans cookie, sans service tiers)

const METIERS = new Set([
  'Automobile — Garage mécanique',
  'Automobile — Carrosserie',
  'Automobile — Garage voitures de collection',
  'Automobile — Mécanicien à domicile',
  'Automobile — Moto / deux-roues',
  'Hébergement & tourisme — Gîte',
  "Hébergement & tourisme — Chambres d'hôtes",
  'Hébergement & tourisme — Location saisonnière',
  'Hébergement & tourisme — Hôtel / camping',
  'Immobilier — Propriétaire bailleur',
  'Immobilier — Gestion locative / agence',
  'Immobilier — Conciergerie',
  'Artisans du bâtiment — Plombier / chauffagiste',
  'Artisans du bâtiment — Électricien',
  'Artisans du bâtiment — Maçon / gros œuvre',
  'Artisans du bâtiment — Menuisier / charpentier',
  'Artisans du bâtiment — Peintre / plaquiste',
  'Artisans du bâtiment — Couvreur',
  'Artisans du bâtiment — Multi-services / rénovation',
  'Autres activités — Commerce',
  'Autres activités — Services à la personne',
  'Autres activités — Autre métier',
]);
const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;

function reply(request, status, body) {
  const wantsJson = (request.headers.get('Accept') || '').includes('application/json')
    || (request.headers.get('Content-Type') || '').includes('application/json');
  if (wantsJson) {
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
  // Envoi sans JavaScript : retour sur la page avec un message
  const target = body.ok ? '/merci.html' : '/#contact';
  return Response.redirect(new URL(target, request.url).toString(), 303);
}

async function readFields(request) {
  const type = request.headers.get('Content-Type') || '';
  if (type.includes('application/json')) return await request.json();
  const fd = await request.formData();
  return Object.fromEntries(fd);
}

const clean = (v, max) => String(v ?? '').replace(/\r/g, '').trim().slice(0, max);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/contact') return new Response('Not found', { status: 404 });
    if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });

    // Uniquement depuis le site
    const origin = request.headers.get('Origin');
    if (origin && !/^https:\/\/(www\.)?salutmarcel\.fr$/.test(origin)) {
      return reply(request, 403, { ok: false, error: 'origin' });
    }
    if (Number(request.headers.get('Content-Length') || 0) > 20000) {
      return reply(request, 413, { ok: false, error: 'too_large' });
    }

    let f;
    try { f = await readFields(request); } catch { return reply(request, 400, { ok: false, error: 'bad_request' }); }

    // Anti-spam : champ piège rempli, ou formulaire envoyé en moins de 3 secondes
    const started = Number(f.t || 0);
    if (clean(f.site_web, 200) || (started && Date.now() - started < 3000)) {
      return reply(request, 200, { ok: true }); // on fait semblant, sans rien envoyer
    }

    const nom = clean(f.nom, 120).replace(/\n/g, ' ');
    const email = clean(f.email, 160).replace(/\n/g, '');
    const metier = clean(f.metier, 60);
    const metierAutre = clean(f.metier_autre, 80).replace(/\n/g, ' ');
    const message = clean(f.message, 4000);
    if (!nom || !EMAIL_RE.test(email) || !METIERS.has(metier) || message.length < 5) {
      return reply(request, 422, { ok: false, error: 'invalid' });
    }
    if (!env.CONTACT_TO) return reply(request, 500, { ok: false, error: 'not_configured' });

    const text = [
      'Nouveau message depuis salutmarcel.fr',
      '',
      `Nom : ${nom}`,
      `E-mail : ${email}`,
      `Activité : ${metier}${metierAutre ? ` (${metierAutre})` : ''}`,
      '',
      'Message :',
      message,
      '',
      '—',
      'Répondez directement à cet e-mail pour lui écrire.',
    ].join('\n');

    try {
      await env.CONTACT.send({
        to: env.CONTACT_TO,
        from: { email: env.FROM_ADDRESS, name: 'Salut Marcel — site' },
        replyTo: { email, name: nom },
        subject: `Nouveau contact Salut Marcel — ${metierAutre || metier.split(' — ').pop()} — ${nom}`,
        text,
      });
    } catch (err) {
      console.error('send_failed', err && err.code, err && err.message);
      return reply(request, 502, { ok: false, error: 'send_failed' });
    }
    return reply(request, 200, { ok: true });
  },
};
