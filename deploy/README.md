# Déployer MonFluxRSS V2

## Préparer le VPS

Donner au sous-domaine son enregistrement DNS. Rattacher Caddy au réseau Docker `EDGE_NETWORK` et importer le bloc [Caddyfile](Caddyfile) dans sa configuration. Fournir `MONFLUXRSS_HOST` à Caddy, conserver ses volumes de certificats et publier ses ports 80 et 443. Renseigner `TRUSTED_PROXIES` avec l’adresse privée de Caddy sur ce réseau, de préférence fixe, pour que Symfony applique la limitation de connexion aux IP clientes.

Créer les réseaux privés `DATABASE_NETWORK` et `AUTOMATION_NETWORK` avec `docker network create --internal`. Rattacher MariaDB au premier, Symfony aux deux et n8n au second. Laisser le réseau edge en bridge avec sortie Internet pour la collecte RSS. MariaDB utilise une base et un utilisateur réservés à l’application. Inclure la version réelle du serveur et les identifiants encodés URL dans `DATABASE_URL`.

Préparer les variables à partir de [l’exemple de configuration](.env.example), dans un fichier protégé hors du dépôt. Générer `APP_SECRET` et la phrase de passe JWT, puis générer une paire RSA de 2048 bits ou plus. Monter le répertoire des clés dans `JWT_KEYS_DIR`, en lecture seule. La clé privée doit être lisible par l’UID 33 du conteneur. Conserver les clés et leur phrase de passe lors d’un redéploiement.

La liste des sources est publique. Utiliser uniquement des URL de flux publics dépourvues d’identifiants et de jetons, y compris dans les paramètres de l’URL.

## Publier, démarrer et revenir à la version précédente

Déclencher manuellement **Qualification de production** sur `master` avec l’option de publication. Reporter dans le fichier d’environnement les deux références GHCR par digest données par le job. Se connecter au registre avec un jeton de lecture si les paquets sont privés.

```sh
docker compose --env-file "$MONFLUXRSS_ENV" -f compose.prod.yaml config --quiet
docker compose --env-file "$MONFLUXRSS_ENV" -f compose.prod.yaml pull
docker compose --env-file "$MONFLUXRSS_ENV" -f compose.prod.yaml run --rm backend php bin/console doctrine:migrations:migrate --no-interaction
docker compose --env-file "$MONFLUXRSS_ENV" -f compose.prod.yaml up -d --wait
```

Sauvegarder la base avant chaque migration. Créer le premier compte avec `docker compose … run --rm backend php bin/console app:create-admin`. Pour revenir à une version précédente, remettre les deux digests précédents et relancer `pull` puis `up -d --wait` si le schéma est compatible. Sinon, restaurer la sauvegarde pré-déploiement dans une base distincte, vérifier son contenu, puis basculer `DATABASE_URL` avec les anciens digests.

## n8n

Renseigner [la configuration n8n](n8n/.env.example), dont l’image corrigée épinglée par digest et le chemin vers une clé de chiffrement aléatoire. Le fichier doit être lisible par l’UID 1000 dans le conteneur et protégé sur le VPS. Démarrer avec `docker compose --env-file "$N8N_ENV" -f deploy/n8n/compose.yaml up -d --wait`. Ouvrir un tunnel SSH vers le port 5678 en boucle locale du VPS, puis ouvrir `http://localhost:5678`.

Importer [l’export MonFluxRSS](n8n/monfluxrss.workflow.json). Créer un credential **Custom Auth** avec un objet JSON de forme `{"body":{"email":"…","password":"…"}}` et le sélectionner sur le nœud de connexion. Réserver un compte administrateur à l’automatisation et protéger son mot de passe comme un accès d’administration. Un compte limité à l’actualisation serait préférable si le périmètre des administrateurs évolue. Lancer un test manuel, contrôler la synthèse, puis publier le workflow pour activer la cadence de trois heures en Europe/Paris.

Un échec HTTP arrête l’exécution. Une actualisation concurrente reçoit HTTP 409. Une collecte avec des sources en échec remonte `status: partial` et leur nombre dans la synthèse. Le mode normal limite la concurrence planifiée à une exécution. Le verrou MariaDB protège aussi le déclenchement manuel par HTTP. La commande CLI historique d’import doit être utilisée hors des plages d’actualisation.

## Sauvegardes

- **MonFluxRSS**. Faire un dump `mariadb-dump --single-transaction` de la base applicative avec un fichier client protégé. Sauvegarder la configuration, les clés JWT et leur phrase de passe.
- **n8n**. Arrêter brièvement la stack et archiver l’intégralité du volume `n8n_data` pour obtenir un instantané SQLite cohérent. Conserver séparément et sous chiffrement la clé référencée par `N8N_ENCRYPTION_KEY_PATH`. Pour un export logique, utiliser `n8n export:workflow --id=…` et `n8n export:credentials --id=…` avec des fichiers protégés. La restauration du credential chiffré exige la même clé.
- **Copie externe**. Envoyer les sauvegardes vers un dépôt Restic chiffré utilisant le backend `rclone` associé à Google Drive. Conserver le mot de passe Restic et l’accès Google Drive séparément. Vérifier la lisibilité du dépôt et restaurer périodiquement vers une base et un volume de test.
- **Restauration n8n**. Décompresser l’archive dans un volume vide avec les fichiers appartenant à l’UID 1000. Relancer avec la même version et la même clé. Pour une instance de restauration isolée, importer d’abord le credential et le workflow à l’état inactif, vérifier le rattachement, puis effectuer le test manuel contre un backend de test.
