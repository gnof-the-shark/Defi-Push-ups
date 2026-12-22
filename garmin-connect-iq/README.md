# Application Garmin Connect IQ

Cette application affiche le total du défi et le total de la personne configurée.
Les boutons haut/bas règlent le nombre de push-ups (1 à 9 999), puis le bouton
de validation envoie l'ajout au site.

## Installation et configuration

1. Déployer le site sur une adresse HTTPS accessible depuis le téléphone.
2. Ouvrir ce dossier avec le SDK Connect IQ et l'extension Monkey C pour VS Code.
   Dans le manifeste, sélectionner les modèles Garmin qui prennent en charge les
   applications Connect IQ et la permission `Communications`, puis exporter et
   installer l'application depuis Garmin Connect IQ.
3. Dans Garmin Connect, ouvrir les réglages de l'application et renseigner l'URL
   du site (sans `/` final), le nom exactement comme il apparaît dans le défi et,
   si plusieurs défis sont actifs, l'identifiant du défi. L'identifiant peut être
   lu dans la réponse de `GET /api/challenges`. S'il est laissé vide, le premier
   défi actif est utilisé.
4. Garder Garmin Connect ouvert sur le téléphone et la montre connectée en
   Bluetooth. La montre n'a pas besoin de Wi-Fi : Connect IQ relaie les appels
   HTTPS par Garmin Connect Mobile. Ouvrir l'application sur la montre pour
   charger les totaux; après un ajout, ils sont actualisés automatiquement.

Le manifeste cible le vívoactive 4/5/6, les Venu 2/3, plusieurs Forerunner,
fēnix 6/7/8, epix 2, Instinct 2 et `round-watch`. Garmin publie de nouveaux
appareils et exige que chaque modèle soit ciblé explicitement; ajoutez au
manifeste les autres identifiants compatibles exposés par la version installée
du SDK avant de publier. L'interface utilise les boutons standards pour rester
utilisable sur les modèles sans écran tactile.

La connexion et l'envoi nécessitent un accès réseau au moment de l'action. Cette
première version ne met pas les ajouts en file d'attente hors ligne et ne
synchronise pas en arrière-plan lorsque l'application est fermée.

## Notifications de téléphone sur la montre

Les notifications de cette application web sont des notifications du téléphone,
pas des notifications Connect IQ envoyées directement par le site. Pour les
voir sur la montre, activer les notifications du téléphone dans Garmin Connect
et autoriser Garmin Connect à afficher les notifications souhaitées dans les
réglages du téléphone. Les rappels web demandent aussi que le site soit installé
comme application sur le téléphone et que les notifications du navigateur soient
autorisées.
