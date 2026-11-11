# MonFluxRSS 2.0 — Frontend

Interface Next.js App Router et React, avec Tailwind CSS et Headless UI. Pour installer l'application complète avec son API et MariaDB, suivre le [README principal](../README.md).

## Fonctionnement

Les visiteurs consultent les articles, recherchent et filtrent par catégorie ou source, parcourent les pages de résultats et ouvrent les articles originaux. Les cartes présentent les images disponibles et les vidéos YouTube reconnues.

Les pages publiques sont `/`, `/sources`, `/installation` et `/login`. Après connexion administrateur, la navigation donne accès à l'ajout (`/ajoutFlux`), à la suppression (`/deleteFlux`), à la mise à jour RSS et au diagnostic de synchronisation.

Le thème système est utilisé tant qu'aucun choix clair/sombre n'est enregistré. Le panneau d'accessibilité propose taille du texte (90 à 120 %), espacement, contraste, réduction des animations, confort de lecture et repères visuels renforcés. Les choix sont mémorisés dans le navigateur et réinitialisables. La préférence système de réduction des animations reste respectée.

## Développement hors Docker

Prérequis : Node.js 22, npm et API Symfony V2 disponible. Depuis la racine du dépôt :

~~~powershell
cd frontend
npm ci
Copy-Item .env.example .env.local
~~~

Configurer .env.local :

~~~dotenv
NEXT_PUBLIC_API_BASE_URL=http://localhost:18800
~~~

Il s'agit de l'URL accessible depuis le navigateur, sans suffixe /api. Le nom Docker `backend` ne convient pas. `NEXT_PUBLIC_API_URL` n'est pas la variable utilisée par l'application.

~~~powershell
npm run dev -- --port 18300
~~~

Ouvrir <http://localhost:18300>. Ce port correspond au CORS prévu par défaut par le Compose principal. Si le frontend Docker occupe déjà ce port, arrêter uniquement ce service avant de lancer le serveur local, ou adapter les ports et le CORS de manière cohérente.

Avec l'installation Docker complète, aucune copie manuelle de .env.local n'est nécessaire : Compose fournit NEXT_PUBLIC_API_BASE_URL. Le code est copié dans l'image ; reconstruire le frontend après modification des sources locales.

## Vérifications

Depuis frontend/ :

~~~powershell
npm test
npm run lint
npm run build
~~~

`npm run start` sert le résultat d'un build ; `npm run dev` fournit le serveur de développement. Les tests automatisés ne remplacent pas un audit manuel d'accessibilité.

## Organisation et authentification

- src/app/ : pages et layout.
- src/components/ : navigation, cartes, formulaires et dialogues.
- src/context/ : authentification, catégories, thème et accessibilité.
- src/lib/ : préférences, traitement des contenus RSS et utilitaires testés.
- src/services/api.js : client API avec gestion du JWT.
- tests/ : tests exécutés avec le runner natif Node.js.

Le JWT administrateur est conservé dans localStorage : ce stockage est accessible au JavaScript du site et ne constitue pas un coffre sécurisé. Les autorisations sont contrôlées par le backend ; masquer une commande dans l'interface ne suffit pas à la protéger. Les préférences de lecture restent indépendantes du compte administrateur.
