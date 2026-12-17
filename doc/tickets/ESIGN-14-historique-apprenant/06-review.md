# Review — ESIGN-14 historique apprenant

## Verdict : 🔁 Changements demandés

## Points bloquants

- `api/app/services/student_history_service.ts` — preload de `seance` effectué avec deux appels séparés dont le deuxième peut écraser ou dupliquer le preload. Utiliser une seule chaîne explicite si nécessaire pour garantir `seance.classroom`.
- `api/app/controllers/student_history_controller.ts` — le rôle est vérifié avec `bouncer.with('main').authorize('isStudent')`; la syntaxe doit être confirmée à l'exécution avec les abilities du socle.
- `api/app/services/student_history_service.ts` — `status`/`finalStatus` sont basés sur `seance.status === CLOSED`, ce qui respecte le contrat, mais l'API doit être testée avec OPEN/CLOSED réels.
- `api/tests/functional/student/student_history.spec.ts` — F6/F7/F8 ne sont pas encore des tests comportementaux réels: ils ne créent aucun émargement ni séance.
- Runtime — l'API n'a pas démarré faute de `.env.test`; aucune preuve de filtrage par auth.user.

## Améliorations conseillées

- Ajouter les tests front T2/T5 erreur/réessayer et sécurité.
- Afficher une heure de signature explicite dans la carte, pas seulement le badge de statut.
- Calculer les statistiques de présence uniquement si elles sont réellement demandées par la maquette.

## Points positifs

- Aucun modèle/migration modifié.
- Aucun userId ni query pris dans le contrôleur/service.
- Réponse publique minimale sans signature, IP, userAgent ou profil étudiant.
- Aucun fetch hors `api/client.ts`.
- Aucun `dangerouslySetInnerHTML`.
- 3 tests front ciblés verts, lint et build passent.

## Verdict : 🔁 Changements demandés
