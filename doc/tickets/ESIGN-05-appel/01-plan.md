```text
Ticket : ESIGN-05
Zone : A
Agent : ticket-planner
Outil : Claude Code
Date : 2026-12-17
```

# ESIGN-05-appel — Appel et validation de l'appel

Branche : `feat/ESIGN-05-appel` (depuis `develop`, qui contient ESIGN-01 et ESIGN-02) · Dev A · zone A.

## Besoin

Sur sa **séance en cours**, le formateur ouvre `/formateur/seances/:id/appel`, voit la liste des apprenants inscrits (inscription `ACTIVE`) dans la classe de la séance et donne à chacun un statut : Présent, Retard, Absent ou Excusé. Les statuts créent les lignes `Emargement` ; le premier enregistrement fait passer la séance `PLANNED → OPEN` (D2). Il valide ensuite l'appel, après une confirmation : la validation est refusée s'il manque un statut, n'est possible qu'une fois (`roll_call_validated_at`, `roll_call_validated_by`) et uniquement par le formateur de la séance (ou l'admin) pendant la séance en cours. Après validation, l'écran est en lecture seule : toute modification passera par les corrections (ESIGN-09).

## Type

Feature (tranche verticale : API + front).

## Questions ouvertes

Chaque question a une hypothèse par défaut : le développement peut avancer avec elle.

1. **Route de lecture absente du contrat.** Le contrat (plan.md, section 4) ne donne à ESIGN-05 que `PUT /seances/:id/roll-call` et `POST /seances/:id/roll-call/validate`. La page a besoin de lire la séance, les inscrits et les statuts déjà saisis. `GET /planning/seances/:id` (zone B, ESIGN-04) n'est pas fusionné et appartient à B.
   → hypothèse retenue : **ajouter `GET /api/seances/:id/roll-call`** dans `api/start/routes/seance_live.ts` (ajout dans la zone A, aucune route existante changée, aucune route de B touchée). À signaler à B dans la PR et à reporter dans le contrat (section 4) par une petite PR dédiée.
2. **Le test socle U33 va casser.** `api/tests/unit/socle/routes.spec.ts` vérifie que `/api` ne contient **que** les 4 routes du socle (« les 5 fichiers de zone sont vides »). Dès qu'ESIGN-05 déclare ses routes, `node ace test` échoue. Ce fichier est un test du socle (propriétaire A, figé).
   → hypothèse retenue : **modification minimale et signalée** de U33 : vérifier que les 4 routes du socle sont présentes (`assert.includeMembers`) au lieu d'une égalité exacte, et renommer le titre en conséquence. Aucune autre modification du socle. Les branches de B (ESIGN-04, 11, 12, 14) ont le même problème : prévenir B (le premier qui fusionne corrige, l'autre récupère la correction par `git pull origin develop`).
3. **Où placer les exceptions métier de la zone A ?** `AppException` (`api/app/exceptions/app_exception.ts`) dit que « les exceptions des deux zones en héritent », mais `api/app/exceptions/` n'est pas dans la liste des dossiers de la zone A (plan.md 3.1).
   → hypothèse retenue : les déclarer dans la zone A, `api/app/services/seance_live/roll_call_errors.ts` (classes qui héritent d'`AppException`, sans toucher `api/app/exceptions/`).
4. **Brouillon ou envoi en une fois ?** (choix demandé par le ticket)
   → hypothèse retenue : **l'API accepte un brouillon, le front envoie en une fois**.
   - `PUT /roll-call` enregistre (crée ou met à jour) les statuts reçus, même partiels : c'est « l'enregistrement de l'appel » de D2 (passage en `OPEN`), et il permet de reprendre l'appel après une déconnexion (parcours 2e : les statuts déjà enregistrés sont rechargés).
   - Le front garde les statuts en mémoire pendant la saisie (aucune requête par clic : pas de requêtes concurrentes ni d'ordre d'arrivée à gérer) ; au clic sur « Valider l'appel », après confirmation, il envoie **un** `PUT` avec tous les statuts saisis, puis le `POST /validate`.
   - Justification : c'est le plus simple qui respecte le contrat (deux routes distinctes), D2 et R7 ; la règle « tous les inscrits ont un statut » reste **uniquement côté serveur** (dans `validate`), le front ne la duplique pas. Inconvénient assumé : une saisie non validée est perdue si la page est rechargée avant le clic (l'appel prend une à deux minutes).
5. **L'admin et la fenêtre « séance en cours ».** `SeancePolicy.act` (socle, test U16) autorise l'admin sur **toutes** les séances, même passées, à venir ou clôturées.
   → hypothèse retenue : on garde la policy du socle telle quelle (l'admin peut faire l'appel à la place du formateur, `roll_call_validated_by` le trace) ; mais le **service** refuse toujours une séance `CLOSED` (409), y compris pour l'admin, car l'appel n'a plus de sens après la clôture (les corrections admin après clôture portent sur `final_status`, ESIGN-13).
6. **Lien vers le QR après validation.** La maquette a un bouton « Valider l'appel et afficher le QR » ; la page QR est ESIGN-06 (pas encore faite).
   → hypothèse retenue : bouton « Valider l'appel » ; après validation, message de succès et écran en lecture seule. Le lien « Afficher le QR » vers `/formateur/seances/:id/qr` sera ajouté par ESIGN-06.
7. **Éléments de la maquette hors périmètre.** La maquette parle d'une position de la salle (rayon 100 m) et n'a pas de bouton « Excusé ».
   → hypothèse retenue : pas de géolocalisation (ni dans AGENTS.md ni dans le plan) ; **quatre** boutons (Présent, Retard, Absent, Excusé) comme le demande le ticket. La colonne « Action / Modifier » de la maquette relève d'ESIGN-09.
8. **Collision avec la branche de B `origin/feat/ESIGN-04-Emploi-du-temps-formateur`.** L'agent planificateur n'a pas pu lancer `git show ... --stat` (pas d'accès au shell).
   → hypothèse retenue : d'après le contrat, B utilise `/api/planning/...`, `front/src/pages/formateur/planning/*` et `front/src/api/planning.ts` : aucun nom en commun avec ce plan (`/api/seances/:id/roll-call`, `pages/formateur/seance/*`, `components/seance/*`). **À vérifier par le développeur** avant de coder : `git show origin/feat/ESIGN-04-Emploi-du-temps-formateur --stat` ne doit montrer aucun fichier de la liste « Fichiers impactés ».

## Règles métier concernées

- L'identité de l'auteur vient **toujours** de `auth.user` : `roll_call_validated_by = auth.user.id`. Le corps contient l'identifiant des **apprenants appelés** (`studentId`), jamais celui de l'auteur ; chaque `studentId` est vérifié côté serveur (inscription `ACTIVE` dans la classe de la séance).
- **R1 formateur** : seul le formateur de la séance (`seance.trainer_id = auth.user.id`) ou l'admin ; un autre formateur ou un apprenant reçoit `403`.
- **R2 formateur** : l'appel n'est possible que sur la **séance en cours** (`Seance.isCurrent`, de `starts_at - 15 min` à `ends_at`), via `SeancePolicy.act` ; jamais sur une séance `CLOSED`.
- **R7 formateur** : chaque inscrit `ACTIVE` doit avoir un statut (`PRESENT | LATE | ABSENT | EXCUSED`) pour valider ; la validation n'a lieu **qu'une fois** (`roll_call_validated_at` non nul ⇒ refus). Après validation, plus aucun changement de statut par cet écran (les corrections avec motif sont ESIGN-09, R9).
- **D2** : la séance passe `OPEN` au premier enregistrement de l'appel (premier `PUT` qui écrit au moins un statut). La validation passe aussi la séance en `OPEN` si elle est encore `PLANNED` (cas d'une classe sans inscrit actif, ex. S2 / C2 du seed).
- Seules les inscriptions `ACTIVE` comptent : un apprenant `LEFT` ou `DONE` n'apparaît pas et ne peut pas recevoir de statut.
- `status` est le statut de l'appel ; `final_status` reste `null` (calculé à la clôture, ESIGN-10). Avant validation, changer un statut n'est **pas** une correction : pas de ligne `EmargementCorrection`.
- Un seul `Emargement` par apprenant et par séance (`UNIQUE(seance_id, user_id)`) : le `PUT` met à jour la ligne existante au lieu d'en créer une seconde.
- Sécurité : CSRF (Shield) sur le `PUT` et le `POST` ; aucune écriture en `GET` ; validation VineJS des statuts ; réponses construites à la main (jamais un modèle brut : pas de signature, d'IP ni de user agent) ; R11 formateur : la réponse ne contient que les apprenants de la séance (id, prénom, nom).

## Contrat de la zone A pour ce ticket

Toutes les routes sont sous `/api`, avec `middleware.auth()` (401 si non connecté ou compte désactivé), `:id` limité à un nombre (`router.matchers.number()`), 404 `{ message: 'Ressource introuvable.' }` si la séance n'existe pas.

### Format commun des réponses : `RollCall`

```ts
// Déclaré dans front/src/api/seanceLive.ts (type propre à la zone A, pas dans api/types.ts)
type RollCallStudent = {
  id: number              // id de l'utilisateur apprenant
  firstName: string
  lastName: string
  status: AttendanceStatus | null   // null : pas encore de ligne Emargement
}
type RollCall = {
  seance: Seance          // type commun du contrat (classroom et trainer inclus)
  students: RollCallStudent[]       // inscrits ACTIVE, triés par nom puis prénom
  isEditable: boolean     // calculé par le serveur : act autorisé, séance non CLOSED, appel non validé
}
```

### Routes

| Route | Droits | Corps | Réponses |
|---|---|---|---|
| `GET /seances/:id/roll-call` (ajout, question 1) | `SeancePolicy.view` (formateur de la séance, admin) : lecture possible même hors séance en cours, alors `isEditable = false` | — | `200 RollCall` · `403` · `404` |
| `PUT /seances/:id/roll-call` | `SeancePolicy.act` | `{ entries: [{ studentId: number, status: AttendanceStatus }] }` (1 à `MAX_ROLL_CALL_ENTRIES` = 200 lignes, `studentId` distincts) | `200 RollCall` · `403` (autre formateur, apprenant, hors séance en cours, CLOSED pour le formateur) · `409 { message }` appel déjà validé ou séance clôturée · `422 { errors }` corps invalide · `422 { message }` apprenant non inscrit (`ACTIVE`) dans la classe |
| `POST /seances/:id/roll-call/validate` | `SeancePolicy.act` | — | `200 RollCall` (`seance.rollCallValidatedAt` rempli, `isEditable = false`) · `403` · `409 { message }` déjà validé ou séance clôturée · `422 { message }` « N apprenant(s) n'ont pas de statut. » |

Messages (en français, dans les exceptions de `roll_call_errors.ts`) :
- `RollCallAlreadyValidatedException` (409) : « L'appel est déjà validé. Pour changer un statut, faites une correction. »
- `SeanceClosedException` (409) : « La séance est clôturée. »
- `StudentNotEnrolledException` (422) : « Un des apprenants n'est pas inscrit dans la classe de cette séance. »
- `IncompleteRollCallException` (422) : « Il manque le statut de N apprenant(s). »

Le `422` de validation VineJS garde le format du socle `{ errors: [{ field, message }] }` ; messages personnalisés en français pour `distinct` et pour la longueur de la liste (le message global `minLength` du socle parle de « caractères »).

## Critères d'acceptation

API
- [ ] `GET /api/seances/:id/roll-call` par F1 sur S1 renvoie la séance (format `Seance` du contrat), les 6 inscrits `ACTIVE` de C1 avec `status: null`, sans l'apprenant `LEFT`, et `isEditable: true`.
- [ ] Le même `GET` par F2 renvoie `403` ; par un apprenant `403` ; sans session `401` ; sur un id inexistant `404`.
- [ ] Le `GET` par F1 sur une séance passée, à venir ou clôturée renvoie `200` avec `isEditable: false` (lecture seule, R12).
- [ ] `PUT` par F1 sur S1 (en cours, `PLANNED`) avec des statuts pour 3 apprenants crée 3 lignes `Emargement` (`status` donné, `final_status`, `signed_at`, `method` nuls) et passe la séance en `OPEN` ; la réponse contient ces 3 statuts et 3 `null`.
- [ ] Un second `PUT` qui change un statut met à jour la ligne existante (toujours une seule ligne par apprenant), sans ligne `EmargementCorrection`.
- [ ] `PUT` refusé : `422` si `status` hors énumération, `studentId` absent ou non numérique, liste vide, `studentId` en double ; `422 { message }` si un `studentId` n'est pas inscrit `ACTIVE` dans la classe (y compris un apprenant `LEFT` ou d'une autre classe) ; aucune ligne écrite dans ces cas (transaction).
- [ ] `PUT` et `POST /validate` refusés en `403` pour F2 sur S1, pour un apprenant, pour F1 sur une séance passée ou à venir, et pour F1 sur une séance `CLOSED`.
- [ ] `PUT` et `POST /validate` refusés en `409` par l'admin sur une séance `CLOSED`.
- [ ] `PUT` et `POST /validate` sans en-tête CSRF valide : `403` (« Jeton de sécurité invalide. Rechargez la page. »).
- [ ] `POST /validate` avec un inscrit sans statut : `422` avec le nombre manquant ; `roll_call_validated_at` reste nul.
- [ ] `POST /validate` avec tous les statuts : `200`, `roll_call_validated_at` = heure du serveur, `roll_call_validated_by` = id de `auth.user` (l'admin s'il a validé), séance `OPEN`.
- [ ] Second `POST /validate` : `409` ; `roll_call_validated_at` et `roll_call_validated_by` inchangés.
- [ ] `PUT` après validation : `409`, aucun statut modifié.
- [ ] `POST /validate` sur une séance en cours dont la classe n'a aucun inscrit `ACTIVE` : `200`, séance `OPEN`.
- [ ] Un `user_id` / `trainerId` / `rollCallValidatedBy` ajouté dans le corps est ignoré.
- [ ] Les réponses ne contiennent ni `signature`, ni `ipAddress`, ni `userAgent`, ni l'e-mail des apprenants.

Front
- [ ] `/formateur/seances/:id/appel` (formateur ou admin) affiche le titre « Appel · <titre> », la date, l'horaire, la salle et la classe, des compteurs (Présents, En retard, Absents, Excusés, Sans statut, Inscrits) et une ligne par inscrit avec quatre boutons de statut (`aria-pressed` sur le bouton choisi).
- [ ] Les statuts déjà enregistrés (reprise après déconnexion) sont pré-sélectionnés au chargement.
- [ ] Un bouton « Tous présents » donne le statut Présent aux seuls apprenants sans statut.
- [ ] « Valider l'appel » ouvre une confirmation qui récapitule les compteurs et prévient qu'ensuite l'appel ne se modifiera plus que par correction ; « Annuler » ne fait aucune requête.
- [ ] « Confirmer » envoie un `PUT` avec les statuts saisis (sauté si aucun statut), puis le `POST /validate`, avec l'en-tête `X-XSRF-TOKEN` ; les boutons sont désactivés pendant l'envoi (pas de double validation).
- [ ] Après succès : message « Appel validé à HH:MM » et écran en lecture seule (boutons de statut désactivés, plus de bouton de validation).
- [ ] Une erreur de l'API (422 statuts manquants, 409, 403, réseau) s'affiche avec son message dans une `Alert` ; la saisie en cours est conservée.
- [ ] Si `isEditable` est faux au chargement, l'écran est en lecture seule avec un message adapté (appel déjà validé, séance clôturée, ou « L'appel n'est possible que pendant la séance en cours. »).
- [ ] `403` ou `404` au chargement : message d'erreur, aucune liste affichée. Un apprenant qui ouvre l'URL voit « Accès refusé. » (RequireRole du socle).
- [ ] Lien « ← Mon emploi du temps » vers `/formateur`.

## Fichiers impactés

| Fichier | Action | Rôle |
|---|---|---|
| `api/start/routes/seance_live.ts` | modifier (fichier vide de la zone A) | 3 routes `/api/seances/:id/roll-call` (GET, PUT) et `/validate` (POST), groupe `.prefix('/api').use(middleware.auth())` |
| `api/app/controllers/seance_live/roll_call_controller.ts` | créer | `RollCallController.show`, `.update`, `.validate` : charge la séance (`findOrFail`), autorise (`bouncer.with(SeancePolicy).authorize('view' \| 'act', seance)`), valide le corps, appelle le service, répond `RollCall` |
| `api/app/services/seance_live/roll_call_service.ts` | créer | `RollCallService.getRollCall(seance, canAct)`, `.saveStatuses(seanceId, entries)`, `.validate(seanceId, validatedBy: User)` ; transactions et verrou de ligne sur la séance |
| `api/app/services/seance_live/roll_call_errors.ts` | créer | 4 exceptions héritant d'`AppException` (question 3) |
| `api/app/services/seance_live/seance_json.ts` | créer | `toApiSeance(seance)` : format `Seance` du contrat (exige `preload('classroom')` et `preload('trainer')`), réutilisé par ESIGN-06 à 10 |
| `api/app/validators/seance_live/roll_call_validator.ts` | créer | `rollCallValidator` : `entries` (liste 1..200, `distinct('studentId')`), `studentId` entier positif, `status` dans `ATTENDANCE_STATUSES` ; messages français propres |
| `api/tests/unit/seance_live/roll_call_service.spec.ts` | créer (test-developer) | règles du service (OPEN, upsert, inscrits ACTIVE, complétude, une seule validation, CLOSED) |
| `api/tests/unit/seance_live/roll_call_validator.spec.ts` | créer (test-developer) | validation du corps |
| `api/tests/functional/seance_live/roll_call.spec.ts` | créer (test-developer) | routes HTTP : droits, CSRF, codes et formats de réponse |
| `api/tests/unit/socle/routes.spec.ts` | modifier, **hors zone stricte, signalé** (question 2) | U33 : `includeMembers` au lieu de l'égalité exacte |
| `front/src/api/seanceLive.ts` | créer | types `RollCallStudent`, `RollCall`, `RollCallEntry` ; `getRollCall`, `updateRollCall`, `validateRollCall` (via `apiGet`, `apiPut`, `apiPost`) |
| `front/src/routes/seanceLive.tsx` | modifier (fichier de la zone A) | `seanceLiveTrainerRoutes = [{ path: '/formateur/seances/:id/appel', element: <RollCallPage /> }]` |
| `front/src/pages/formateur/seance/RollCallPage.tsx` | créer | page : chargement, état des statuts, confirmation, envoi, messages |
| `front/src/pages/formateur/seance/RollCallPage.test.tsx` | créer (test-developer) | tests Vitest de la page (fetch simulé avec `test/fixtures`) |
| `front/src/components/seance/AttendanceStatusPicker.tsx` | créer | 4 boutons segmentés pour une ligne (`aria-pressed`, `disabled` en lecture seule), libellés français |
| `front/src/components/seance/RollCallSummary.tsx` | créer | cartes de compteurs (affichage pur) |
| `front/src/components/seance/RollCallConfirmation.tsx` | créer | panneau de confirmation dans la page (récapitulatif, Confirmer / Annuler) ; pas de `<dialog>.showModal()` (non géré par jsdom) |
| `front/src/components/seance/attendanceLabels.ts` | créer | libellés français des statuts (`PRESENT` → « Présent »…), partagé par les pages de la zone A |
| `front/src/components/seance/seance.css` | créer | styles de la zone A (liste d'appel, boutons de statut, compteurs, confirmation), importé par les composants ; utilise les variables de `index.css` (`--color-present`, `--color-late`, `--color-absent`, `--color-excused`…) sans modifier `index.css` |

Non modifiés : migrations, modèles, seed, `api/start/routes.ts`, `SeancePolicy`, `App.tsx`, `api/types.ts`, `api/client.ts`, `components/ui/*`, layouts, `index.css`. Aucune dépendance ajoutée.

## Modèle de données

Aucun changement, aucune migration. Champs utilisés :
- `seances.status` (`PLANNED → OPEN`), `seances.roll_call_validated_at`, `seances.roll_call_validated_by` (existent depuis ESIGN-01) ;
- `emargements` : `seance_id`, `user_id`, `status` (non nul) ; `final_status`, `signed_at`, `method`, `signature`, `entered_by`, `manual_reason`, `ip_address`, `user_agent` restent nuls ;
- `enrollments` : `classroom_id`, `user_id`, `status = 'ACTIVE'`.

Comme `emargements.status` est `NOT NULL`, un apprenant « sans statut » est simplement un inscrit sans ligne `Emargement` : le brouillon ne crée de ligne que pour les apprenants qui ont un statut.

## Étapes

1. **Vérifications préalables** : `git show origin/feat/ESIGN-04-Emploi-du-temps-formateur --stat` (aucun fichier en commun, question 8) ; prévenir B pour U33 (question 2) et la route `GET` ajoutée (question 1).
2. **Validateur** `roll_call_validator.ts` + tests unitaires (corps valide, statut inconnu, liste vide, doublon, `studentId` non entier, liste trop longue).
3. **Sérialisation** `seance_json.ts` (`toApiSeance`) et **exceptions** `roll_call_errors.ts`.
4. **Service** `roll_call_service.ts`, testé en unitaire avec la base de test (`withGlobalTransaction`) :
   - `getRollCall(seance, canAct)` : inscrits `ACTIVE` de la classe (préchargement de l'utilisateur, tri nom/prénom) + lignes `Emargement` de la séance → `RollCall` ; `isEditable = canAct && status !== 'CLOSED' && rollCallValidatedAt === null`.
   - `saveStatuses(seanceId, entries)` : dans `db.transaction`, relit la séance `forUpdate()` ; refuse `CLOSED` puis « déjà validé » (409) ; vérifie que tous les `studentId` ont une inscription `ACTIVE` dans la classe (sinon 422, rien n'est écrit) ; crée ou met à jour chaque ligne (`Emargement.updateOrCreateMany(['seanceId', 'userId'], ...)` avec le client de transaction) ; passe la séance en `OPEN` si elle est `PLANNED`.
   - `validate(seanceId, validatedBy)` : même transaction et verrou ; refuse `CLOSED` et « déjà validé » (409) ; compte les inscrits `ACTIVE` sans ligne (422 avec le nombre) ; remplit `rollCallValidatedAt = DateTime.now()`, `rollCallValidatedBy = validatedBy.id`, `status = 'OPEN'` si `PLANNED`.
5. **Contrôleur** `roll_call_controller.ts` (court : séance → policy → validateur → service → JSON) et **routes** dans `seance_live.ts` ; adapter U33 (question 2).
6. **Tests fonctionnels** `roll_call.spec.ts` : `loginAs` + `withCsrfToken()` (client Japa), un test sans jeton CSRF, les cas de droits (F2, apprenant, admin, anonyme), séance en cours / passée / à venir / clôturée (horaires relatifs à `DateTime.now()` avec des marges de 30 min, comme `seance_policy.spec.ts`), formats de réponse. Lancer `node ace test`, `npm run lint`, `npm run typecheck` dans `api/`.
7. **Front, couche API** `front/src/api/seanceLive.ts` (types + 3 fonctions).
8. **Front, composants** `attendanceLabels.ts`, `AttendanceStatusPicker`, `RollCallSummary`, `RollCallConfirmation`, `seance.css`.
9. **Front, page** `RollCallPage.tsx` (lit `:id` avec `useParams`, charge `getRollCall`, garde `statusesByStudentId` en état local, « Tous présents », confirmation, `updateRollCall` puis `validateRollCall`, remplace l'état par la réponse) et route dans `routes/seanceLive.tsx`. Tests Vitest de la page. Lancer `npm run lint`, `npm run build` (et `npx vitest run`) dans `front/`.
10. **Démo sur le seed** (`node ace migration:fresh --seed`, S1 est en cours pendant 1 h 50 après le seed) : F1 ouvre `/formateur/seances/<S1>/appel` ; valider avec un statut manquant → refus ; compléter, valider → succès, séance `OPEN`, lecture seule ; second `POST /validate` (curl ou rechargement) → 409 ; F2 sur S1 → 403.

## Risques et points d'attention

- **Droits** : toujours passer par `SeancePolicy` (`view` pour lire, `act` pour écrire) ; ne jamais lire `trainerId`, `userId` ou `rollCallValidatedBy` dans le corps. Le `studentId` du corps désigne l'apprenant appelé : il doit être contrôlé contre les inscriptions `ACTIVE` de **la classe de la séance**, sinon un formateur pourrait créer une ligne pour un apprenant d'une autre classe.
- **Admin** : la policy l'autorise partout ; le service doit quand même refuser `CLOSED` (question 5).
- **Concurrence** : deux onglets ou un double clic → verrou `forUpdate()` sur la séance dans la transaction ; la contrainte `UNIQUE(seance_id, user_id)` reste le filet. Le front désactive les boutons pendant l'envoi.
- **PUT réussi puis validate refusé** : la séance est `OPEN` avec un brouillon partiel ; c'est voulu (D2), le rechargement de la page affiche les statuts enregistrés.
- **Inscription qui change pendant l'appel** (apprenant inscrit ou retiré par l'admin) : la complétude est calculée au moment de la validation sur les inscrits `ACTIVE` ; une ligne d'un apprenant devenu `LEFT` reste en base mais n'est pas affichée (cas marginal, accepté).
- **Compte apprenant désactivé mais inscription `ACTIVE`** : il apparaît dans l'appel (la règle porte sur l'inscription) ; il ne pourra de toute façon pas se connecter pour signer.
- **Fin de séance** : `isCurrent` s'arrête à `ends_at` ; un appel commencé et non validé avant `ends_at` ne peut plus être validé par le formateur (403). Accepté pour ESIGN-05 ; la clôture automatique (D4, ESIGN-10) n'est pas dans ce ticket.
- **Tests dépendants de l'heure** : créer les séances relativement à `DateTime.now()` avec des marges larges ; la contrainte de chevauchement interdit deux séances du même formateur au même horaire (utiliser un formateur différent ou des horaires décalés).
- **Front sans règle métier** : le front n'empêche pas la validation quand il manque un statut ; c'est le serveur qui refuse (422), le front affiche le message. Les compteurs et les messages de lecture seule ne sont que de l'affichage à partir de `isEditable`, `status` et `rollCallValidatedAt`.
- **XSS** : noms des apprenants affichés en texte React, pas de `dangerouslySetInnerHTML`.
- **Accessibilité / rapidité** : boutons de 44 px minimum (`--touch-target`), `aria-pressed`, un clic par apprenant, « Tous présents » pour le cas courant.
- **Conflits avec B** : `index.css` non modifié (styles dans `components/seance/seance.css`) ; seul `api/tests/unit/socle/routes.spec.ts` sort de la zone stricte (question 2), à annoncer dans la PR.
