# Défi Push-ups

Petit site en français pour enregistrer les push-ups du groupe et consulter le total général ou le total par personne. Les variantes de casse, d’accents et d’espaces dans un nom sont regroupées.

## Lancer le site

Node.js 18 ou plus récent est requis. Depuis le dossier du projet :

```sh
npm start
```

Ouvre ensuite <http://localhost:3000>. Les inscriptions sont enregistrées dans `data/pushups.json` sur le serveur et partagées par les visiteurs de cette instance.

## Déploiement sur Vercel

La page utilise les fonctions dans `api/` et Upstash Redis pour conserver les défis et leurs inscriptions. Ajoute une base Redis depuis le Marketplace Vercel et associe-la au projet; l’application lit `KV_REST_API_URL` et `KV_REST_API_TOKEN` (ou `UPSTASH_REDIS_REST_URL` et `UPSTASH_REDIS_REST_TOKEN`). Configure aussi `ADMIN_PASSWORD` et, de préférence, un secret aléatoire `ADMIN_SESSION_SECRET` dans les variables d’environnement Vercel.

Le tableau d’administration s’ouvre après 10 clics sur le pied de page, puis demande le mot de passe administrateur. Il permet de créer, renommer, archiver et réactiver les défis. Les défis archivés et leurs inscriptions restent conservés. Les anciennes inscriptions sont rattachées au défi initial « Défi collectif ».

En local, les données restent dans `data/` et le tableau d’administration utilise aussi `ADMIN_PASSWORD` (par exemple `ADMIN_PASSWORD=mon-mot-de-passe npm start`).
