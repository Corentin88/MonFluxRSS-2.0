# AGENTS.md — MonFluxRSS 2.0

## Contexte
- Agrégateur RSS personnel.
- Backend : Symfony, API Platform, Doctrine.
- Frontend : Next.js App Router, React, Tailwind.
- Environnement cible : Docker local, puis VPS.
- Cahier des charges : `docs/CAHIER_DES_CHARGES_MONFLUXRSS_V2.md`.
- La V1 en production est indépendante et ne doit pas être modifiée.

## Principes
- Respecter le cahier des charges.
- Conserver l'architecture existante sauf justification technique.
- Privilégier les modifications minimales et ciblées.
- Ne pas ajouter de dépendances sans nécessité.
- Ne jamais exposer de secrets, clés privées ou identifiants.
- Ne jamais modifier les ressources de production.
- Demander validation avant toute opération destructive ou migration de données irréversible.

## Qualité et sécurité
- Vérifier les risques XSS, SSRF, JWT, CORS et les autorisations.
- Valider les données côté serveur.
- Ajouter des tests adaptés aux fonctionnalités modifiées.
- Exécuter uniquement les vérifications pertinentes.
- Ne pas masquer les erreurs ni désactiver les contrôles de sécurité pour faire passer les tests.

## Git
- `master` reste la branche stable.
- Une branche par fonctionnalité : `feat/`, `fix/`, `chore/` ou `refactor/`.
- Ne jamais travailler directement sur `master` sans autorisation.
- Aucun commit, push, merge ou création de PR automatique.
- L'utilisateur effectue les commits et ouvre les PR.
- Fournir les propositions de messages de commit et les titres/descriptions de PR.
- Ne pas mélanger plusieurs fonctionnalités indépendantes.

## Économie de tokens
- Explorer uniquement les fichiers nécessaires à la tâche.
- Ne pas relire systématiquement tout le projet.
- Éviter les explications générales et les rapports volumineux.
- Ne pas créer de documentation non demandée.
- Résumer les changements, tests, risques et éventuels blocages.
- Ne pas répéter le contexte déjà présent dans les instructions.

## Fin de tâche
Indiquer brièvement :
1. Fichiers modifiés et résultat.
2. Tests exécutés et résultats.
3. Problèmes restants.
4. Message de commit proposé.

Pour une PR, fournir aussi un titre et une description Markdown concise.