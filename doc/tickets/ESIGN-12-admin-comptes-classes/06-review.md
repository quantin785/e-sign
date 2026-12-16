# Review — ESIGN-12 comptes, classes et inscriptions

## Verdict : 🔁 Changements demandés

## Points bloquants

- `api/app/controllers/admin_enrollment_controller.ts` — `status=ACTIVE` sur une inscription déjà terminée passe par la méthode de réactivation et peut produire un état ambigu. Il faut distinguer ACTIVE/LEFT/DONE explicitement et refuser toute réactivation de LEFT/DONE.
- `api/app/services/admin_account_service.ts` — `createUser` utilise `'password'` par défaut au lieu d'exiger un mot de passe valide en création. Le plan demande un compte créé avec un mot de passe; définir `password` obligatoire ou une autre politique explicitement validée.
- `api/app/services/admin_account_service.ts` — `updateClassroom` autorise `isArchived=false`, donc une classe déjà archivée peut être réactivée via PUT. Confirmer ou refuser selon la règle; le plan dit seulement archive, pas réactivation.
- `api/app/controllers/admin_classroom_controller.ts` — `.serialize()` peut exposer plus de champs que le contrat prévu. Préférer un objet public explicite si nécessaire.
- `front/src/pages/admin/AdminUsersPage.tsx` — aucun formulaire de création/modification malgré le critère CRUD complet.
- `front/src/pages/admin/AdminClassroomsPage.tsx` — aucune action de création/archive ni inscription/terminaison interactive complète.
- Runtime API — `.env.test`/PostgreSQL absent, donc aucune preuve des droits, contraintes uniques ou leftAt.

## Améliorations conseillées

- Ajouter des types publics séparés pour User, Classroom et Enrollment au lieu de `.serialize()`.
- Ajouter les filtres utilisateurs/classes aux écrans admin.
- Éviter que `password` soit affiché ou conservé côté front.
- Ajouter des tests API complets avec les factories existantes une fois l'environnement configuré.

## Points positifs

- Aucun modèle/migration modifié.
- Aucun `fetch` hors `api/client.ts`.
- Aucun `dangerouslySetInnerHTML`.
- Les routes admin restent dans `api/start/routes/admin.ts` et `front/src/routes/admin.tsx`.
- Les utilisateurs sont sérialisés avec `toApiJson`, sans `passwordHash`.
- 4 tests front ciblés verts, lint et build passent.

## Verdict : 🔁 Changements demandés
