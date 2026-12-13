// Salut Marcel — interactions + scène 3D du hero
import * as THREE from './vendor/three.module.js';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isSmall = window.matchMedia('(max-width: 760px)').matches;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (t) => t * t * (3 - 2 * t);

/* ---------------- UI ---------------- */
const nav = document.getElementById('nav');
const hero = document.getElementById('hero');
const stages = [...document.querySelectorAll('.stage')];
const dots = [...document.querySelectorAll('.progress span')];
let heroProgress = 0;
let currentStage = -1;

function readHeroProgress() {
  const r = hero.getBoundingClientRect();
  const total = hero.offsetHeight - window.innerHeight;
  heroProgress = total > 0 ? clamp(-r.top / total, 0, 1) : 0;
  const s = Math.min(stages.length - 1, Math.floor(heroProgress * stages.length * 0.999));
  if (s !== currentStage) {
    currentStage = s;
    stages.forEach((el, i) => el.classList.toggle('is-active', i === s));
    dots.forEach((el, i) => el.classList.toggle('on', i === s));
  }
  document.body.classList.toggle('scrolled-in', window.scrollY > 40);
  hero.classList.toggle('is-end', currentStage === stages.length - 1);
  nav.classList.toggle('is-scrolled', window.scrollY > window.innerHeight * 0.6);
}
window.addEventListener('scroll', readHeroProgress, { passive: true });
window.addEventListener('resize', readHeroProgress);
readHeroProgress();

// Apparition au scroll
const io = new IntersectionObserver((entries) => {
  entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
}, { threshold: 0.15 });
document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

// Conversation qui s'écrit
const chat = document.getElementById('chat');
if (chat) {
  const msgs = [...chat.querySelectorAll('.msg')];
  const chatIO = new IntersectionObserver((entries) => {
    if (!entries[0].isIntersecting) return;
    chatIO.disconnect();
    msgs.forEach((m, i) => setTimeout(() => m.classList.add('show'), reduceMotion ? 0 : 350 + i * 900));
  }, { threshold: 0.4 });
  chatIO.observe(chat);
}

// Cartes inclinables (3D au survol)
if (!reduceMotion && window.matchMedia('(hover: hover)').matches) {
  document.querySelectorAll('[data-tilt]').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = `rotateY(${x * 10}deg) rotateX(${-y * 10}deg) translateZ(0)`;
    });
    card.addEventListener('pointerleave', () => { card.style.transform = ''; });
  });
}

/* ---------------- Scène 3D ---------------- */
const canvas = document.getElementById('scene');

function webglOK() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch { return false; }
}

if (!webglOK()) {
  document.documentElement.classList.add('no-webgl');
  readHeroProgress();
} else {
  initScene().catch((err) => {
    console.warn('Scène 3D indisponible', err);
    document.documentElement.classList.add('no-webgl');
  });
}

async function initScene() {
  const CREAM = 0xf3ece1;
  const SPACING = 13;          // distance entre deux arches
  const PORTALS = 5;           // nombre d'arches à traverser
  const OPEN_W = 6.4;          // largeur de l'ouverture
  const OPEN_H = 9.2;          // hauteur de l'ouverture (sommet de l'arc)
  const END_Z = -SPACING * PORTALS - 4;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, isSmall ? 1.5 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = !isSmall;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(CREAM);
  scene.fog = new THREE.Fog(CREAM, 14, 62);

  const camera = new THREE.PerspectiveCamera(isSmall ? 62 : 48, 1, 0.1, 140);

  // Lumières : douce et chaude, comme le visuel de marque
  scene.add(new THREE.HemisphereLight(0xfffaf2, 0xe6d6bd, 2.1));
  const sun = new THREE.DirectionalLight(0xffe6c4, 2.2);
  sun.position.set(16, 22, 4);
  sun.target.position.set(0, 0, -34);
  scene.add(sun, sun.target);
  if (renderer.shadowMap.enabled) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 140 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
  }

  // Matériaux
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf7f1e7, roughness: 0.92 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0xf0e6d6, roughness: 0.5, metalness: 0.02 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd2ad74, roughness: 0.32, metalness: 0.55, emissive: 0x3a2508, emissiveIntensity: 0.35 });
  const navyMat = new THREE.MeshStandardMaterial({ color: 0x3a5478, roughness: 0.45 });

  // Sol
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 220), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -60;
  floor.receiveShadow = true;
  scene.add(floor);

  // Forme d'arche (mur percé)
  function archWallShape(W, H, w, h) {
    const r = w / 2, spring = h - r;
    const s = new THREE.Shape();
    s.moveTo(-W / 2, 0);
    s.lineTo(-r, 0);
    s.lineTo(-r, spring);
    s.absarc(0, spring, r, Math.PI, 0, true);
    s.lineTo(r, 0);
    s.lineTo(W / 2, 0);
    s.lineTo(W / 2, H);
    s.lineTo(-W / 2, H);
    s.lineTo(-W / 2, 0);
    return s;
  }
  function archOutline(w, h) {
    const r = w / 2, spring = h - r;
    const s = new THREE.Shape();
    s.moveTo(-r, 0);
    s.lineTo(-r, spring);
    s.absarc(0, spring, r, Math.PI, 0, true);
    s.lineTo(r, 0);
    s.lineTo(-r, 0);
    return s;
  }

  const wallGeo = new THREE.ExtrudeGeometry(archWallShape(60, 22, OPEN_W, OPEN_H), {
    depth: 1.1, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2, curveSegments: 40,
  });
  wallGeo.translate(0, 0, -0.55);

  // Filet doré qui suit l'arche (côté face)
  function goldTrim(w, h) {
    const g = new THREE.Group();
    const r = w / 2 + 0.05, spring = h - w / 2, t = 0.07;
    const arc = new THREE.Mesh(new THREE.TorusGeometry(r, t, 10, 64, Math.PI), goldMat);
    arc.position.y = spring;
    g.add(arc);
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(t, t, spring, 10), goldMat);
      leg.position.set(sx * r, spring / 2, 0);
      g.add(leg);
      // bandeau horizontal doré sur le mur, à hauteur des naissances
      const band = new THREE.Mesh(new THREE.BoxGeometry(26, 0.12, 0.06), goldMat);
      band.position.set(sx * (r + 13.3), spring, 0);
      g.add(band);
    }
    return g;
  }

  for (let i = 0; i < PORTALS; i++) {
    const z = -i * SPACING;
    const wall = new THREE.Mesh(wallGeo, wallMat);
    wall.position.z = z;
    wall.castShadow = wall.receiveShadow = true;
    scene.add(wall);
    const trim = goldTrim(OPEN_W, OPEN_H);
    trim.position.z = z + 0.68;
    scene.add(trim);
  }

  // Mur du fond avec niche lumineuse et portrait de Marcel
  const endZ = -PORTALS * SPACING;
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(80, 30), wallMat);
  backWall.position.set(0, 15, endZ - 0.6);
  backWall.receiveShadow = true;
  scene.add(backWall);

  const nicheW = 5.2, nicheH = 7.6;
  const loader = new THREE.TextureLoader();
  const portraitTex = await new Promise((res) => loader.load('/assets/img/marcel-portrait-1200.jpg', res, undefined, () => res(null)));
  const portraitGeo = new THREE.ShapeGeometry(archOutline(nicheW, nicheH), 48);
  {
    // UV : on cadre le portrait dans l'arche
    const pos = portraitGeo.attributes.position, uv = portraitGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      const u = 0.5 + x / (nicheH * 1.05);
      const v = 0.04 + y / (nicheH * 1.05);
      uv.setXY(i, u, v);
    }
    uv.needsUpdate = true;
  }
  let portraitMat;
  if (portraitTex) {
    portraitTex.colorSpace = THREE.SRGBColorSpace;
    portraitTex.anisotropy = 4;
    portraitMat = new THREE.MeshBasicMaterial({ map: portraitTex, toneMapped: false });
  } else {
    portraitMat = new THREE.MeshBasicMaterial({ color: 0xf7efe2 });
  }
  const portrait = new THREE.Mesh(portraitGeo, portraitMat);
  portrait.position.set(0, 0.9, endZ - 0.5);
  scene.add(portrait);

  // Cadre bleu nuit (couleur du logo) autour du portrait
  const frameShape = archOutline(nicheW + 0.7, nicheH + 0.35);
  frameShape.holes.push(archOutline(nicheW, nicheH));
  const frameGeo = new THREE.ExtrudeGeometry(frameShape, { depth: 0.35, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 3, curveSegments: 48 });
  const archFrame = new THREE.Mesh(frameGeo, navyMat);
  archFrame.position.set(0, 0.9, endZ - 0.55);
  archFrame.castShadow = true;
  scene.add(archFrame);
  // socle
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(nicheW + 2.4, 0.9, 1.6), new THREE.MeshStandardMaterial({ color: 0xf6efe4, roughness: 0.6 }));
  plinth.position.set(0, 0.45, endZ + 0.3);
  plinth.castShadow = plinth.receiveShadow = true;
  scene.add(plinth);

  // Halo chaud derrière Marcel
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grd.addColorStop(0, 'rgba(255,214,160,0.9)');
    grd.addColorStop(0.45, 'rgba(255,196,130,0.35)');
    grd.addColorStop(1, 'rgba(255,196,130,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
  glow.position.set(0, 5.4, endZ - 0.58);
  scene.add(glow);
  const endLight = new THREE.PointLight(0xffc98a, 30, 26, 2);
  endLight.position.set(0, 6, endZ + 5);
  scene.add(endLight);

  // Cartes « tâche faite » qui flottent dans le couloir
  await document.fonts.load('700 44px Manrope').catch(() => {});
  function taskCard(text) {
    const W = 640, H = 150, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const r = 40;
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.beginPath(); g.roundRect(4, 4, W - 8, H - 8, r); g.fill();
    g.strokeStyle = 'rgba(184,146,90,0.45)'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#2f9e57';
    g.beginPath(); g.arc(78, H / 2, 34, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 9; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(62, H / 2 + 2); g.lineTo(74, H / 2 + 14); g.lineTo(96, H / 2 - 12); g.stroke();
    g.fillStyle = '#221c16'; g.font = '700 44px Manrope, system-ui, sans-serif'; g.textBaseline = 'middle';
    g.fillText(text, 134, H / 2 + 2);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.75), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
    return m;
  }
  const cardTexts = [
    ['Mails triés', 'Point du jour envoyé'],
    ['Pièce commandée', 'Devis prêt à valider'],
    ['Réservation confirmée', 'Ménage planifié'],
    ['Client relancé', 'Facture suivie'],
    ['Agenda à jour', 'Récap du soir prêt'],
  ];
  const cards = [];
  cardTexts.forEach((pair, i) => {
    pair.forEach((t, j) => {
      const m = taskCard(t);
      const side = j === 0 ? -1 : 1;
      // une carte en bas à gauche, une en haut à droite : jamais au centre, là où est le texte
      m.position.set(side * (isSmall ? 1.25 : 2.3), j === 0 ? 1.35 : 7.0, -i * SPACING - 5 + j * 2);
      m.rotation.y = -side * 0.18;
      if (isSmall) m.scale.setScalar(0.62);
      m.userData = { baseY: m.position.y, phase: i * 1.7 + j };
      scene.add(m);
      cards.push(m);
    });
  });

  // Poussière dorée
  const dustCount = isSmall ? 260 : 600;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 16;
    dustPos[i * 3 + 1] = Math.random() * 12;
    dustPos[i * 3 + 2] = 10 - Math.random() * (PORTALS * SPACING + 12);
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xd6b07a, size: 0.06, transparent: true, opacity: 0.8, depthWrite: false }));
  scene.add(dust);

  // Caméra : trajectoire pilotée par le scroll
  const camStart = new THREE.Vector3(0, 3.8, 11);
  const camEnd = new THREE.Vector3(0, 4.3, END_Z + 0); // devant Marcel
  camEnd.y = 3.4;
  camEnd.z = endZ + (isSmall ? 19 : 16);
  const look = new THREE.Vector3();
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let eased = 0;

  window.addEventListener('pointermove', (e) => {
    pointer.tx = (e.clientX / window.innerWidth - 0.5) * 2;
    pointer.ty = (e.clientY / window.innerHeight - 0.5) * 2;
  }, { passive: true });

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  let visible = true;
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; }, { threshold: 0 }).observe(canvas);

  const t0 = performance.now();
  function frame() {
    const t = (performance.now() - t0) / 1000;
    const target = heroProgress;
    eased += (target - eased) * (reduceMotion ? 1 : 0.08);
    pointer.x += (pointer.tx - pointer.x) * 0.05;
    pointer.y += (pointer.ty - pointer.y) * 0.05;

    const k = smooth(clamp(eased, 0, 1));
    camera.position.lerpVectors(camStart, camEnd, k);
    camera.position.x += pointer.x * 0.6;
    camera.position.y += -pointer.y * 0.35 + (reduceMotion ? 0 : Math.sin(t * 0.6) * 0.05);
    look.set(pointer.x * 0.8, 4.0 - k * k * 0.5 - pointer.y * 0.2, camera.position.z - 12);
    camera.lookAt(look);

    if (!reduceMotion) {
      cards.forEach((m) => {
        m.position.y = m.userData.baseY + Math.sin(t * 1.1 + m.userData.phase) * 0.12;
      });
    }
    // les cartes s'effacent quand la caméra arrive dessus
    for (const m of cards) {
      const dz = camera.position.z - m.position.z;
      m.material.opacity = clamp((dz - 4) / 5, 0, 1) * clamp((34 - dz) / 10, 0, 1);
      m.visible = m.material.opacity > 0.01;
    }
    if (!reduceMotion) {
      dust.rotation.y = Math.sin(t * 0.05) * 0.05;
      dust.position.y = Math.sin(t * 0.3) * 0.2;
      glow.material.opacity = 0.85 + Math.sin(t * 1.4) * 0.15;
    }
    renderer.render(scene, camera);
  }

  function loop() {
    requestAnimationFrame(loop);
    if (visible) frame();
  }
  frame();
  loop();
  canvas.classList.add('ready');
}

/* ---------------- Formulaire de contact ---------------- */
const form = document.getElementById('contact-form');
if (form) {
  const status = form.querySelector('.form-status');
  const btn = form.querySelector('button[type="submit"]');
  form.elements.t.value = String(Date.now());
  const autre = form.querySelector('.metier-autre');
  const syncAutre = () => {
    const on = form.elements.metier.value.endsWith('Autre métier');
    autre.hidden = !on;
    form.elements.metier_autre.required = on;
  };
  form.elements.metier.addEventListener('change', syncAutre);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    status.className = 'form-status';
    let firstBad = null;
    for (const name of ['nom', 'email', 'metier', 'message']) {
      const el = form.elements[name];
      const bad = !el.value.trim() || (name === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(el.value.trim()));
      el.setAttribute('aria-invalid', bad ? 'true' : 'false');
      if (bad && !firstBad) firstBad = el;
    }
    const ma = form.elements.metier_autre;
    if (ma.required && !ma.value.trim() && !firstBad) { ma.setAttribute('aria-invalid', 'true'); firstBad = ma; }
    if (firstBad) {
      status.textContent = 'Il manque une information (ou l\'e-mail n\'est pas valide).';
      status.classList.add('err');
      firstBad.focus();
      return;
    }
    btn.disabled = true;
    status.textContent = 'Envoi en cours…';
    try {
      const res = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Erreur');
      form.reset();
      syncAutre();
      form.elements.t.value = String(Date.now());
      status.textContent = 'Merci ! Votre message est bien parti, on vous répond très vite par e-mail.';
      status.classList.add('ok');
    } catch {
      status.innerHTML = 'Oups, l\'envoi n\'a pas fonctionné. Écrivez-nous directement à <a href="mailto:contact@salutmarcel.fr">contact@salutmarcel.fr</a>.';
      status.classList.add('err');
    } finally {
      btn.disabled = false;
    }
  });
}

/* ---------------- Film de présentation ---------------- */
const film = document.getElementById('film-video');
if (film) {
  const soundBtn = document.querySelector('.film-sound');
  const icon = soundBtn.querySelector('.film-sound-icon');
  const label = soundBtn.querySelector('.film-sound-label');
  let userPaused = false;
  const setSound = (on) => {
    film.muted = !on;
    soundBtn.setAttribute('aria-pressed', String(on));
    icon.textContent = on ? '🔊' : '🔇';
    label.textContent = on ? 'Couper le son' : 'Activer le son';
  };
  const play = () => { const p = film.play(); if (p) p.catch(() => {}); };

  if (reduceMotion) {
    // Pas de lecture automatique : la personne lance le film elle-même
    film.controls = true;
    film.preload = 'metadata';
  } else {
    // Ne charge et ne lit la vidéo que lorsqu'elle est à l'écran
    new IntersectionObserver((entries) => {
      const visible = entries[0].isIntersecting;
      if (visible && !userPaused) { film.preload = 'auto'; play(); }
      else if (!visible) film.pause();
    }, { threshold: 0.35 }).observe(film);
    film.addEventListener('click', () => {
      if (film.paused) { userPaused = false; play(); } else { userPaused = true; film.pause(); }
    });
  }
  soundBtn.addEventListener('click', () => {
    setSound(film.muted);
    if (!film.muted) { film.currentTime = film.currentTime < 0.5 ? 0 : film.currentTime; userPaused = false; play(); }
  });
}
