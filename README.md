# MonFluxRSS

MonFluxRSS est une application web complète composée d’un **backend Symfony** et d’un **frontend Next.js**.

Le backend récupère automatiquement des articles depuis des flux RSS, les stocke en base de données et expose une **API REST sécurisée avec JWT**.

Le frontend consomme cette API pour afficher les articles, gérer les flux, effectuer des recherches et intégrer des vidéos YouTube dans une **interface responsive moderne**.

Deux README distincts sont disponibles :  
- Backend : `backend/README.md`  
- Frontend : `frontend/README.md`  

Ces README détaillent l’installation et l’utilisation de chaque partie du projet.

## Docker local — V2

Prérequis : Docker Desktop en mode Linux / Compose, MariaDB `db` déjà disponible
sur le réseau externe `sgbd_default`. Aucun service ni volume SQL n'est déclaré
ici : `db`, `sgbd_dpdata` et les autres applications restent gérés par leur projet
d'origine. Les anciens Compose de `backend/` ne sont pas utilisés. Exécuter les
commandes depuis la racine, avec `-f compose.yaml`.

Avant démarrage, faire provisionner manuellement la base `fluxrss_v2` en utf8mb4
et le compte `fluxrss_v2`, autorisé depuis le réseau Docker et limité à
`fluxrss_v2.*` (droits DDL inclus pour les migrations). Aucun compte administrateur
SQL n'est requis par l'application. Aucune création de base/utilisateur ou
migration n'est automatique.

1. Copier `.env.example` vers `.env`. Renseigner `APP_SECRET`, `JWT_PASSPHRASE`
   avec des valeurs locales uniques et remplacer `CHANGE_ME` dans `DATABASE_URL`.
   Encoder les caractères réservés du mot de passe pour une URL ; dans Compose,
   un dollar littéral s'écrit `$$`. Adapter `serverVersion` à la **version réelle**
   de MariaDB (la valeur fournie est un exemple). Docker utilise `db:3306` ;
   `localhost:3310` est réservé aux connexions depuis Windows.
2. Créer le dossier `backend/config/jwt` s'il n'existe pas. Il contiendra uniquement
   des clés propres à la V2, ignorées par Git et exclues des images Docker.
3. Valider sans démarrer : `docker compose -f compose.yaml config --quiet`.

Commandes à exécuter **après autorisation de démarrer des conteneurs** :

```powershell
docker compose -f compose.yaml build
# Montage en écriture uniquement pour la génération initiale, sans écrasement.
docker compose -f compose.yaml run --rm --no-deps --volume ./backend/config/jwt:/run/fluxrss-jwt:rw backend php bin/console lexik:jwt:generate-keypair
docker compose -f compose.yaml up -d
```

Les clés sont ensuite montées en lecture seule. Sous Linux, assurer leur lecture
par Apache (`www-data`), sans rendre la clé privée publique. Les migrations restent
une opération séparée, **soumise à autorisation**, à lancer seulement après
vérification de la cible `fluxrss_v2` :

```powershell
docker compose -f compose.yaml exec backend php bin/console doctrine:migrations:migrate --no-interaction
docker compose -f compose.yaml exec backend php bin/console app:create-admin
```

Frontend : <http://localhost:18300> ; API : <http://localhost:18800/api>.
Ports liés uniquement à `127.0.0.1`, configurables dans `.env`. Accéder via
`localhost` pour correspondre au CORS. Seul le backend rejoint `sgbd_default`.
Le navigateur appelle l'API via son URL publique, pas via le nom Docker `backend`.
Les contrôles de santé vérifient les serveurs, pas la disponibilité du schéma SQL.

PHP 8.3/Apache et Node.js 22 sont isolés dans les images. Les dépendances suivent
les fichiers lock ; aucune mise à jour n'est effectuée. Le code est copié dans
les images : reconstruire après modification (`build`, puis `up -d`). Les caches
restent dans les conteneurs ; aucun volume MariaDB n'est monté.
Arrêt du projet : `docker compose -f compose.yaml down`.

Cette configuration est locale (debug Symfony, serveur Next.js de développement).
Avant VPS : corriger les risques XSS/SSRF et dépendances relevés par l'audit,
préparer des images de production, HTTPS et sauvegardes. `DATABASE_NETWORK` et
`DATABASE_URL` permettent de changer de réseau/hôte ; un VPS autonome pourra
fournir sa propre base sans dépendre du conteneur local `db`.
