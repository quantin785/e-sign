```text
Ticket : ESIGN-05
Zone : A
Agent : test-designer
Outil : Claude Code
Date : 2026-12-17
```

# Tests — ESIGN-05-appel

Convention de lecture : S1 = séance en cours de F1 (classe C1 : 6 inscrits `ACTIVE`, 1 inscrit `LEFT`), F2 = autre formateur, ADMIN = administrateur, « séance passée / à venir / clôturée » = séance de F1 hors de la fenêtre `isCurrent` ou `CLOSED`. Les séances de test sont créées relativement à `DateTime.now()` (marges larges de 30 min, sauf les tests de limites). Le CSRF des tests fonctionnels passe par `withCsrfToken()` (client Japa), sauf T66 et T83.

Les tests sont numérotés T1 à T111 (19 ont ensuite été supprimés comme doublons, sans renumérotation : voir les lignes barrées) ; titres de tests à rédiger en français avec la règle citée (ex. `R7 formateur : ...`).

## Couverture des critères

| Critère d'acceptation | Tests qui le couvrent |
|---|---|
| GET nominal : séance, 6 inscrits `ACTIVE` à `null`, sans le `LEFT`, `isEditable: true` | T11, T12, T14, T35, T36 |
| GET : F2 403, apprenant 403, anonyme 401, id inexistant 404 | T40, T41, T42, T43 (T44, T46 supprimés : socle) |
| GET hors séance en cours / clôturée : 200 et `isEditable: false` | T14, T37, T48 (T47, T49, T50 supprimés : socle) |
| PUT crée les lignes, séance `OPEN`, réponse 3 statuts + 3 `null` | T16, T17, T24, T51 |
| Second PUT met à jour la ligne, sans `EmargementCorrection` | T18, T19 (T52 supprimé) |
| PUT refusé 422 (corps invalide, non inscrit, `LEFT`, autre classe), rien d'écrit | T2 à T8, T20, T21, T54, T56 (T55, T57 supprimés) |
| PUT / validate 403 (F2, apprenant, séance passée, à venir, CLOSED pour F1) | T58, T59, T61, T62, T77, T78, T80, T81 |
| PUT / validate 409 pour l'admin sur CLOSED | T23, T31, T63 (T82 supprimé) |
| PUT / validate sans CSRF valide : 403 | T66, T83 |
| validate avec statut manquant : 422 + nombre, rien de validé | T25, T26, T70 |
| validate complet : 200, heure serveur, `validated_by = auth.user`, `OPEN` | T27, T71, T72, T73 |
| Second validate : 409, valeurs inchangées | T30, T76 (T75 supprimé) |
| PUT après validation : 409, aucun statut modifié | T22 (T65 supprimé) |
| validate sans inscrit `ACTIVE` : 200, `OPEN` | T15, T28 (T74 supprimé) |
| `user_id` / `trainerId` / `rollCallValidatedBy` du corps ignorés | T7, T68, T73 |
| Réponses sans signature, IP, user agent, e-mail | T10, T13, T36, T85 |
| Front : affichage, compteurs, 4 boutons `aria-pressed` | T86 à T88 (T109, T110 supprimés : composants testés via la page) |
| Front : statuts enregistrés pré-sélectionnés | T89 |
| Front : « Tous présents » ne touche que les sans-statut | T91 |
| Front : confirmation récapitulative, « Annuler » sans requête | T92, T93 |
| Front : « Confirmer » PUT puis POST, `X-XSRF-TOKEN`, boutons désactivés | T94 à T96 |
| Front : succès « Appel validé à HH:MM » et lecture seule | T97 |
| Front : erreurs API affichées, saisie conservée | T98 à T100 |
| Front : `isEditable` faux au chargement, lecture seule + message | T101 |
| Front : 403 / 404 au chargement, apprenant « Accès refusé. » | T102, T103, T105 |
| Front : lien « ← Mon emploi du temps » | T104 |
| Socle : U33 ne vérifie plus que la présence des 4 routes | T34 |
| Contraintes (pas de `fetch` hors `api/`, pas de `dangerouslySetInnerHTML`) | T107, T108 (T106 supprimé : lint `react/no-danger` pour `dangerouslySetInnerHTML`) |

## Tests unitaires

Fichiers prévus : `api/tests/unit/seance_live/roll_call_validator.spec.ts`, `roll_call_service.spec.ts`, `roll_call_errors_json.spec.ts` (erreurs et `toApiSeance`), et la modification de `api/tests/unit/socle/routes.spec.ts`. Service testé avec `testUtils.db().withGlobalTransaction()` et les factories ; la concurrence (T32, T33) demande de vrais commits : `group.each.setup` qui nettoie les tables à la place de la transaction globale pour ces deux tests.

### Validateur `rollCallValidator`

- [x] T1 — Un corps valide est accepté.
  - Préparer : `{ entries: [{ studentId: 3, status: 'PRESENT' }, { studentId: 4, status: 'EXCUSED' }] }`.
  - Agir : `rollCallValidator.validate(corps)`.
  - Vérifier : retourne les deux lignes avec les mêmes valeurs, les quatre statuts `PRESENT`, `LATE`, `ABSENT`, `EXCUSED` sont acceptés.
- [x] T2 — R7 formateur : un `status` hors énumération, absent, en minuscules ou `null` est refusé.
  - Préparer : `'PRESENTT'`, `'present'`, `''`, `null`, champ absent, nombre `1`.
  - Agir : valider chaque corps.
  - Vérifier : erreur de validation sur `entries.0.status` dans chaque cas.
- [x] T3 — `studentId` absent, texte non numérique, décimal, `0` ou négatif est refusé.
  - Préparer : `undefined`, `'abc'`, `1.5`, `0`, `-2`, `null`.
  - Agir : valider chaque corps.
  - Vérifier : erreur sur `entries.0.studentId` dans chaque cas.
- [x] T4 — `entries` absent, `null`, non-liste ou liste vide est refusé (limite basse : 0 ligne).
  - Préparer : `{}`, `{ entries: null }`, `{ entries: 'x' }`, `{ entries: [] }`.
  - Agir : valider.
  - Vérifier : erreur sur `entries`, message en français (pas de « caractères »).
- [x] T5 — Un `studentId` en double dans la liste est refusé.
  - Préparer : deux lignes avec `studentId: 3` (statuts différents).
  - Agir : valider.
  - Vérifier : erreur dont le message français parle d'un apprenant en double.
- [x] T6 — Limite haute : 200 lignes acceptées, 201 refusées.
  - Préparer : deux listes de `studentId` distincts, longueurs 200 et 201.
  - Agir : valider.
  - Vérifier : 200 passe ; 201 échoue sur `entries` avec un message français sur le nombre de lignes.
- [x] T7 — Les champs en trop (`userId`, `trainerId`, `rollCallValidatedBy`, `enteredBy`, `finalStatus`) ne ressortent pas du résultat validé.
  - Préparer : corps valide + ces champs, à la racine et dans une ligne.
  - Agir : valider.
  - Vérifier : le résultat ne contient que `entries[].studentId` et `entries[].status`.
- [x] T8 — Les messages d'erreur du validateur sont en français et propres au ticket.
  - Préparer : un corps invalide par règle (statut, doublon, longueur de liste).
  - Agir : valider et lire `messages`.
  - Vérifier : aucun message anglais, aucun « caractères ».
  - Ajout (review point 1) : `studentId` décimal (`1.5`) et négatif (`-3`) renvoient un message en français (messages `withoutDecimals` et `positive` à ajouter au validateur) ; ce cas échoue tant que le code n'est pas corrigé.

### Exceptions et `toApiSeance`

- ~~T9~~ supprimé (doublon de tests des exceptions du socle).
- [x] T10 — `toApiSeance` produit exactement le format `Seance` du contrat, sans champ sensible.
  - Préparer : séance avec `preload('classroom')` et `preload('trainer')`, appel validé.
  - Agir : `toApiSeance(seance)`.
  - Vérifier : champs du contrat en camelCase (dont `rollCallValidatedAt`), `classroom` et `trainer` présents ; le formateur sans e-mail ni mot de passe ; dates en ISO.

### Service : `RollCallService.getRollCall`

- [x] T11 — Liste les inscrits `ACTIVE` de la classe, triés par nom puis prénom, `status: null` sans ligne.
  - Préparer : S1, 6 inscrits `ACTIVE` créés dans le désordre, deux homonymes de nom avec prénoms différents, aucune ligne `Emargement`.
  - Agir : `getRollCall(seance, true)`.
  - Vérifier : 6 apprenants, ordre nom puis prénom, chacun `{ id, firstName, lastName, status: null }`.
- [x] T12 — Un inscrit `LEFT` ou `DONE` n'apparaît pas, même avec une ligne `Emargement`.
  - Préparer : un inscrit `LEFT` (avec une ligne `PRESENT`), un `DONE`, un `ACTIVE`.
  - Agir : `getRollCall`.
  - Vérifier : seul l'inscrit `ACTIVE` est retourné.
- [x] T13 — Reprend les statuts déjà enregistrés et n'expose aucun champ sensible.
  - Préparer : 2 lignes (`PRESENT`, `LATE`) avec `signature`, `ip_address`, `user_agent` remplis, 4 inscrits sans ligne.
  - Agir : `getRollCall`.
  - Vérifier : statuts `PRESENT`, `LATE` et 4 `null` ; objets sans `signature`, `ipAddress`, `userAgent`, `email`, ni `finalStatus`.
- [x] T14 — `isEditable` vaut `canAct && status !== 'CLOSED' && rollCallValidatedAt === null`.
  - Préparer : quatre cas : `canAct=true` séance `PLANNED` ; `canAct=false` ; séance `CLOSED` ; appel validé.
  - Agir : `getRollCall` pour chaque cas.
  - Vérifier : `true`, `false`, `false`, `false`.
- [x] T15 — Aucun inscrit `ACTIVE` : liste vide, pas d'erreur.
  - Préparer : classe sans inscrit (cas S2 / C2) ou avec uniquement des `LEFT`.
  - Agir : `getRollCall`.
  - Vérifier : `students: []`, `isEditable` suit la règle de T14.

### Service : `RollCallService.saveStatuses`

- [x] T16 — D2 : le premier enregistrement crée les lignes et passe la séance `PLANNED → OPEN`.
  - Préparer : S1 `PLANNED`, 6 inscrits, 3 entrées (`PRESENT`, `LATE`, `ABSENT`).
  - Agir : `saveStatuses(S1.id, entries)`.
  - Vérifier : 3 lignes `Emargement` avec le `status` donné ; `final_status`, `signed_at`, `method`, `signature`, `entered_by`, `manual_reason`, `ip_address`, `user_agent` nuls ; séance `OPEN` ; `roll_call_validated_at` nul ; la réponse a 3 statuts et 3 `null`.
- [x] T17 — Un enregistrement partiel (brouillon) est accepté : un seul statut sur 6.
  - Préparer : S1, 1 entrée.
  - Agir : `saveStatuses`.
  - Vérifier : 1 ligne, 5 apprenants à `null`, pas d'erreur de complétude.
- [x] T18 — Un second appel met à jour la ligne existante (une seule ligne par apprenant).
  - Préparer : un premier `saveStatuses` avec `PRESENT` pour A et B.
  - Agir : second `saveStatuses` avec `ABSENT` pour A et `LATE` pour C.
  - Vérifier : A `ABSENT`, B toujours `PRESENT` (non cité : inchangé), C `LATE` ; 3 lignes au total ; même `id` de ligne pour A.
- [x] T19 — Avant validation, changer un statut n'est pas une correction.
  - Préparer : comme T18.
  - Agir : second `saveStatuses`.
  - Vérifier : table `emargement_corrections` vide ; `final_status` toujours nul.
- [x] T20 — Refuse (422 `StudentNotEnrolledException`) un `studentId` non inscrit `ACTIVE` dans la classe de la séance : inscrit `LEFT`, inscrit `DONE`, apprenant d'une autre classe, id inexistant, utilisateur non apprenant (formateur).
  - Préparer : un cas par `studentId` invalide, seul, dans une entrée.
  - Agir : `saveStatuses`.
  - Vérifier : exception `StudentNotEnrolledException` ; aucune ligne créée ; séance toujours `PLANNED`.
- [x] T21 — Atomicité : une entrée invalide parmi des valides n'écrit rien.
  - Préparer : 3 entrées valides + 1 apprenant d'une autre classe.
  - Agir : `saveStatuses`.
  - Vérifier : exception ; 0 ligne ; séance toujours `PLANNED` (transaction annulée).
- [x] T22 — R7 formateur : après validation, `saveStatuses` est refusé (409 `RollCallAlreadyValidatedException`) et rien ne change.
  - Préparer : appel complet validé ; statuts connus.
  - Agir : `saveStatuses` avec un statut différent.
  - Vérifier : exception ; statuts en base inchangés ; `roll_call_validated_at` inchangé.
- [x] T23 — Une séance `CLOSED` est refusée (409 `SeanceClosedException`), y compris si l'appel n'a jamais été validé ; l'erreur `CLOSED` est testée avant « déjà validé ».
  - Préparer : séance `CLOSED` ; variante `CLOSED` + appel validé.
  - Agir : `saveStatuses`.
  - Vérifier : `SeanceClosedException` dans les deux cas ; rien écrit.
- [x] T24 — Une séance déjà `OPEN` reste `OPEN` et `roll_call_validated_*` ne sont pas touchés par un enregistrement.
  - Préparer : séance `OPEN`, appel non validé.
  - Agir : `saveStatuses`.
  - Vérifier : statut `OPEN`, `roll_call_validated_at` et `roll_call_validated_by` nuls.

### Service : `RollCallService.validate`

- [x] T25 — R7 formateur : refuse (422 `IncompleteRollCallException`) s'il manque des statuts, avec le nombre exact.
  - Préparer : 6 inscrits, 4 lignes.
  - Agir : `validate(S1.id, trainer)`.
  - Vérifier : message « Il manque le statut de 2 apprenant(s). » ; `roll_call_validated_at` et `roll_call_validated_by` nuls ; statut de séance inchangé.
- [x] T26 — Statuts partiels puis complétés : le refus puis la validation réussie.
  - Préparer : `saveStatuses` pour 3 apprenants ; `validate` (refus attendu) ; `saveStatuses` pour les 3 autres ; `validate`.
  - Agir : l'enchaînement.
  - Vérifier : premier `validate` en erreur (manque 3), second réussit ; 6 lignes.
- [x] T27 — Validation complète : date serveur, auteur = l'utilisateur passé, séance `OPEN`.
  - Préparer : S1 `PLANNED`, 6 statuts enregistrés ; noter `DateTime.now()` avant et après.
  - Agir : `validate(S1.id, F1)`.
  - Vérifier : `roll_call_validated_at` entre les deux bornes ; `roll_call_validated_by = F1.id` ; statut `OPEN` ; `final_status` nul sur toutes les lignes ; aucune ligne `EmargementCorrection`.
- [x] T28 — Classe sans inscrit `ACTIVE` : la validation réussit et passe `PLANNED → OPEN`.
  - Préparer : séance dont la classe n'a aucun inscrit `ACTIVE`.
  - Agir : `validate`.
  - Vérifier : validée, `OPEN`, aucune ligne `Emargement`.
- [x] T29 — Seuls les inscrits `ACTIVE` comptent pour la complétude : un `LEFT` ou `DONE` sans statut ne bloque pas.
  - Préparer : 2 inscrits `ACTIVE` avec statut, 1 `LEFT` et 1 `DONE` sans ligne ; variante : le `LEFT` a une ligne `PRESENT`.
  - Agir : `validate`.
  - Vérifier : succès dans les deux variantes.
- [x] T30 — Seconde validation : 409 `RollCallAlreadyValidatedException`, valeurs inchangées.
  - Préparer : appel validé par F1 ; noter `validated_at` et `validated_by`.
  - Agir : `validate(S1.id, admin)`.
  - Vérifier : exception ; `validated_at` et `validated_by` (toujours F1) identiques.
- [x] T31 — Séance `CLOSED` : 409 `SeanceClosedException`, même avec un appel complet.
  - Préparer : séance `CLOSED`, tous les statuts présents, non validée.
  - Agir : `validate`.
  - Vérifier : exception ; `roll_call_validated_at` nul.
- ~~T32~~ supprimé (doublon de T76 (concurrence)).
- [x] T33 — Concurrence : `saveStatuses` et `validate` simultanés ne laissent pas modifier un statut après validation.
  - Préparer : appel complet ; `saveStatuses` change un statut de `PRESENT` à `ABSENT`.
  - Agir : lancer `saveStatuses` et `validate` en parallèle, plusieurs fois.
  - Vérifier : ou bien le PUT passe avant (validation après avec le nouveau statut), ou bien il est refusé en 409 ; dans tous les cas le statut en base est cohérent avec l'ordre observé et jamais modifié après `roll_call_validated_at`.

### Socle (non-régression)

- [x] T34 — U33 modifié : l'API déclare au moins les 4 routes du socle, sans exiger l'égalité exacte.
  - Préparer : `router.commit()` puis lister les routes `/api` (sans HEAD), comme aujourd'hui.
  - Agir : `assert.includeMembers(routes, ['GET /api/health', 'GET /api/me', 'POST /api/auth/login', 'POST /api/auth/logout'])`.
  - Vérifier : le test passe avec les routes d'ESIGN-05 déclarées en plus ; le titre est renommé (« ... déclare au moins les 4 routes du socle ») ; aucune autre ligne du fichier ne change ; la suite existante du socle passe toujours inchangée.

## Tests fonctionnels

Fichier prévu : `api/tests/functional/seance_live/roll_call.spec.ts`. Connexion via `loginAs`, jeton CSRF via `withCsrfToken()`.

### GET `/api/seances/:id/roll-call`

- [x] T35 — Nominal : F1 sur S1 reçoit 200, la séance au format `Seance` du contrat, 6 inscrits `ACTIVE` avec `status: null`, sans l'apprenant `LEFT`, `isEditable: true`.
  - Préparer : seed ou factories (S1, C1).
  - Agir : `GET` connecté F1.
  - Vérifier : 200 ; `seance.classroom` et `seance.trainer` présents ; 6 `students` triés ; `isEditable: true`.
- [x] T36 — La réponse ne contient ni `signature`, `ipAddress`, `userAgent`, ni e-mail, ni autre donnée que id, prénom, nom, statut.
  - Préparer : lignes `Emargement` avec champs sensibles remplis.
  - Agir : `GET` en F1 ; chercher dans le JSON brut.
  - Vérifier : les clés interdites et les e-mails des apprenants n'apparaissent nulle part (R11 formateur).
- [x] T37 — Lecture seule hors séance en cours : séance passée, séance à venir, séance clôturée → 200, `isEditable: false`.
  - Préparer : trois séances de F1 (créées à des horaires distincts, sans chevauchement).
  - Agir : `GET` en F1 pour chacune.
  - Vérifier : 200 et `isEditable: false` à chaque fois ; `students` listés.
- [x] T38 — Après validation : `isEditable: false` et `seance.rollCallValidatedAt` rempli, statuts affichés.
  - Préparer : appel complet validé.
  - Agir : `GET` en F1.
  - Vérifier : 200 ; `isEditable: false` ; 6 statuts non nuls.
- [x] T39 — Admin : `GET` sur n'importe quelle séance, 200.
  - Préparer : S1 de F1, ADMIN connecté.
  - Agir : `GET`.
  - Vérifier : 200 ; `isEditable: true` sur S1 en cours ; `isEditable: false` sur une séance `CLOSED`.
- [x] T40 — R1 formateur : F2 reçoit 403 sur la séance de F1.
  - Préparer : F2 connecté.
  - Agir : `GET` sur S1.
  - Vérifier : 403 ; aucune donnée d'apprenant dans le corps.
- [x] T41 — Un apprenant reçoit 403, y compris un apprenant inscrit à C1.
  - Préparer : apprenant de C1 connecté.
  - Agir : `GET` sur S1.
  - Vérifier : 403.
- [x] T42 — Non connecté : 401.
  - Préparer : aucune session.
  - Agir : `GET` sur S1.
  - Vérifier : 401 `{ message }` du socle.
- [x] T43 — Séance inexistante : 404 `{ message: 'Ressource introuvable.' }`.
  - Préparer : id jamais créé (ex. 999999).
  - Agir : `GET` en F1.
  - Vérifier : 404 et message exact.
- ~~T44~~ supprimé (doublon de socle (matcher de route)).
- [x] T45 — Aucune écriture en GET.
  - Préparer : S1 `PLANNED`, aucune ligne ; compter les lignes `Emargement`, `emargement_corrections`.
  - Agir : plusieurs `GET` en F1 et en ADMIN.
  - Vérifier : séance toujours `PLANNED`, `roll_call_validated_at` nul, nombres de lignes inchangés. Vérifier aussi que `PUT`/`POST` ne sont pas atteignables par `GET` (`GET .../validate` : 404 ou 405).
- ~~T46~~ supprimé (doublon de socle (compte désactivé)).

### Limites de la fenêtre « séance en cours » (`isCurrent`)

L'heure est figée avec `Settings.now` de Luxon si le projet l'utilise ; sinon marge d'1 minute autour de la borne.

- ~~T47~~ supprimé (doublon de `seance_model.spec.ts` du socle).
- [x] T48 — Borne basse refusée : séance qui commence dans 16 min : `PUT` et `POST validate` 403, `GET` 200 avec `isEditable: false`.
  - Préparer : `starts_at = now + 16 min`.
  - Agir : `GET`, `PUT`, `POST validate` en F1.
  - Vérifier : 200 (`isEditable: false`), 403, 403 ; rien d'écrit.
- ~~T49~~ supprimé (doublon de `seance_model.spec.ts` du socle).
- ~~T50~~ supprimé (doublon de `seance_model.spec.ts` du socle).

### PUT `/api/seances/:id/roll-call`

- [x] T51 — Nominal : F1 enregistre 3 statuts sur S1 `PLANNED` : 3 lignes créées, séance `OPEN`, réponse 3 statuts + 3 `null`.
  - Préparer : S1 `PLANNED`.
  - Agir : `PUT` `{ entries: [3 lignes] }` en F1.
  - Vérifier : 200 `RollCall` ; en base `status` donné, `final_status`, `signed_at`, `method` nuls ; séance `OPEN`.
- ~~T52~~ supprimé (doublon de T18 du service).
- [x] T53 — `PUT` complet des 6 inscrits : 200, 6 statuts non nuls dans la réponse, appel pas encore validé (`rollCallValidatedAt` nul, `isEditable: true`).
  - Préparer : S1.
  - Agir : `PUT` avec les 6 apprenants.
  - Vérifier : comme décrit.
- [x] T54 — Corps invalide : 422 `{ errors: [{ field, message }] }`, aucune ligne écrite.
  - Préparer : table de corps : statut hors énumération, `studentId` absent, `studentId` non numérique, liste vide, `entries` absent, `studentId` en double.
  - Agir : `PUT` en F1 pour chaque cas.
  - Vérifier : 422 avec `errors` ; 0 ligne ; séance toujours `PLANNED`.
- ~~T55~~ supprimé (doublon de T20 du service).
- [x] T56 — `studentId` d'un apprenant d'une autre classe : 422, aucune ligne créée pour lui dans S1.
  - Préparer : apprenant de C2.
  - Agir : `PUT` en F1.
  - Vérifier : 422 ; aucune ligne `Emargement` pour cet apprenant.
- ~~T57~~ supprimé (doublon de T20 du service).
- [x] T58 — R1 formateur : F2 reçoit 403 sur S1, rien d'écrit.
  - Préparer : F2 connecté.
  - Agir : `PUT` valide.
  - Vérifier : 403 ; 0 ligne ; séance `PLANNED`.
- [x] T59 — Un apprenant (même inscrit à C1, même marqué dans le corps) reçoit 403.
  - Préparer : apprenant de C1 connecté.
  - Agir : `PUT` avec sa propre ligne.
  - Vérifier : 403 ; 0 ligne.
- [x] T60 — Non connecté : 401.
  - Préparer : aucune session (avec jeton CSRF valide).
  - Agir : `PUT`.
  - Vérifier : 401.
- [x] T61 — R2 formateur : F1 sur une séance passée ou à venir : 403, rien d'écrit.
  - Préparer : deux séances de F1 hors fenêtre.
  - Agir : `PUT` valide sur chacune.
  - Vérifier : 403 ; 0 ligne.
- [x] T62 — F1 sur sa séance `CLOSED` : 403, rien d'écrit.
  - Préparer : séance `CLOSED` de F1.
  - Agir : `PUT`.
  - Vérifier : 403.
- [x] T63 — Admin sur une séance `CLOSED` : 409 `{ message: 'La séance est clôturée.' }`, rien d'écrit.
  - Préparer : séance `CLOSED`, ADMIN connecté.
  - Agir : `PUT`.
  - Vérifier : 409 et message ; 0 nouvelle ligne.
- [x] T64 — Admin sur la séance en cours d'un formateur : 200 (la policy `act` le permet).
  - Préparer : ADMIN connecté, S1.
  - Agir : `PUT` valide.
  - Vérifier : 200 ; lignes créées ; séance `OPEN`.
- ~~T65~~ supprimé (doublon de T22 du service).
- [x] T66 — CSRF : `PUT` sans jeton, ou avec un faux jeton : 403 « Jeton de sécurité invalide. Rechargez la page. », rien d'écrit.
  - Préparer : F1 connecté (`TestBrowser` du socle) ; `xsrfToken: null` puis `'faux'`.
  - Agir : `PUT` valide.
  - Vérifier : 403 avec ce message ; 0 ligne ; séance `PLANNED`.
- [x] T67 — Séance inexistante : 404 `{ message: 'Ressource introuvable.' }`.
  - Préparer : F1 connecté.
  - Agir : `PUT /api/seances/999999/roll-call`.
  - Vérifier : 404 et message exact.
- [x] T68 — Les champs d'auteur du corps sont ignorés : `userId`, `trainerId`, `rollCallValidatedBy`, `enteredBy`, `finalStatus`, `status` de séance.
  - Préparer : corps valide + ces champs avec les identifiants de F2 et de l'admin.
  - Agir : `PUT` en F1.
  - Vérifier : 200 ; `trainer_id` de la séance inchangé ; `roll_call_validated_by` nul ; `entered_by` et `final_status` nuls ; séance `OPEN` (pas la valeur du corps).
- ~~T69~~ supprimé (doublon de T76 et T33 (concurrence)).

### POST `/api/seances/:id/roll-call/validate`

- [x] T70 — R7 formateur : un inscrit sans statut : 422 `{ message }` avec le nombre manquant, rien de validé.
  - Préparer : 6 inscrits, 4 statuts enregistrés.
  - Agir : `POST` en F1.
  - Vérifier : 422 « Il manque le statut de 2 apprenant(s). » ; `roll_call_validated_at` nul.
- [x] T71 — Tous les statuts présents : 200, `RollCall` avec `seance.rollCallValidatedAt` rempli, `isEditable: false`, séance `OPEN`.
  - Préparer : 6 statuts enregistrés.
  - Agir : `POST` en F1.
  - Vérifier : 200 ; en base `roll_call_validated_at` ≈ maintenant (heure serveur), `roll_call_validated_by = F1.id`, statut `OPEN`.
- [x] T72 — L'admin qui valide est tracé : `roll_call_validated_by = admin.id` (pas l'id du formateur de la séance).
  - Préparer : ADMIN connecté, appel complet.
  - Agir : `POST`.
  - Vérifier : 200 ; `roll_call_validated_by = admin.id`.
- [x] T73 — Le corps du `POST` est ignoré : `rollCallValidatedBy`, `rollCallValidatedAt`, `userId`, `trainerId`.
  - Préparer : corps avec l'id de F2 et une date lointaine.
  - Agir : `POST` en F1.
  - Vérifier : 200 ; `validated_by = F1.id` ; `validated_at` = heure du serveur (pas la date du corps).
- ~~T74~~ supprimé (doublon de T28 du service).
- ~~T75~~ supprimé (doublon de T30 du service).
- [x] T76 — Double requête simultanée (double clic) : un 200 et un 409, une seule validation.
  - Préparer : appel complet.
  - Agir : deux `POST` en parallèle.
  - Vérifier : un 200 et un 409 (jamais deux 200, jamais de 500) ; un seul horodatage.
- [x] T77 — R1 formateur : F2 reçoit 403, rien de validé.
  - Préparer : F2 connecté, appel complet sur S1.
  - Agir : `POST`.
  - Vérifier : 403 ; `roll_call_validated_at` nul.
- [x] T78 — Un apprenant reçoit 403.
  - Préparer : apprenant de C1 connecté.
  - Agir : `POST`.
  - Vérifier : 403 ; rien de validé.
- [x] T79 — Non connecté : 401.
  - Préparer : aucune session.
  - Agir : `POST`.
  - Vérifier : 401.
- [x] T80 — R2 formateur : F1 sur séance passée ou à venir : 403.
  - Préparer : deux séances hors fenêtre, appel complet.
  - Agir : `POST`.
  - Vérifier : 403 ; rien de validé.
- [x] T81 — F1 sur sa séance `CLOSED` : 403.
  - Préparer : séance `CLOSED`.
  - Agir : `POST`.
  - Vérifier : 403.
- ~~T82~~ supprimé (doublon de T31 du service).
- [x] T83 — CSRF : `POST` sans jeton ou avec un faux jeton : 403 « Jeton de sécurité invalide. Rechargez la page. », rien de validé.
  - Préparer : F1 connecté, appel complet ; `xsrfToken: null` puis `'faux'`.
  - Agir : `POST`.
  - Vérifier : 403 et message ; `roll_call_validated_at` nul.
- [x] T84 — Séance inexistante : 404 `{ message: 'Ressource introuvable.' }`.
  - Préparer : F1 connecté.
  - Agir : `POST /api/seances/999999/roll-call/validate`.
  - Vérifier : 404 et message exact.
- [x] T85 — La validation ne fait que valider : pas de signature, pas de `final_status`, pas de QR, réponse sans champ sensible.
  - Préparer : appel complet.
  - Agir : `POST` en F1.
  - Vérifier : `final_status`, `signed_at`, `method` nuls sur toutes les lignes ; séance non `CLOSED` ; aucun `QR` créé ; JSON sans `signature`, `ipAddress`, `userAgent`, e-mail.

## Tests front

Fichiers prévus : `front/src/pages/formateur/seance/RollCallPage.test.tsx`, `front/src/components/seance/*.test.tsx`, `front/src/api/seanceLive.test.ts`, `front/src/pages/formateur/seance/noDirectFetch.test.ts`. Vitest + Testing Library, `mockFetch` et fixtures de `front/src/test/fixtures.ts` (ajouter une fixture `RollCall` dans le test, sans modifier le fichier partagé si possible).

- [x] T86 — La page affiche « Appel · <titre> », la date, l'horaire, la salle et la classe.
  - Préparer : `GET /api/seances/1/roll-call` renvoie une séance et 3 inscrits sans statut.
  - Agir : `renderApp('/formateur/seances/1/appel')` en formateur.
  - Vérifier : titre, date en français (Europe/Paris), horaire, salle, classe visibles.
- [x] T87 — Les compteurs (Présents, En retard, Absents, Excusés, Sans statut, Inscrits) reflètent les données.
  - Préparer : 4 inscrits : `PRESENT`, `LATE`, `ABSENT`, `null`.
  - Agir : afficher la page.
  - Vérifier : 1, 1, 1, 0, 1 et 4.
- [x] T88 — Chaque inscrit a une ligne avec quatre boutons (Présent, Retard, Absent, Excusé), `aria-pressed="false"` quand sans statut.
  - Préparer : 3 inscrits sans statut.
  - Agir : afficher la page.
  - Vérifier : 3 lignes, 12 boutons, tous `aria-pressed="false"`.
- [x] T89 — Les statuts déjà enregistrés sont pré-sélectionnés (`aria-pressed="true"` sur le bon bouton).
  - Préparer : un inscrit `LATE`, un `EXCUSED`, un `null`.
  - Agir : afficher la page.
  - Vérifier : bons boutons pressés, rien pour le troisième.
- [x] T90 — Choisir un statut met à jour le bouton pressé et les compteurs, sans aucune requête.
  - Préparer : page chargée, compter les appels `fetch`.
  - Agir : cliquer « Absent » sur un inscrit, puis « Présent » sur le même.
  - Vérifier : un seul bouton pressé par ligne (le dernier choisi) ; compteurs à jour ; aucun appel `fetch` en plus du chargement.
- [x] T91 — « Tous présents » donne Présent aux seuls apprenants sans statut.
  - Préparer : un inscrit `ABSENT`, un `LATE`, deux `null`.
  - Agir : cliquer « Tous présents ».
  - Vérifier : les deux `null` deviennent `PRESENT` ; `ABSENT` et `LATE` inchangés ; aucune requête.
- [x] T92 — « Valider l'appel » ouvre la confirmation avec le récapitulatif des compteurs et l'avertissement (plus de modification autrement que par correction).
  - Préparer : quelques statuts choisis.
  - Agir : cliquer « Valider l'appel ».
  - Vérifier : panneau de confirmation visible avec les compteurs et le texte d'avertissement ; boutons « Confirmer » et « Annuler » présents ; aucune requête d'écriture encore envoyée.
- [x] T93 — « Annuler » ferme la confirmation sans requête et conserve la saisie.
  - Préparer : confirmation ouverte.
  - Agir : cliquer « Annuler ».
  - Vérifier : panneau fermé ; aucun `PUT` ni `POST` ; statuts toujours sélectionnés.
- [x] T94 — « Confirmer » envoie d'abord un `PUT` avec les statuts saisis, puis le `POST /validate`, chacun avec l'en-tête `X-XSRF-TOKEN`.
  - Préparer : cookie `XSRF-TOKEN` défini ; réponses 200 pour `PUT` puis `POST`.
  - Agir : choisir des statuts, valider, confirmer.
  - Vérifier : ordre `PUT` puis `POST` ; corps du `PUT` = `{ entries: [{ studentId, status }...] }` avec les statuts choisis et **aucun** champ d'auteur ; `X-XSRF-TOKEN` correct ; `credentials: 'include'` (ou équivalent du client).
- [x] T95 — Si aucun statut n'a été saisi (rien à envoyer), le `PUT` est sauté et seul le `POST` part.
  - Préparer : tous les inscrits déjà enregistrés par le serveur, rien changé côté front (cas limite : liste sans statuts à envoyer).
  - Agir : valider, confirmer.
  - Vérifier : un seul `POST /validate`, aucun `PUT`.
- [x] T96 — Pendant l'envoi, les boutons sont désactivés ; un double clic n'envoie qu'un `POST`.
  - Préparer : `PUT` ou `POST` en attente (promesse non résolue).
  - Agir : cliquer deux fois sur « Confirmer ».
  - Vérifier : boutons de statut, « Confirmer », « Annuler », « Tous présents » désactivés ; un seul `POST` (ou un seul `PUT`).
- [x] T97 — Succès : message « Appel validé à HH:MM », boutons de statut désactivés, plus de bouton « Valider l'appel ».
  - Préparer : réponse du `POST` avec `rollCallValidatedAt` et `isEditable: false`.
  - Agir : confirmer.
  - Vérifier : message avec l'heure en Europe/Paris ; boutons de statut `disabled` ; pas de « Valider l'appel » ni « Tous présents » ; l'état provient de la réponse de l'API.
- [x] T98 — Erreur 422 (statuts manquants) : message de l'API dans une `Alert`, saisie conservée, boutons de nouveau actifs.
  - Préparer : `POST` répond 422 `{ message: "Il manque le statut de 2 apprenant(s)." }`.
  - Agir : confirmer.
  - Vérifier : `Alert` avec ce message ; statuts choisis toujours pressés ; page non verrouillée.
- [x] T99 — Erreurs 409, 403 et réseau : chacune affiche un message dans une `Alert` et conserve la saisie.
  - Préparer : le `PUT` répond 409 (puis 403, puis coupure réseau).
  - Agir : confirmer.
  - Vérifier : message API affiché (message générique en français pour une erreur réseau) ; saisie conservée ; aucun `POST` envoyé si le `PUT` a échoué.
- [x] T100 — `PUT` réussi puis `POST` en échec : l'erreur est affichée, la page reste modifiable, un nouveau clic sur « Confirmer » relance le processus.
  - Préparer : `PUT` 200, `POST` 422 puis 200.
  - Agir : confirmer deux fois.
  - Vérifier : première fois message d'erreur ; seconde fois succès (T97).
- [x] T101 — `isEditable: false` au chargement : lecture seule avec le message adapté.
  - Préparer : trois réponses : appel déjà validé, séance `CLOSED`, séance hors séance en cours.
  - Agir : afficher la page pour chacune.
  - Vérifier : boutons de statut désactivés, pas de « Valider l'appel » ; messages « appel déjà validé », « séance clôturée », « L'appel n'est possible que pendant la séance en cours. » ; la liste et les statuts restent visibles.
- [x] T102 — `403` ou `404` au chargement : message d'erreur et aucune liste.
  - Préparer : `GET roll-call` répond 403 puis 404.
  - Agir : afficher la page.
  - Vérifier : `Alert` avec le message de l'API ; aucun nom d'apprenant ; pas de bouton de validation.
- [x] T103 — État de chargement : un indicateur est affiché avant la réponse, puis la liste.
  - Préparer : `GET` retardé.
  - Agir : afficher la page.
  - Vérifier : indicateur de chargement puis liste ; pas de boutons actifs avant les données.
- [x] T104 — Le lien « ← Mon emploi du temps » pointe vers `/formateur`.
  - Préparer : page chargée.
  - Agir : lire le lien.
  - Vérifier : `href="/formateur"`.
- [x] T105 — Routage et droits : formateur et admin voient la page ; un apprenant voit « Accès refusé. » sans aucun `GET roll-call`.
  - Préparer : `GET /api/me` pour formateur, admin et apprenant.
  - Agir : `renderApp('/formateur/seances/1/appel')`.
  - Vérifier : page affichée pour les deux premiers ; « Accès refusé. » pour l'apprenant et aucun appel à `/api/seances/1/roll-call` ; `App.seanceLive.test.tsx` (qui simule `/scan` et le QR) passe toujours.
- ~~T106~~ supprimé (doublon de lint et revue de code).
- [x] T107 — XSS : un nom d'apprenant contenant du HTML (`<img src=x onerror=...>`) est affiché en texte (la lecture des sources est supprimée : la règle lint `react/no-danger` interdit `dangerouslySetInnerHTML`).
  - Préparer : un inscrit avec ce nom.
  - Agir : afficher la page.
  - Vérifier : le texte brut est visible, aucun élément `img` injecté.
- [x] T108 — La couche `front/src/api/seanceLive.ts` appelle les bonnes URLs avec les bonnes méthodes.
  - Préparer : `mockFetch`.
  - Agir : `getRollCall(5)`, `updateRollCall(5, entries)`, `validateRollCall(5)`.
  - Vérifier : `GET /api/seances/5/roll-call`, `PUT` (corps JSON) et `POST /api/seances/5/roll-call/validate` ; en-tête `X-XSRF-TOKEN` sur `PUT` et `POST`, absent du `GET` ; les erreurs 4xx remontent le `message` de l'API.
- ~~T109~~ supprimé (doublon de T88 à T90 (composant testé via la page)).
- ~~T110~~ supprimé (doublon de T92, T93 (composant testé via la page)).
- ~~T111~~ supprimé (doublon de T86 à T88 (libellés testés via la page)).

## Hors périmètre

- Signature par QR, QR tournant, scan : ESIGN-06 à 08. Le lien « Afficher le QR » après validation n'existe pas dans ce ticket (décision validée) : aucun test dessus.
- Corrections avec motif et `EmargementCorrection` : ESIGN-09 (seule la non-création avant validation est testée, T19 et T52).
- Clôture et calcul de `final_status` : ESIGN-10 (T27 et T85 vérifient seulement qu'il reste nul).
- Géolocalisation de la salle : retirée du périmètre (décision validée).
- Rafraîchissement en direct (Transmit) : non concerné.
- Page emploi du temps et `GET /api/planning/...` (zone B) : non testés ici ; les tests utilisent des factories.
- Règles de `SeancePolicy` en elles-mêmes (U13 à U16) : déjà couvertes par le socle ; ce ticket teste seulement leur usage par les routes (T40 à T50, T58 à T64, T77 à T82).
- Cadence de la limite de débit (Limiter) : aucune limite n'est posée sur ces routes dans le plan.
- Tests de performance avec 200 lignes via HTTP : la limite des 200 est testée au niveau du validateur (T6).
- Tests de navigateur réel (Playwright) et de l'accessibilité automatisée : la démo sur le seed (étape 10 du plan) la remplace pour le MVP.

## Contrôle final

- Chaque critère d'acceptation du plan est couvert par au moins un test (voir le tableau de couverture, 16 critères API et 11 critères front).
- Chaque rôle a au moins un test de droits sur chaque route : ADMIN (T39, T63, T64, T72, T82), FORMATEUR propriétaire (T35, T51, T71), autre FORMATEUR (T40, T58, T77), APPRENANT (T41, T59, T78), non connecté (T42, T60, T79).
- Chaque règle métier a au moins un cas d'erreur : R1 formateur (T40, T58, T77), R2 formateur (T48, T50, T61, T80), R7 formateur (T22, T25, T30, T65, T70, T75), D2 (T16, T28, T74), inscription `ACTIVE` seule (T20, T55, T56, T57), `user_id` de `auth.user` (T7, T68, T73), CSRF (T66, T83), clôture (T23, T31, T62, T63, T81, T82), séance inexistante (T43, T67, T84).
- Doublons et concurrence : T32, T33, T69, T76.
- Non-régression : T34 (U33 modifié) et T105 (`App.seanceLive.test.tsx` inchangé).

Nombre de tests par niveau : unitaires 34 (T1 à T34), fonctionnels 51 (T35 à T85), front 26 (T86 à T111). Total : 111.
