# Salut Marcel — site vitrine

Site statique de **salutmarcel.fr** : agents IA sur mesure pour les artisans, les garages et les gîtes.
Une marque de MBA Porygon.

## Structure
- `index.html` — page d'accueil (hero 3D au scroll, les Marcels, une journée, méthode, FAQ, contact)
- `mentions-legales.html`
- `assets/css/styles.css` — styles
- `assets/js/main.js` — interactions + scène 3D (Three.js, hébergé dans `assets/js/vendor/`)
- `assets/img/`, `assets/fonts/` — visuels et polices (hébergés localement, aucun appel externe, aucun cookie)

## Mise en ligne
Hébergé sur Cloudflare Pages, relié à ce dépôt (branche `main`).
Réglages du projet : aucun framework, aucune commande de build, dossier de sortie `/`.
Chaque push sur `main` met le site à jour automatiquement.
