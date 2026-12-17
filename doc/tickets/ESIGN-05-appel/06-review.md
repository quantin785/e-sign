```text
Ticket : ESIGN-05
Zone : A
Agent : code-reviewer
Outil : Claude Code
Date : 2026-12-17
Verdict : ✅
```

# Review — ESIGN-05-appel

## Verdict : ✅ Approuvé

Aucun point bloquant. Quatre améliorations mineures sont conseillées, dont une (anomalie QA 1) à faire avant d'ouvrir la PR, car elle ne coûte que deux lignes.

## Contrôles lancés (Node 24)

- `api` : `node ace test` → **140 passés (140)** aux 2e et 3e exécutions. La **1re exécution a donné 138 passés, 2 échoués** (T18 `roll_call_service.spec.ts:287` et T27 `:444`, sur `countCorrections() === 0`) : la base de test contenait encore des lignes `emargement_corrections` laissées par le seed lancé pendant la QA. Le groupe « concurrence » vide les tables (`truncateAllTables`), donc l'exécution suivante passe. Voir l'amélioration n° 3.
- `api` : `npm run lint` et `npm run typecheck` → aucune erreur.
- `front` : `npx vitest run` → 17 fichiers, **139 tests passés** ; `npm run lint` (oxlint) sans erreur ; `npm run build` OK.

## Points bloquants

Aucun.

## Contrôles demandés

| Point | Résultat |
|---|---|
| Périmètre | Tous les fichiers sont en zone A (plan.md 3.1) : `start/routes/seance_live.ts`, `app/{controllers,services,validators}/seance_live/*`, `tests/{unit,functional}/seance_live/*`, `front/src/routes/seanceLive.tsx`, `front/src/api/seanceLive*.ts`, `pages/formateur/seance/*`, `components/seance/*`. Seule sortie : U33 dans `api/tests/unit/socle/routes.spec.ts` (`includeMembers` au lieu de `deepEqual`), acceptée et prévue par le plan (question 2). Pas de migration, pas de modèle, pas de policy, pas de dépendance ajoutée, `index.css`, `App.tsx`, `api/types.ts` et `client.ts` inchangés. |
| Auteur = `auth.user` | Oui. `roll_call_controller.ts:42` passe `auth.getUserOrFail()` au service ; `roll_call_service.ts:104` écrit `validatedBy.id`. Le validateur ne garde que `studentId` et `status` ; le `studentId` désigne l'apprenant appelé et est contrôlé contre les inscriptions `ACTIVE` de la classe de la séance (`assertAllEnrolled`, `:150-161`). Tests T7, T68, T73 couvrent les champs d'auteur ajoutés au corps. |
| Transaction + `forUpdate` | Corrects. `saveStatuses` et `validate` relisent la séance avec `forUpdate()` dans `db.transaction` (`:136-138`), revérifient `CLOSED` / « déjà validé » **sous verrou**, et toutes les écritures passent par `trx` (`updateOrCreateMany` avec `{ client: trx }`, `seance.save()` sur un modèle chargé avec `trx`). Le contrôle d'inscription est fait avant toute écriture : tout ou rien (T21, T55). Concurrence couverte en vrai (T32, T33, T69, T76 ; QA : 4 validate simultanés → 1 × 200, 3 × 409). |
| Ordre des refus | 401 (middleware) → 404 (`firstOrFail`) → 403 (policy) → 422 corps (VineJS, PUT) → 409 clôturée → 409 déjà validé → 422 non inscrit / statuts manquants. C'est l'ordre du plan (étape 5). La policy passe avant la validation du corps : un utilisateur sans droit n'apprend rien sur le format attendu. « Clôturée » avant « déjà validé » est commenté (`:140-143`) et testé (T23). |
| Fuite de données | Aucune. Réponses construites champ par champ (`toApiSeance`, `getRollCall`) : ni signature, ni IP, ni user agent, ni e-mail (T10, T13, T36). Un formateur d'une autre séance reçoit 403 avant toute lecture des inscrits (T40). |
| Front sans règle métier | Respecté. La complétude de l'appel n'est vérifiée que par le serveur (422 affiché) ; `isEditable` vient du serveur ; compteurs et messages de lecture seule sont de l'affichage. « Tous présents » est une aide de saisie prévue par le plan. |
| Appels API via `src/api/` | Oui : `front/src/api/seanceLive.ts` (via `apiGet` / `apiPut` / `apiPost` du client du socle, donc `X-XSRF-TOKEN` et `credentials`). Test T106 garde la règle (aucun `fetch` ni `/api` en dur dans la page et les composants). |
| CSRF / pas d'écriture en GET | PUT et POST protégés par Shield (T66, T83) ; le GET n'écrit rien (T45). |
| XSS | Noms affichés en texte React, pas de `dangerouslySetInnerHTML` (T107). |

## Améliorations conseillées

1. **Anomalie QA 1 — à corriger maintenant** · mineur · `api/app/validators/seance_live/roll_call_validator.ts:29-41`. Les règles VineJS `withoutDecimals` et `positive` n'ont pas de message dans le socle (`start/validator.ts`), d'où « The studentId field must be an integer / positive ». La skill impose des messages en français. Correction en zone A, sans toucher au socle : ajouter ces deux règles au fournisseur local (les noms de règle VineJS sont bien `withoutDecimals` et `positive`), par exemple :

   ```ts
   const STUDENT_ID_MESSAGES: Record<string, string> = {
     withoutDecimals: 'Ce champ doit être un nombre entier.',
     positive: 'Ce champ doit être un nombre positif.',
   }
   // dans getMessage, avant le repli sur le socle :
   if (STUDENT_ID_MESSAGES[rule]) return STUDENT_ID_MESSAGES[rule]
   ```

   et ajouter le cas à T8 (`roll_call_validator.spec.ts:136`).

2. **Doublons de requêtes dans l'API** · mineur.
   - Requête « inscriptions ACTIVE de la classe » écrite trois fois : `roll_call_service.ts:43-45`, `:156-158`, `:165-167` (la skill demande une fonction dès trois occurrences). Proposition : `function activeEnrollmentsOf(classroomId: number, client?: TransactionClientContract) { return Enrollment.query({ client }).where('classroomId', classroomId).where('status', 'ACTIVE') }`.
   - Chargement « séance + classe + formateur » écrit deux fois : `roll_call_controller.ts:47-49` (`findSeance`) et `roll_call_service.ts:115-119` (`#reload`). Exporter une seule fonction (ex. `findSeanceWithDetails` dans le service) et l'utiliser aux deux endroits ; ESIGN-06 à 10 en auront aussi besoin.

3. **Tests sensibles à l'état de la base** · mineur · `api/tests/unit/seance_live/roll_call_fixtures.ts:170-173` (`countCorrections`) et `countAllEmargements` (`:165-168`) comptent **toute** la table. Si la base de test n'est pas vide (cas rencontré ici, voir « Contrôles lancés »), T18 et T27 échouent alors que le code est correct. Correction : compter seulement les corrections de la séance du test (jointure sur `emargements.seance_id`), ou comparer le total avant et après l'action.

4. **Lisibilité de `openSeance`** · mineur · `roll_call_service.ts:173-177`. Dans `validate`, c'est `openSeance` qui enregistre aussi `rollCallValidatedAt` et `rollCallValidatedBy` : un débutant ne le devine pas au nom. Proposition : garder `openSeance` sans `save()` (`if (seance.status === 'PLANNED') seance.status = 'OPEN'`) et écrire `await seance.save()` explicitement dans `saveStatuses` et `validate`.

Petits détails sans conséquence : apostrophes mélangées dans `RollCallPage.tsx:49` (`l’appel`) et `:51` (`L'appel`) ; le message « déjà validé » est recopié côté front (`RollCallPage.tsx:51`), ce qui reste de l'affichage mais devra suivre si le message de l'API change.

## Avis sur les 3 anomalies de la QA

| # | À corriger maintenant ? | Raison |
|---|---|---|
| 1 — messages VineJS en anglais (`studentId` décimal / négatif) | **Oui** | Deux lignes en zone A, règle « messages en français » de la skill (voir amélioration 1). |
| 2 — corps `null` → `{ message: 'Données invalides.' }` | Non | Aucun client légitime n'envoie ce corps ; le format vient du gestionnaire d'erreurs du socle (`app/exceptions/handler.ts`), figé. À noter pour une éventuelle PR du socle. |
| 3 — « Accès refusé. » si la séance se termine pendant la saisie | Non, plus tard | Risque accepté par le plan. Une bonne correction touche le comportement de la page (recharger l'appel après un 403 ou 409 pour afficher le message de lecture seule, ce qui couvre aussi la suggestion QA sur le 409 d'un autre onglet) et demande d'adapter T99 (« saisie conservée »). À traiter avec ESIGN-09 / ESIGN-10, qui redéfinissent la fenêtre d'action après `ends_at`. |

## Points positifs

- Découpage net et lisible : contrôleur de 53 lignes (séance → policy → validateur → service → JSON), règles métier dans le service, exceptions métier dans `roll_call_errors.ts` avec messages français, sérialisation explicite dans `seance_json.ts` réutilisable par les tickets suivants.
- Fonctions courtes, retours anticipés, aucune imbrication profonde ; JSDoc courts et commentaires qui expliquent le pourquoi (ordre clôturée / validé, verrou de ligne, admin sur séance clôturée).
- Gestion de la concurrence réfléchie et prouvée par de vrais tests concurrents (sans transaction globale).
- Front simple : saisie en mémoire, un `PUT` puis un `POST` à la confirmation, boutons désactivés pendant l'envoi, état remplacé par la réponse du serveur ; composants d'affichage purs sans appel API ; accessibilité (`aria-pressed`, `role="group"`, cibles tactiles de 44 px).
- Tests nombreux et lisibles, titres qui citent la règle (R1, R2, R7, D2), bornes de la fenêtre « séance en cours » testées (T47 à T50) ; U33 assoupli de la façon minimale prévue, sans affaiblir le reste.

## Verdict : ✅ Approuvé

À faire avant la PR (non bloquant) : amélioration 1 (anomalie QA 1). Les améliorations 2 à 4 peuvent être faites dans la même passe ou au ticket suivant. Rappels du plan pour la PR : signaler à B la route ajoutée `GET /api/seances/:id/roll-call` et la modification de U33.
