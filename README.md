# Défi White

Site en français pour suivre les défis de push-ups et consulter le total général ou le classement par personne. Avec un seul défi actif, il s’affiche directement; avec plusieurs, les visiteurs choisissent d’abord lequel rejoindre.

## Lancer le site

Node.js 18 ou plus récent est requis. Depuis le dossier du projet :

```sh
npm start
```

Ouvre ensuite <http://localhost:3000>. Les inscriptions sont enregistrées dans `data/pushups.json` sur le serveur et partagées par les visiteurs de cette instance.

## Déploiement sur Vercel

La page utilise les fonctions dans `api/`, Upstash Redis pour conserver les défis et leurs inscriptions, et Vercel Blob pour les photos publiques. Connecte les intégrations Redis et Blob au projet Vercel; l’application lit `KV_REST_API_URL` et `KV_REST_API_TOKEN` (ou `UPSTASH_REDIS_REST_URL` et `UPSTASH_REDIS_REST_TOKEN`), ainsi que `BLOB_READ_WRITE_TOKEN`. Configure aussi `ADMIN_PASSWORD` et, de préférence, un secret aléatoire `ADMIN_SESSION_SECRET` dans les variables d’environnement Vercel.

Le tableau d’administration s’ouvre après 10 clics sur le pied de page, puis demande le mot de passe administrateur. Il permet de créer, renommer, archiver et réactiver les défis, et de définir pour chacun son unité, ses objectifs (1 à 20 jalons, saisis séparés par des virgules), une description facultative et une photo JPG, PNG ou WebP de 2 Mo maximum. Les défis archivés et leurs inscriptions restent conservés. Les anciennes inscriptions sont rattachées au défi initial « Défi collectif ».

En local, les données restent dans `data/` et le tableau d’administration utilise aussi `ADMIN_PASSWORD` (par exemple `ADMIN_PASSWORD=mon-mot-de-passe npm start`).
