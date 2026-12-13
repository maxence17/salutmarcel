# Salut Marcel — site vitrine

Site de **salutmarcel.fr** : agents IA sur mesure pour les artisans, les garages et les gîtes.
Une marque de MBA Porygon.

## Structure
- `public/` — le site (servi par Cloudflare Pages, projet `salutmarcel`, dossier de sortie `public`)
  - `index.html`, `mentions-legales.html`, `merci.html`
  - `robots.txt`, `sitemap.xml`, `llms.txt` (référencement Google et moteurs IA)
  - `assets/` — styles, scripts, 3D (Three.js), images, polices (tout est hébergé ici, aucun cookie)
- `contact-worker/` — petit Worker Cloudflare qui reçoit le formulaire (`/api/contact`) et l'envoie par e-mail
  via Email Routing. L'adresse de destination est le secret `CONTACT_TO` (pas dans le code).

## Mise en ligne
Chaque push sur `main` met à jour le site (Pages) et le Worker du formulaire (Workers Builds, dossier racine `contact-worker`).
