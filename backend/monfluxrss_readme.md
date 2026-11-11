# MonFluxRSS 2.0 — Backend et administration

Le backend Symfony utilise API Platform, Doctrine, FeedIo et LexikJWT pour collecter les flux RSS/Atom et exposer les articles. Le frontend Next.js consomme cette API.

## Installation

Suivre la [procédure Docker du README principal](../README.md#installation-locale-avec-docker), qui couvre les deux services, la connexion MariaDB, les clés JWT, les migrations et la création de l'administrateur.

L'image backend utilise PHP 8.3/Apache et installe les dépendances depuis composer.lock. MariaDB est externe au Compose principal : aucun serveur SQL, base ou utilisateur SQL n'est créé automatiquement. Les anciens Compose du dossier backend/ ne font pas partie de cette procédure.

Pour un environnement PHP hors Docker, backend/.env.example indique les variables attendues, notamment DATABASE_URL, APP_SECRET, les chemins des clés JWT et CORS_ALLOW_ORIGIN. Adapter les chemins et l'adresse de MariaDB à cet environnement ; les valeurs Docker ne sont pas directement interchangeables.

## Administration

Toutes les commandes suivantes s'exécutent depuis la racine du dépôt, sur l'installation V2 configurée.

Créer le premier compte administrateur après initialisation du schéma :

~~~powershell
docker compose -f compose.yaml exec backend php bin/console app:create-admin
~~~

La commande demande un courriel et un mot de passe, puis attribue le rôle ROLE_ADMIN. Se connecter ensuite sur <http://localhost:18300/login> pour ajouter ou supprimer des sources, lancer une mise à jour et consulter le diagnostic.

Les migrations sont fournies dans backend/migrations/. Sur une installation existante, sauvegarder la base et vérifier la cible avant de les appliquer :

~~~powershell
docker compose -f compose.yaml exec backend php bin/console doctrine:migrations:migrate --no-interaction
~~~

Il n'est pas nécessaire de générer une nouvelle migration pour installer le projet. Le chargement de fixtures ne fait pas partie de l'installation et peut supprimer des données existantes.

## Collecte RSS

Les sources sont enregistrées en base. La collecte récupère leurs articles, évite les doublons et supprime les articles de plus de sept jours. Les résultats de synchronisation permettent d'identifier les sources en échec.

Deux points d'entrée existent :

- CLI : commande `app:import-rss`, implémentée dans src/Command/ImportRssCommand.php.
- Interface administrateur : appel authentifié à `POST /api/update-articles`, utilisant src/Service/ArticleFetcherService.php.

Pour lancer la commande CLI :

~~~powershell
docker compose -f compose.yaml exec backend php bin/console app:import-rss
~~~

Cet import modifie les données, notamment par le nettoyage des articles anciens. Aucun planificateur ni service n8n n'est déclaré dans le Compose principal ; la périodicité doit être configurée séparément si elle est souhaitée.

## API et accès

Documentation locale : <http://localhost:18800/api/docs> (adapter le port si nécessaire).

| Endpoint | Usage | Accès |
| --- | --- | --- |
| GET /api/articles | Articles et filtres | Public |
| GET /api/feed_sources | Sources RSS | Public |
| GET /api/rss-sync | État public de la dernière synchronisation | Public |
| POST /api/login | Connexion par courriel et mot de passe | Public |
| POST /api/update-articles | Déclencher la collecte | Administrateur |
| GET /api/admin/rss-sync | Diagnostic de synchronisation | Administrateur |
| Écriture sur /api/feed_sources | Gestion des sources | Administrateur |

La connexion JSON attend les champs email et password et renvoie un JWT. Les requêtes protégées utilisent l'en-tête `Authorization: Bearer <token>`. Les règles d'accès sont définies dans config/packages/security.yaml et les ressources API.

Les clés JWT sont propres à la V2, ignorées par Git et montées en lecture seule dans le service backend. Ne pas publier les secrets ou réutiliser ceux de la V1. La configuration fournie est locale et ne constitue pas un déploiement de production.
