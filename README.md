# Défi White

Site en français pour suivre les défis de push-ups et consulter le total général ou le classement par personne. Avec un seul défi actif, il s’affiche directement; avec plusieurs, les visiteurs choisissent d’abord lequel rejoindre.

## Lancer le site

Node.js 22 ou plus récent est requis. Depuis le dossier du projet :

```sh
npm start
```

Ouvre ensuite <http://localhost:3000>. Les inscriptions sont enregistrées dans `data/pushups.json` sur le serveur et partagées par les visiteurs de cette instance.

## Application Garmin

Le projet inclut une application Connect IQ qui affiche les totaux et permet d'ajouter des push-ups depuis les boutons de la montre. Elle utilise Garmin Connect Mobile comme relais Bluetooth; le Wi-Fi de la montre n'est pas nécessaire. Voir le [guide d'installation et de configuration](garmin-connect-iq/README.md).

## Déploiement sur Vercel

La page utilise les fonctions dans `api/`, Upstash Redis pour conserver les défis et leurs inscriptions, et Vercel Blob pour les photos publiques. Dans Vercel, crée un Blob Store puis connecte-le au projet et aux environnements concernés. Le SDK Blob utilise l’authentification Vercel du projet; il n’est pas nécessaire d’ajouter manuellement `BLOB_READ_WRITE_TOKEN` pour ce déploiement. Si l’application tourne hors Vercel, configure un token Blob en lecture-écriture. Connecte aussi l’intégration Redis; l’application lit `KV_REST_API_URL` et `KV_REST_API_TOKEN` (ou `UPSTASH_REDIS_REST_URL` et `UPSTASH_REDIS_REST_TOKEN`). Configure `ADMIN_PASSWORD` et, de préférence, un secret aléatoire `ADMIN_SESSION_SECRET` dans les variables d’environnement Vercel, puis redéploie après avoir connecté les intégrations.

Le tableau d’administration s’ouvre après 10 clics sur le pied de page, puis demande le mot de passe administrateur. Il permet de créer, modifier, archiver, réactiver et supprimer les défis, de modifier les totaux de chaque personne, et de définir le mode collectif ou le classement individuel, l’objectif (maximum, minimum quotidien reportable, règle quotidienne ou total fixe), ses valeurs si nécessaire, une date et heure de début et de fin facultatives, son unité, ses jalons (1 à 20, saisis séparés par des virgules), une description facultative et une photo JPG, PNG ou WebP de 2 Mo maximum. Avant l’heure de début, la page du défi affiche uniquement un grand compte à rebours; les inscriptions ne sont pas encore ouvertes. Pour une règle quotidienne, on définit la quantité du premier jour et une opération (ajouter, soustraire, multiplier ou diviser) avec sa valeur; le résultat est arrondi à l’entier le plus proche et ne descend jamais sous 1. Par exemple, 10 le premier jour avec +5 donne 15, puis 20. Les objectifs quotidiens sont cumulés : tout surplus couvre les jours suivants. Une fois la date de fin passée, les inscriptions sont fermées. Les défis archivés et leurs inscriptions restent conservés tant qu’ils ne sont pas supprimés. Les anciennes inscriptions sont rattachées au défi initial « Défi collectif ».

En local, les données et photos restent dans `data/` (elles ne sont pas envoyées vers Blob) et le tableau d’administration utilise aussi `ADMIN_PASSWORD` (par exemple `ADMIN_PASSWORD=mon-mot-de-passe npm start`).
