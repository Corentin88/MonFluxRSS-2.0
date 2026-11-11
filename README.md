# MonFluxRSS 2.0

MonFluxRSS est un agrégateur RSS personnel : il rassemble les articles de plusieurs sources dans une interface de veille, sans compte nécessaire pour les consulter. La V2 est indépendante de la V1 en production.

## Fonctionnement

- Articles avec titre, source, date, résumé et image disponible ; ouverture de l'article original et intégration des vidéos YouTube reconnues.
- Recherche, filtres par catégorie et source, pagination et navigation mobile/desktop.
- Consultation publique des sources RSS et de la dernière synchronisation.
- Administration après connexion : ajout et suppression de sources, lancement d'une synchronisation et diagnostic de ses résultats.
- Thème système par défaut, avec choix clair/sombre mémorisé dans le navigateur.
- Panneau de préférences accessible à tous : texte de 90 à 120 %, espacement, contraste, réduction des animations, confort de lecture et repères visuels renforcés. Les préférences sont locales au navigateur, indépendantes du compte administrateur et réinitialisables. La réduction des animations demandée par le système reste respectée.

Le backend collecte les flux RSS/Atom, stocke les articles dans MariaDB et les expose au frontend via une API. La lecture est publique ; les opérations d'administration nécessitent un JWT et le rôle administrateur.

L'import peut être lancé depuis l'interface administrateur ou en ligne de commande. Il évite les doublons et supprime les articles de plus de sept jours. **Le Compose ne contient aucun planificateur** : une collecte périodique nécessite une tâche externe configurée séparément.

Les préférences améliorent le confort de consultation ; elles ne constituent pas une déclaration de conformité RGAA. Le contrôle d'accessibilité reste à compléter.

## Architecture

| Partie | Technologies et emplacement |
| --- | --- |
| Interface | Next.js App Router, React, Tailwind CSS et Headless UI — frontend/ |
| API et collecte | Symfony, API Platform, Doctrine, FeedIo et LexikJWT — backend/ |
| Données | MariaDB externe au Compose de l'application |
| Exécution locale | PHP 8.3/Apache et Node.js 22 dans Docker |

## Installation locale avec Docker

### Prérequis

- Git et Docker avec Compose ; sous Windows, Docker Desktop en mode conteneurs Linux.
- MariaDB accessible depuis Docker. La configuration fournie attend un conteneur nommé `db` sur le réseau externe `sgbd_default`.
- Une base dédiée `fluxrss_v2` en utf8mb4 et un compte `fluxrss_v2`, limité à cette base, avec les droits nécessaires aux migrations. Les faire provisionner avant le démarrage : ce dépôt ne crée ni serveur SQL, ni base, ni utilisateur SQL.

Le réseau est configurable avec `DATABASE_NETWORK`, et l'hôte SQL avec `DATABASE_URL`. Ne pas utiliser la base ou les clés JWT de la V1.

### 1. Récupérer et configurer le projet

~~~powershell
git clone https://github.com/Corentin88/MonFluxRSS-2.0.git
cd MonFluxRSS-2.0
Copy-Item .env.example .env
New-Item -ItemType Directory -Force backend/config/jwt
~~~

Dans le fichier .env racine, renseigner :

| Variable | Usage |
| --- | --- |
| APP_SECRET | Secret Symfony local, unique |
| JWT_PASSPHRASE | Phrase secrète des clés JWT propres à la V2 |
| DATABASE_URL | Connexion MariaDB ; remplacer CHANGE_ME et adapter serverVersion à la version réelle du serveur |
| DATABASE_NETWORK | Réseau Docker externe de MariaDB ; défaut sgbd_default |
| FRONTEND_PORT | Port de l'interface ; défaut 18300 |
| BACKEND_PORT | Port de l'API ; défaut 18800 |

Encoder les caractères réservés du mot de passe SQL pour une URL. Dans les valeurs interpolées par Compose, un dollar littéral s'écrit `$$`. Depuis les conteneurs, MariaDB est joint sur `db:3306` ; le port Windows éventuel `localhost:3310` ne sert pas à cette connexion interne.

Les fichiers .env et les clés privées ne doivent pas être versionnés.

### 2. Construire et générer les clés JWT

Exécuter toutes les commandes Docker depuis la racine, avec le Compose principal :

~~~powershell
docker compose -f compose.yaml config --quiet
docker compose -f compose.yaml build
docker compose -f compose.yaml run --rm --no-deps --volume ./backend/config/jwt:/run/fluxrss-jwt:rw backend php bin/console lexik:jwt:generate-keypair
docker compose -f compose.yaml up -d
~~~

La génération des clés est nécessaire à la première installation uniquement. Le montage en écriture est limité à cette commande ; ensuite, les clés sont montées en lecture seule. Sous Linux, permettre leur lecture par Apache (`www-data`) sans rendre la clé privée publique.

### 3. Initialiser le schéma et l'administration

Vérifier que DATABASE_URL cible bien la base V2 dédiée. Sauvegarder les données avant toute migration d'une installation existante.

~~~powershell
docker compose -f compose.yaml exec backend php bin/console doctrine:migrations:migrate --no-interaction
docker compose -f compose.yaml exec backend php bin/console app:create-admin
~~~

La seconde commande demande un courriel et un mot de passe pour créer l'administrateur. Les migrations existantes sont appliquées explicitement ; aucune migration ni création d'administrateur n'est exécutée au démarrage.

### 4. Ouvrir et alimenter l'application

- Interface : <http://localhost:18300>.
- Documentation API : <http://localhost:18800/api/docs>.
- Connexion administrateur : <http://localhost:18300/login>.

Adapter les ports de ces adresses si .env a été modifié. Le frontend est aussi accessible via <http://127.0.0.1:18300> ; son URL d'API configurée dans Compose reste `http://localhost:18800`. Les ports sont liés à la boucle locale, pas au réseau public.

Après connexion, ajouter une source depuis « Ajouter une source », puis lancer la mise à jour RSS. Une installation sans source ni import n'affiche aucun article. Le diagnostic de synchronisation est disponible dans la navigation administrateur.

Pour lancer l'import depuis le terminal :

~~~powershell
docker compose -f compose.yaml exec backend php bin/console app:import-rss
~~~

Cette commande écrit en base et nettoie les articles anciens. Pour une exécution périodique, configurer séparément un planificateur appelant cette commande ou l'endpoint d'administration authentifié.

## Exploitation locale

~~~powershell
docker compose -f compose.yaml ps
docker compose -f compose.yaml logs --tail=100 backend frontend
docker compose -f compose.yaml down
~~~

Le code est copié dans les images, sans montage du dossier source. Après modification du code ou des dépendances, reconstruire puis recréer les services :

~~~powershell
docker compose -f compose.yaml build
docker compose -f compose.yaml up -d
~~~

L'arrêt de ce Compose n'arrête pas MariaDB, géré par son propre projet. Un état de santé Docker positif ne garantit pas que le schéma SQL est initialisé. Les anciens fichiers Compose du dossier backend/ ne servent pas au démarrage V2 décrit ici.

## Développement et vérifications

Pour travailler sur le frontend hors Docker avec rechargement automatique, suivre le [README frontend](frontend/README.md).

~~~powershell
cd frontend
npm ci
npm test
npm run lint
npm run build
~~~

La configuration Docker fournie sert au développement local : Symfony en mode debug et serveur de développement Next.js. Un déploiement VPS nécessite une configuration de production distincte, HTTPS, gestion des secrets et sauvegardes.

## Documentation

La page `/installation` de l'application renvoie vers ces mêmes documents sur GitHub, sur la branche `master` ; les changements d'une branche de travail n'y apparaissent qu'après publication sur cette branche stable.

- [Backend et administration](backend/monfluxrss_readme.md).
- [Frontend Next.js](frontend/README.md).
- [Cahier des charges](docs/CAHIER_DES_CHARGES_MONFLUXRSS_V2.md).
