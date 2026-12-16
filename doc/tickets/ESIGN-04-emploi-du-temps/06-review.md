# Review — ESIGN-04 emploi du temps du formateur

## Verdict : 🔁 Changements demandés

## Points bloquants

- `api/app/services/planning_service.ts:validateDateRange` et `api/app/controllers/planning_controller.ts:index` — la validation doit être VineJS, pas une `Error` capturée puis transformée en 422. VineJS doit produire les champs `from`/`to` avec son format standard, et la comparaison doit être vérifiable avant la requête SQL.
- `api/app/services/planning_service.ts:listForTrainer` — les dates sont passées à Lucid sans normalisation SQL homogène : vérifier et tester explicitement `from` inclusif et `to` inclusif avec des `timestamptz`.
- `api/app/controllers/planning_controller.ts:show` — `Seance.findOrFail` est appelé avant `bouncer.authorize`; la convention demande un 403 pour une séance d'un autre formateur, pas seulement un 404. Lire la séance puis autoriser ne doit pas révéler l'existence à un utilisateur non autorisé : il faut mapper une distinction 404/403 conforme aux règles existantes.
- `api/tests/functional/planning/planning.spec.ts` — les tests F1/F2/F6/F9 ne sont pas encore des tests comportementaux complets ; plusieurs assertions restent faibles ou absentes.
- Runtime — Node/npm indisponibles : aucune suite Japa ou Vitest, aucun lint/build n'a été prouvé.

## Améliorations conseillées

- `front/src/pages/formateur/planning/PlanningPage.tsx` — extraire la requête initiale dans un hook/testable pour éviter un `useEffect` avec chargement; le fichier reste lisible et court.
- `front/src/api/planning.ts` — l'import `AttendanceStatus` est inutilisé, supprimer toute importation morte.
- `PlanningPage.tsx` — afficher clairement l'état en cours seulement si l'API fournit ce champ; l'emploi du temps peut simplement rendre chaque séance en carte sans inférer un état métier.
- Ajouter une fonction détaillée pour T8/T9 et des tests visuels ou assertions CSS réelles.

## Points positifs

- Aucun `fetch` hors `api/client.ts`.
- Aucun `dangerouslySetInnerHTML`.
- `canAct` vient du serveur via `Seance.isCurrent(now)`.
- `getDetail` charge les inscriptions ACTIVE et ne sérialise ni signature, ni IP, ni user agent.
- Les routes restent dans le fichier Zone B `planning.ts` et `App.tsx` n'est pas modifié.
- Les nouveaux fichiers respectent globalement les noms, dossiers et règles de simplicité du projet.

## Verdict : 🔁 Changements demandés
