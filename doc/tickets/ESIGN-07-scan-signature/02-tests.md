```text
Ticket : ESIGN-07
Zone : A
Agent : test-designer
Outil : Claude Code
Date : 2026-12-17
```

# Tests — ESIGN-07-scan-signature

Convention de lecture : S1 = séance en cours de F1 (classe C1), appel validé (fixture `markRollCallValidated`), QR créé par `QrService.createOrGet` ; A = apprenant de C1 marqué `PRESENT` ; B = autre apprenant de C1 marqué `PRESENT` ; X = apprenant inscrit seulement dans C2 ; ADMIN = administrateur. Les séances, classes et apprenants viennent des helpers de `api/tests/unit/seance_live/roll_call_fixtures.ts` (`createSeance`, `createStudent`, `markStudents`, `markRollCallValidated`, `freezeNowAt`, `alignedWindowStart`, `captureError`, `truncateAllTables`).

**Code valide** : on n'écrit jamais un code à la main. On le lit avec `QrService.getCurrentCode(seance, now)` (code courant), ou avec `computeCode(secret, windowIndexAt(now) - 1)` (code précédent). On ne reteste pas la rotation : `verifyCode` est couvert par ESIGN-06 (T16 à T20).

**Heure figée** : `freezeNowAt(T0 + …)` (`Settings.now` de Luxon, lu aussi par le serveur de test), remis à l'heure normale dans le `teardown`. Les méthodes du service reçoivent aussi `now` explicitement.

**Session** : le plugin `sessionApiClient` est déjà chargé. On place un ticket avec `.withSession({ signTicket })`, et on lit la session après la requête avec `response.session()`.

**CSRF** : `withCsrfToken()`, sauf T37 (`TestBrowser` du socle, `xsrfToken: null` puis `'faux'`).

**Limiteur** : store mémoire, `limiter.clear()` dans `group.each.setup` de chaque groupe fonctionnel, comme `auth_throttle.spec.ts`.

**Signalement** : `reportScanRefusal` est observé par un espion (spy sur l'export, ou logger de test qui capte les `warn`, au choix du test-developer, sans lire les sources).

**Anti-doublon** (décision validée) : chaque règle métier est testée à un seul niveau. L'ordre des 6 vérifications, chaque refus, le ticket, la double signature (séquentielle et concurrente), les changements entre scan et signature et l'écriture en base sont testés **en unitaire** (service). Les routes ne testent que le nominal, les droits par rôle, le CSRF, le format de réponse (ni signature, ni IP, ni user agent), le limiteur, le comportement de la session (ticket posé, consommé, gardé) et **un cas représentatif par famille d'erreur**. Le socle (401, 403 de `isStudent`, compte désactivé, matcher d'id, rendu des exceptions), ESIGN-05 et ESIGN-06 ne sont pas retestés.

Titres des tests en français, avec la règle citée (ex. `R1 apprenant : …`, `Étape 5.5 : …`).

## Couverture des critères

| Critère d'acceptation (plan) | Tests qui le couvrent |
|---|---|
| Scan nominal (Présent ou Retard, code courant ou précédent) : 200 `{ seance, signTicketExpiresAt }`, `signTicket` en session, expiration à `now + 5 min` | T1, T9, T10 (service), T29 (route) |
| Chaque refus 2 à 6 : statut et message du tableau | T5, T6 (messages et statuts), T11 à T16 (service), T31, T33, T34 (représentants route) |
| Plusieurs refus : c'est le premier dans l'ordre qui sort | T17 |
| Code plus vieux que 60 s ou d'une autre séance refusé (2) | T11 (autre séance, séance inconnue, code faux) ; plus de 60 s : ESIGN-06 T17 (non retesté) |
| Séance passée `ends_at` refusée même si `qr.expires_at` est plus tard (3b) | T13 |
| Refus 3 à 5 signalés au formateur ; 2 et 6 non | T7 (contenu du signalement), T11 à T17 (espion) |
| Formateur, admin 403 ; visiteur 401 ; sans CSRF 403 | T35, T36, T37 |
| 6ᵉ scan dans la minute → 429 + `Retry-After` ; compteur d'un autre apprenant intact | T38 ; limiteur de `sign` : T48 |
| `userId` dans le corps ignoré | T25, T27 (validateurs), T30 (scan), T39 (sign) |
| Signature nominale : `signed_at` serveur, `signature`, `method = 'QR'`, IP, UA tronqué, `entered_by` et `manual_reason` nuls, `status` et `final_status` inchangés, ticket supprimé | T18, T19 (service), T39 (route, session) |
| Sans ticket, ticket d'un autre `userId`, d'une autre séance, expiré : 403 S1, rien écrit | T2 à T4 (fonctions pures), T20 (service), T41 à T43 (route) |
| Deux `sign` simultanés : une seule signature | T23 (séquentiel), T24 (concurrent, vrais commits), T47 (route, séquentiel) |
| Séance clôturée, statut repassé Absent, inscription `LEFT` entre scan et signature : refus, rien écrit | T21, T22 (service), T45 (route, parcours 17 et ticket consommé) |
| Signature absente, vide, mauvais format ou trop longue : 422 `{ errors }`, ticket gardé | T28 (validateur), T44 (route) |
| Réponses sans `signature`, `ipAddress`, `userAgent` | T40 |
| Front : visiteur → `/login?redirect=…` → retour sur la vraie page de scan | T49 |
| Front : `POST /api/scan` une seule fois (StrictMode) ; paramètre manquant ou non numérique sans appel | T51, T52 |
| Front : écran de signature (maquette 1.2) | T53 |
| Front : tracé vide bloqué, effacer, bouton désactivé pendant l'envoi | T54, T55 |
| Front : confirmation (maquette 1.3) | T56 |
| Front : erreurs API (écran générique + message), 422 de signature, erreur réseau + « Réessayer » | T57, T58, T59, T60 |
| Front : canvas au doigt et à la souris (Pointer Events, capture du pointeur) | T54 ; `touch-action: none` : démo (hors périmètre) |

## Tests unitaires

Fichiers prévus : `api/tests/unit/scan/sign_ticket.spec.ts`, `scan_errors_json.spec.ts`, `scan_refusal_reporter.spec.ts`, `scan_service.spec.ts`, `scan_validator.spec.ts`. Le service est testé avec `testUtils.db().withGlobalTransaction()`, sauf T24 (concurrence : vrais commits, `truncateAllTables()` dans `group.each.setup`, comme ESIGN-06 T8).

### Ticket de signature `sign_ticket.ts` (fonctions pures)

- [x] T1 — D3 : `createSignTicket` contient l'apprenant, la séance et une expiration à `now + 5 min`.
  - Préparer : `now` = `2026-12-17T09:00:00.000Z`.
  - Agir : `createSignTicket(7, 12, now)`.
  - Vérifier : exactement `{ userId: 7, seanceId: 12, expiresAt: '2026-12-17T09:05:00.000Z' }` ; `SIGN_TICKET_TTL_MINUTES === 5`.
- [x] T2 — D3 : un ticket est valide pour le bon apprenant et la bonne séance jusqu'à son expiration incluse.
  - Préparer : ticket de T1.
  - Agir : `isSignTicketValidFor(ticket, 7, 12, instant)` à `now`, `now + 4 min 59 s`, pile `expiresAt`.
  - Vérifier : `true` les trois fois.
- [x] T3 — R1 apprenant : un ticket est refusé pour un autre apprenant, une autre séance ou après son expiration.
  - Préparer : ticket de T1.
  - Agir : `isSignTicketValidFor` avec `(8, 12, now)`, `(7, 13, now)`, `(7, 12, expiresAt + 1 ms)`.
  - Vérifier : `false` à chaque fois.
- [x] T4 — Une valeur de session inconnue ou mal formée est refusée sans exception.
  - Préparer : `undefined`, `null`, `'abc'`, `{}`, `{ userId: '7', seanceId: 12, expiresAt }` (id en texte), `{ userId: 7, seanceId: 12, expiresAt: 'pas une date' }`, `{ userId: 7, seanceId: 12 }`.
  - Agir : `isSignTicketValidFor(valeur, 7, 12, now)`.
  - Vérifier : `false` pour chaque valeur, aucune exception.

### Erreurs `scan_errors.ts` et signalement

- [x] T5 — Les exceptions du scan ont le statut et le message exacts du contrat, et sont rendues en `{ message }`.
  - Préparer : `test.each` sur les 7 exceptions : QR invalide (422), séance clôturée (409), signature non ouverte (409), non inscrit (403), non marqué présent (403), ticket invalide (403), séance clôturée pendant la signature (409).
  - Agir : rendre l'exception comme `roll_call_errors_json.spec.ts`.
  - Vérifier : statut et message mot pour mot du tableau du plan (apostrophes comprises) ; corps strictement `{ message }`.
- [x] T6 — Étape 5.6 : le message « déjà signé » donne l'heure de Paris au format `HH:MM`, en hiver comme en été.
  - Préparer : `signedAt` = `2026-12-17T09:05:40Z`, puis `2026-07-01T09:05:00Z`.
  - Agir : créer l'exception « déjà signé » avec cette heure, la rendre.
  - Vérifier : 409 ; « Vous avez déjà signé cette séance à 10:05. », puis « … à 11:05. ».
- [x] T7 — `reportScanRefusal` écrit un avertissement qui ne contient que des identifiants et le motif (aucune donnée personnelle).
  - Préparer : apprenant avec prénom, nom et e-mail connus ; logger de test qui capte les `warn`.
  - Agir : `reportScanRefusal(seanceId, student, motif)` (motif stable, voir « Points à trancher » n° 4).
  - Vérifier : un seul `warn` ; il contient l'id de la séance, l'id de l'apprenant et le motif ; il ne contient ni l'e-mail, ni le nom, ni le prénom.

### Service : `ScanService.scan` (les 6 vérifications)

Pour chaque refus, on vérifie l'exception, **l'espion de `reportScanRefusal`** (appelé ou non, avec quels arguments), et qu'**aucune ligne n'est modifiée** (`status`, `final_status`, `signed_at` identiques avant et après). Le refus 1 (session) relève de `middleware.auth()` et n'est testé qu'en route (T36).

- [x] T8 — Le scan n'écrit rien en base, même réussi.
  - Préparer : S1, A `PRESENT` ; copie des lignes `emargements` et `qr_codes`.
  - Agir : `scan(A, S1.id, codeCourant, now)`.
  - Vérifier : tables identiques (aucun `signed_at`, `signature` ou `method` rempli).
- [x] T9 — Étape 5, nominal : un apprenant `PRESENT` avec le code courant reçoit son ticket et la séance.
  - Préparer : S1, A `PRESENT` ; `now = T0 + 5 s`.
  - Agir : `scan(A, S1.id, codeCourant, now)`.
  - Vérifier : `ticket = { userId: A.id, seanceId: S1.id, expiresAt: now + 5 min }` ; la séance renvoyée est S1 avec sa classe et son formateur chargés ; espion non appelé.
- [x] T10 — Étapes 5.2 et 5.5 : un apprenant `LATE` avec le code **précédent** est accepté.
  - Préparer : S1, A `LATE` ; `now = T0 + 5 s` ; code de la fenêtre `k - 1`.
  - Agir : `scan(A, S1.id, codePrecedent, now)`.
  - Vérifier : ticket renvoyé ; espion non appelé.
- [x] T11 — Étape 5.2 : code faux, code d'une autre séance, séance sans QR ou inconnue → QR invalide (422), **non signalé**.
  - Préparer : S1 et S2 (autre classe, QR créé) ; S3 appel validé sans QR ; A `PRESENT` sur S1 et S3.
  - Agir : `scan(A, S1.id, 'x'.repeat(16))`, `scan(A, S1.id, codeCourantDeS2)`, `scan(A, S3.id, 'x'.repeat(16))`, `scan(A, 999999, codeCourant)`.
  - Vérifier : exception QR invalide à chaque fois, même message (on ne distingue ni « expiré » de « faux », ni une séance inconnue) ; espion jamais appelé.
- [x] T12 — Étape 5.3 : séance `CLOSED` → « Cette séance est clôturée… » (409), signalé.
  - Préparer : S1 avec QR, puis passée `CLOSED` (`closed_at` rempli), `now` avant `expires_at` (le code reste valide pour `verifyCode`, ESIGN-06 T20).
  - Agir : `scan(A, S1.id, codeCourant, now)`.
  - Vérifier : exception séance clôturée ; espion appelé une fois avec S1, A et le motif.
- [x] T13 — Étape 5.3 : appel non validé, ou `now > ends_at` alors que `qr.expires_at` est plus tard → « La signature n'est pas ouverte… » (409), signalé ; pile à `ends_at`, accepté.
  - Préparer : (a) séance `OPEN` sans `roll_call_validated_at`, ligne `qr_codes` insérée directement (le service du QR la refuserait) ; (b) S1 dont `qr_codes.expires_at` est repoussé à `ends_at + 1 h` en base.
  - Agir : (a) `scan` avec le code courant ; (b) `scan` à `ends_at + 1 s`, puis à `ends_at` pile.
  - Vérifier : (a), et (b) à `ends_at + 1 s` : exception signature non ouverte, espion appelé avec le motif ; (b) à `ends_at` : ticket renvoyé.
- [x] T14 — Étape 5.4 / R4 apprenant : sans inscription `ACTIVE` dans la classe de la séance → « Vous n'êtes pas inscrit… » (403), signalé.
  - Préparer : `test.each` : X (inscrit seulement en C2), apprenant de C1 en `LEFT`, apprenant de C1 en `DONE`, apprenant sans aucune inscription. Chacun a une ligne `PRESENT` sur S1 (insérée directement), pour isoler la vérification 4.
  - Agir : `scan(apprenant, S1.id, codeCourant)`.
  - Vérifier : exception non inscrit ; espion appelé avec l'apprenant ; aucune écriture.
- [x] T15 — Étape 5.5 / R7 formateur : apprenant `ABSENT`, `EXCUSED` ou sans ligne d'émargement → « Votre formateur ne vous a pas marqué présent… » (403), signalé.
  - Préparer : `test.each` : A `ABSENT`, A `EXCUSED`, A inscrit `ACTIVE` sans ligne sur S1.
  - Agir : `scan(A, S1.id, codeCourant)`.
  - Vérifier : exception non marqué présent ; espion appelé une fois avec S1, A et le motif ; aucune ligne créée ni modifiée.
- [x] T16 — Étape 5.6 / R5 apprenant : déjà signé → 409 avec l'heure de la première signature, **non signalé**, rien de changé.
  - Préparer : A `PRESENT`, ligne déjà signée (`signed_at` = 09:05 UTC, `method = 'QR'`, `signature` connue).
  - Agir : `scan(A, S1.id, codeCourant)`.
  - Vérifier : exception « Vous avez déjà signé cette séance à 10:05. » ; espion non appelé ; `signed_at` et `signature` inchangés.
- [x] T17 — Étape 5 (ordre) : quand deux vérifications échouent, c'est la **première** qui est renvoyée (et signalée ou non selon elle).
  - Préparer : `test.each`, un cas par couple de vérifications voisines :
    - (2 + 5) code faux **et** A `ABSENT` → QR invalide, espion non appelé ;
    - (3a + 3b) séance `CLOSED` **et** appel jamais validé → séance clôturée ;
    - (3b + 4) appel non validé **et** X non inscrit → signature non ouverte ;
    - (4 + 5) apprenant `LEFT` **et** marqué `ABSENT` → non inscrit ;
    - (5 + 6) ligne signée puis repassée `ABSENT` (correction après signature, permise par les CHECK du schéma) → non marqué présent, pas « déjà signé ».
  - Agir : `scan` pour chaque cas.
  - Vérifier : l'exception attendue ; l'espion appelé uniquement avec le motif de cette première vérification (jamais pour le cas 2 + 5).

### Service : `ScanService.sign`

`client` = `{ ip: '203.0.113.7', userAgent: 'Mozilla/5.0 Test' }` sauf mention contraire. `signature` = data URL PNG valide courte (constante de test).

- [x] T18 — R5 apprenant, nominal : la ligne de l'apprenant est mise à jour avec l'heure du serveur, et rien d'autre ne change.
  - Préparer : A et B `PRESENT` sur S1 ; ticket valide de A ; `freezeNowAt(T0 + 7 s)` ; `final_status` nul.
  - Agir : `sign(A, S1.id, ticket, signature, client, now)`.
  - Vérifier : ligne de A : `signed_at = T0 + 7 s`, `signature` = valeur envoyée, `method = 'QR'`, `ip_address = '203.0.113.7'`, `user_agent = 'Mozilla/5.0 Test'`, `entered_by` et `manual_reason` nuls, `status = 'PRESENT'`, `final_status` nul ; aucune ligne insérée (même `id` que la ligne de l'appel) ; ligne de B inchangée ; le résultat contient l'émargement avec `student` chargé, et la séance.
- [x] T19 — Le user agent est tronqué à 255 caractères ; absent, il reste nul.
  - Préparer : user agent de 400 caractères ; puis `userAgent: undefined`.
  - Agir : `sign` pour A, puis pour B.
  - Vérifier : `user_agent` de A = les 255 premiers caractères ; celui de B est nul ; les deux signatures réussissent.
- [x] T20 — D3 / R1 apprenant : sans ticket, ticket d'un autre apprenant, d'une autre séance ou expiré → ticket invalide (403), rien écrit, non signalé.
  - Préparer : `test.each` : `undefined` ; ticket de B (téléphone partagé) ; ticket de A pour S2 ; ticket de A pour S1 utilisé à `expiresAt + 1 s`.
  - Agir : `sign(A, S1.id, ticket, signature, client, now)`.
  - Vérifier : exception ticket invalide ; lignes de A et de B inchangées ; espion non appelé.
- [x] T21 — Parcours 17 : séance clôturée entre le scan et la signature → « La séance a été clôturée. Votre signature n'a pas été enregistrée. » (409), rien écrit.
  - Préparer : ticket valide de A, puis S1 passée `CLOSED`.
  - Agir : `sign`.
  - Vérifier : cette exception (et non le message du scan) ; `signed_at` nul ; espion non appelé (le contrat ne signale pas les refus à la signature, ligne S2).
- [x] T22 — R4 et R7 : statut repassé `ABSENT` ou inscription passée `LEFT` entre le scan et la signature → refus 5 ou 4, rien écrit.
  - Préparer : `test.each` : ticket valide de A, puis ligne de A passée `ABSENT` ; ticket valide de A, puis inscription de A passée `LEFT`.
  - Agir : `sign`.
  - Vérifier : exception non marqué présent, puis non inscrit ; `signed_at` nul ; espion non appelé.
- [x] T23 — R5 apprenant : une seconde signature, même avec un ticket valide, est refusée et ne change pas la première.
  - Préparer : `sign` réussi de A à `T0` ; nouveau ticket valide de A ; `freezeNowAt(T0 + 1 min)`.
  - Agir : `sign(A, S1.id, nouveauTicket, autreSignature, …)`.
  - Vérifier : exception « déjà signé à HH:MM » (heure de la première) ; `signed_at`, `signature`, `ip_address` inchangés.
- [x] T24 — R5 apprenant, concurrence : deux signatures simultanées (double clic) n'en enregistrent qu'une.
  - Préparer : tables vidées, vrais commits ; S1, A `PRESENT`, ticket valide.
  - Agir : `Promise.allSettled([sign(A, …, signatureA), sign(A, …, signatureB)])`, répété 5 fois sur des séances neuves.
  - Vérifier : à chaque fois, une promesse résolue et l'autre rejetée avec l'exception « déjà signé » (jamais une erreur SQL) ; la ligne contient la signature de la promesse résolue ; une seule ligne par apprenant.

### Validateurs `scan_validator.ts`

- [x] T25 — `scanValidator` accepte `{ seanceId, code }` et retire tout autre champ (dont `userId`).
  - Préparer : `{ seanceId: 5, code: 'abcDEF_-12345678' }` ; puis le même corps avec `userId: 99`.
  - Agir : `validate`.
  - Vérifier : sortie `{ seanceId: 5, code: 'abcDEF_-12345678' }` dans les deux cas.
- [x] T26 — `scanValidator` refuse un identifiant ou un code invalide, avec des messages en français.
  - Préparer : `seanceId` absent, `0`, `-1`, `1.5`, `'abc'` ; `code` absent, vide, plus long que le maximum choisi.
  - Agir : `validate`.
  - Vérifier : erreur de validation sur le bon champ, message en français.
- [x] T27 — `signValidator` ne garde que `signature` (un `userId` envoyé est ignoré).
  - Préparer : `{ signature, userId: 99, seanceId: 3 }`.
  - Agir : `validate`.
  - Vérifier : sortie `{ signature }`.
- [x] T28 — D5 : `signValidator` accepte une data URL PNG base64 de `SIGNATURE_MAX_LENGTH` caractères pile, et refuse le reste.
  - Préparer : `SIGNATURE_MAX_LENGTH === 100 * 1024` ; valeur PNG valide de longueur exacte (`'data:image/png;base64,' + 'A'.repeat(…)`) ; refus : absente, `''`, `'   '`, `'data:image/jpeg;base64,AAAA'`, `'data:image/png;base64,'` (rien après), suite non base64 (`'data:image/png;base64,<script>'`), longueur `SIGNATURE_MAX_LENGTH + 1`.
  - Agir : `validate`.
  - Vérifier : la valeur exacte passe ; chaque refus porte sur le champ `signature`, avec un message en français.

## Tests fonctionnels

Fichiers prévus : `api/tests/functional/scan/scan_store.spec.ts`, `api/tests/functional/scan/sign_store.spec.ts`, et un fichier d'aide `scan_requests.ts` (URLs, messages attendus, `postScan(client, body, user?)`, `postSign(client, seanceId, body, user?, ticket?)`, data URL de test), à la manière de `qr_requests.ts`. Connexion via `loginAs`.

### POST `/api/scan`

- [x] T29 — Nominal : A reçoit 200 `{ seance, signTicketExpiresAt }`, et la session contient son ticket.
  - Préparer : S1, A `PRESENT`, `freezeNowAt(T0 + 5 s)`, code courant.
  - Agir : `POST /api/scan` en A, corps `{ seanceId: S1.id, code }`.
  - Vérifier : 200 ; clés exactement `seance` et `signTicketExpiresAt` ; `seance.id = S1.id` ; `signTicketExpiresAt` = `now + 5 min` en ISO ; `response.session().signTicket` = `{ userId: A.id, seanceId: S1.id, expiresAt: signTicketExpiresAt }`.
- [x] T30 — R1 apprenant : un `userId` dans le corps est ignoré, c'est l'apprenant de la session qui est vérifié.
  - Préparer : A `PRESENT`, B `ABSENT` sur S1.
  - Agir : `POST` en A avec `userId: B.id` ; puis `POST` en B avec `userId: A.id`.
  - Vérifier : 200 et ticket au nom de A ; puis 403 « Votre formateur ne vous a pas marqué présent… » pour B, sans ticket en session.
- [x] T31 — Famille 403 (représentant), droits : X, inscrit dans une autre classe, reçoit 403 « non inscrit » et aucun ticket.
  - Préparer : X inscrit en C2 ; code courant de S1.
  - Agir : `POST` en X.
  - Vérifier : 403, corps strictement `{ message: "Vous n'êtes pas inscrit dans la classe de cette séance. Contactez votre formateur." }` ; pas de `signTicket` en session.
- [x] T32 — Un nouveau scan réussi remplace le ticket précédent.
  - Préparer : A `PRESENT` ; premier scan à `T0 + 5 s`, ticket récupéré.
  - Agir : second `POST` à `T0 + 2 min` avec le code courant de ce moment, en renvoyant l'ancien ticket (`withSession`).
  - Vérifier : 200 ; `signTicket.expiresAt` = `T0 + 7 min` (et non `T0 + 5 min 5 s`).
- [x] T33 — Famille 422 (représentants) : code faux → 422 `{ message }` ; corps invalide → 422 `{ errors }` ; aucun ticket dans les deux cas.
  - Préparer : A `PRESENT`.
  - Agir : `POST` avec `code: 'x'.repeat(16)` ; puis `POST` avec `{ seanceId: 'abc' }` (code absent).
  - Vérifier : 422, corps strictement `{ message: "Ce QR n'est plus valide. Rescannez le QR affiché au tableau." }` ; puis 422 avec `errors` sur `seanceId` et `code` ; pas de `signTicket`.
- [x] T34 — Famille 409 (représentant) : rescan après signature → 409 « Vous avez déjà signé cette séance à HH:MM. ».
  - Préparer : ligne de A déjà signée à 09:05 UTC.
  - Agir : `POST` avec le code courant.
  - Vérifier : 409 ; message « … à 10:05. » ; pas de `signTicket`.

### Droits, CSRF et limiteur (les deux routes)

- [x] T35 — FORMATEUR (F1, propriétaire de S1) et ADMIN reçoivent 403 « Accès refusé. » sur les deux routes, et rien n'est écrit.
  - Préparer : `test.each` sur (F1, ADMIN) × (`/api/scan` avec un code courant valide, `/api/seances/:id/sign` avec un ticket à leur nom en session et une signature valide).
  - Agir : `POST`.
  - Vérifier : 403 ; corps `{ message: 'Accès refusé.' }` ; pas de `signTicket` ; aucune ligne signée.
- [x] T36 — Non connecté : 401 « Vous devez être connecté. » sur les deux routes.
  - Préparer : aucune session, jeton CSRF valide.
  - Agir : `POST /api/scan`, puis `POST /api/seances/:id/sign`.
  - Vérifier : 401 et ce message ; rien écrit.
- [x] T37 — CSRF : sans jeton ou avec un faux jeton → 403 « Jeton de sécurité invalide. Rechargez la page. » sur les deux routes.
  - Préparer : A connecté via `TestBrowser`, ticket valide en session pour `/sign`.
  - Agir : chaque route avec `xsrfToken: null`, puis `'faux'`.
  - Vérifier : 403 et ce message ; pas de nouveau ticket ; ligne de A non signée.
- [x] T38 — R9 apprenant : le 6ᵉ scan dans la minute → 429 avec `Retry-After` ; le compteur d'un autre apprenant n'est pas touché.
  - Préparer : A et B `PRESENT` ; `limiter.clear()`.
  - Agir : 5 `POST /api/scan` en A avec un code faux (les refus comptent aussi), puis un 6ᵉ avec le **bon** code ; puis un `POST` en B avec le bon code.
  - Vérifier : 5 × 422, puis 429 avec `{ message }` en français et un `Retry-After` entier entre 1 et 60 ; pas de ticket pour A ; B reçoit 200.

### POST `/api/seances/:id/sign`

- [x] T39 — Nominal de bout en bout : scan puis signature ; `userId` du corps ignoré ; IP, user agent et ticket consommé.
  - Préparer : A et B `PRESENT` ; scan en A (comme T29), ticket récupéré ; `freezeNowAt(T0 + 20 s)`.
  - Agir : `POST /api/seances/S1/sign` en A, avec le ticket, l'en-tête `User-Agent: Mozilla/5.0 Test` et le corps `{ signature, userId: B.id }`.
  - Vérifier : 200 ; clés exactement `seance` et `emargement` ; `emargement.signedAt` = `T0 + 20 s` ; en base, ligne de A : `method = 'QR'`, `ip_address` = IP vue par le serveur (`request.ip()` du test), `user_agent = 'Mozilla/5.0 Test'` ; ligne de B non signée ; `response.session().signTicket` absent.
- [x] T40 — Données personnelles : la réponse ne contient ni la signature, ni l'IP, ni le user agent.
  - Préparer : comme T39, avec une signature reconnaissable.
  - Agir : `POST /sign`.
  - Vérifier : le texte brut de la réponse ne contient ni la valeur de la signature, ni l'IP, ni le user agent, ni les clés `signature`, `ipAddress`, `userAgent`.
- [x] T41 — D3 : sans ticket en session → 403 « Votre autorisation de signer a expiré. Rescannez le QR. », rien écrit.
  - Préparer : A `PRESENT`, aucun scan.
  - Agir : `POST /sign` avec une signature valide.
  - Vérifier : 403, corps strictement ce message ; ligne non signée.
- [x] T42 — R1 apprenant (téléphone partagé) : un ticket au nom de A, présenté par B connecté, est refusé et consommé.
  - Préparer : A et B `PRESENT` ; ticket valide de A placé en session ; B connecté.
  - Agir : `POST /sign` en B.
  - Vérifier : 403 S1 ; lignes de A et de B non signées ; `signTicket` absent de la session après la requête.
- [x] T43 — Ticket d'une autre séance, ou expiré à 5 min avec l'heure figée → 403 S1.
  - Préparer : (a) ticket valide de A pour S2, envoyé sur `/seances/S1/sign` ; (b) scan de A à `T0`, puis `freezeNowAt(T0 + 5 min + 1 s)`.
  - Agir : `POST /sign` sur S1.
  - Vérifier : 403 S1 dans les deux cas ; ligne de A non signée.
- [x] T44 — D5 : signature trop longue ou au mauvais format → 422 `{ errors }` sur `signature`, **ticket gardé** ; une signature correcte passe ensuite sans rescanner.
  - Préparer : ticket valide de A ; `test.each` : longueur `SIGNATURE_MAX_LENGTH + 1`, `'data:image/jpeg;base64,AAAA'`.
  - Agir : `POST /sign` avec la mauvaise valeur ; puis `POST /sign` avec une valeur valide et le ticket lu dans `response.session()`.
  - Vérifier : 422, `errors[0].field = 'signature'` ; `signTicket` encore en session, identique ; ligne non signée ; la seconde requête renvoie 200.
- [x] T45 — Parcours 17 (représentant des refus à la signature) : séance clôturée après le scan → 409 avec le message dédié, ticket consommé.
  - Préparer : scan réussi de A ; S1 passée `CLOSED`.
  - Agir : `POST /sign`.
  - Vérifier : 409 « La séance a été clôturée. Votre signature n'a pas été enregistrée. » ; ligne non signée ; `signTicket` absent de la session.
- [x] T46 — R4 apprenant : X (autre classe), même avec un ticket à son nom pour S1 en session, est refusé à la signature.
  - Préparer : ticket `{ userId: X.id, seanceId: S1.id }` valide placé en session ; X connecté.
  - Agir : `POST /sign`.
  - Vérifier : 403 « non inscrit » ; aucune ligne créée ni signée.
- [x] T47 — Seconde signature par la route : 409 « déjà signé », première signature intacte.
  - Préparer : signature réussie de A ; nouveau ticket valide de A placé en session.
  - Agir : `POST /sign` avec une autre signature.
  - Vérifier : 409 « Vous avez déjà signé cette séance à HH:MM. » ; `signature` en base = la première.
- [x] T48 — Limiteur de la signature : la 11ᵉ requête dans la minute → 429, par apprenant.
  - Préparer : A connecté, `limiter.clear()`.
  - Agir : 10 `POST /sign` sans ticket, puis une 11ᵉ ; puis une requête de B.
  - Vérifier : 10 × 403, puis 429 avec `Retry-After` ; B reçoit 403 (pas 429).

## Tests front

Vitest + Testing Library, `mockFetch`, `setXsrfCookie`, `renderApp`, `submitLoginForm` et fixtures de `front/src/test/`. Fixture `ScanResult` locale : séance 1 « Développement web », `status: 'OPEN'`, 10:00-11:30 heure de Paris, salle « B204 », formateur « Paul Martin », classe « Dev 2026 », `signTicketExpiresAt`. Fixture `SignResult` : même séance, émargement `signedAt: '2026-12-17T09:05:00.000Z'`.

Canvas : jsdom n'a pas de canvas. `HTMLCanvasElement.prototype.getContext` est simulé (contexte factice avec `beginPath`, `moveTo`, `lineTo`, `stroke`, `clearRect`, `scale`…) et `toDataURL` renvoie `'data:image/png;base64,TEST'`. `setPointerCapture` est simulé (`vi.fn`). Un tracé = `pointerDown`, `pointerMove`, `pointerUp` sur le canvas.

Fichiers prévus : `front/src/api/scan.test.ts`, `front/src/pages/apprenant/scan/ScanPage.test.tsx`. `SignaturePad`, `SignatureStep`, `SignatureConfirmation` et `ScanError` sont testés via la page.

### Intégration de route et couche API

- [x] T49 — Retour au scan après connexion, avec la **vraie** page : un visiteur sur `/scan?seance=1&code=abc` passe par la connexion, puis le scan part avec ces paramètres.
  - Préparer : `GET /api/me` 401, puis apprenant après `POST /api/auth/login` ; `POST /api/scan` → `ScanResult` ; pas de simulation du fichier de routes.
  - Agir : `renderApp('/scan?seance=1&code=abc')`, `submitLoginForm`.
  - Vérifier : passage par `/login?redirect=%2Fscan%3Fseance%3D1%26code%3Dabc` ; retour sur `/scan?seance=1&code=abc` ; un `POST /api/scan` avec le corps `{ seanceId: 1, code: 'abc' }` ; « Signez votre présence » affiché.
- [x] T50 — `createSignTicket` et `createSignature` envoient les bonnes requêtes avec le jeton CSRF ; une erreur remonte le message de l'API.
  - Préparer : `setXsrfCookie`, `mockFetch`.
  - Agir : `createSignTicket(5, 'abc')`, `createSignature(5, 'data:image/png;base64,TEST')`, puis `createSignature` avec une réponse 403.
  - Vérifier : `POST /api/scan` corps `{ seanceId: 5, code: 'abc' }` ; `POST /api/seances/5/sign` corps `{ signature }` ; aucun `userId` dans les corps ; en-tête `X-XSRF-TOKEN` ; `ApiError` avec le message de l'API.

### Page `ScanPage`

- [x] T51 — Le scan est lancé **une seule fois**, même avec le double montage de StrictMode.
  - Préparer : apprenant connecté ; `POST /api/scan` en attente (`pendingReply`), puis résolu.
  - Agir : afficher `/scan?seance=1&code=abc` dans `<StrictMode>`.
  - Vérifier : indicateur de chargement ; exactement un `POST /api/scan`, avant et après la réponse.
- [x] T52 — Paramètre manquant ou non numérique : « Ce QR n'est pas valide. Rescannez le QR affiché au tableau. » sans appel à l'API.
  - Préparer : `test.each` : `/scan?code=abc`, `/scan?seance=1`, `/scan?seance=abc&code=x`, `/scan?seance=-1&code=x`.
  - Agir : afficher la page.
  - Vérifier : le message ; aucun `POST /api/scan` ; lien « Retour à l'accueil ».
- [x] T53 — Après un scan réussi, l'écran de signature de la maquette 1.2 s'affiche.
  - Préparer : `POST /api/scan` → `ScanResult` ; apprenant « Alice ».
  - Agir : afficher la page.
  - Vérifier : « Bonjour Alice », « Signez votre présence » ; carte : « Développement web », badge « En cours », date et « 10:00 – 11:30 » (heure de Paris), « B204 », « Paul Martin · Dev 2026 » ; zone « Signez avec le doigt » ; bouton « Effacer » ; « Heure enregistrée par le serveur. Vous ne pouvez signer qu'une fois pour cette séance. » ; bouton « Valider ma présence ». Aucun bloc de géolocalisation.
- [x] T54 — Tracé vide bloqué : tant que rien n'est tracé, « Valider ma présence » est désactivé avec « Veuillez signer dans la zone prévue. » ; un tracé au pointeur (doigt ou souris) l'active ; « Effacer » le désactive de nouveau.
  - Préparer : écran de signature affiché.
  - Agir : cliquer « Valider » sans tracé ; tracer avec `pointerType: 'touch'`, puis `'mouse'` ; cliquer « Effacer ».
  - Vérifier : bouton désactivé et message au départ, aucun `POST /sign` ; `setPointerCapture` appelé au `pointerDown` ; bouton activé après chaque tracé ; `clearRect` appelé et bouton de nouveau désactivé après « Effacer ».
- [x] T55 — Envoi : la signature du canvas part une seule fois, le bouton est désactivé pendant l'envoi.
  - Préparer : tracé fait ; `POST /api/seances/1/sign` en attente (`pendingReply`).
  - Agir : cliquer deux fois « Valider ma présence ».
  - Vérifier : un seul `POST /api/seances/1/sign`, corps `{ signature: 'data:image/png;base64,TEST' }` ; bouton désactivé pendant l'attente.
- [x] T56 — Confirmation (maquette 1.3) : « Présence enregistrée », « Développement web · signée à 10:05 » (heure de l'API, en heure de Paris), lien « Retour à l'accueil » vers `/apprenant`.
  - Préparer : `POST /sign` → `SignResult` (`signedAt` 09:05 UTC).
  - Agir : tracer, valider.
  - Vérifier : textes et `href="/apprenant"` ; la zone de signature n'est plus affichée.
- [x] T57 — Erreur de l'API au scan : écran « Signature impossible » avec le message de l'API, sans carte ni zone de signature.
  - Préparer : `test.each` : 403 « Votre formateur ne vous a pas marqué présent… », 409 « Vous avez déjà signé cette séance à 10:05. », 422 « Ce QR n'est plus valide… ».
  - Agir : afficher la page.
  - Vérifier : titre « Signature impossible » ; message exact ; lien « Retour à l'accueil » ; ni carte séance, ni canvas, ni bouton « Valider ».
- [x] T58 — Erreur métier à la signature (parcours 17) : écran d'erreur avec le message de l'API **et** la carte de la séance.
  - Préparer : scan réussi ; `POST /sign` → 409 « La séance a été clôturée. Votre signature n'a pas été enregistrée. ».
  - Agir : tracer, valider.
  - Vérifier : « Signature impossible », le message, la carte « Développement web » ; pas de canvas.
- [x] T59 — Erreur 422 à la signature (tracé trop lourd) : l'apprenant reste sur l'écran de signature avec le message de l'API et peut renvoyer sans rescanner.
  - Préparer : `POST /sign` → 422 `{ errors: [{ field: 'signature', message: 'Signature trop volumineuse, effacez et recommencez.' }] }`, puis 200.
  - Agir : tracer, valider ; effacer, retracer, valider.
  - Vérifier : message affiché, canvas et bouton toujours présents ; un seul `POST /api/scan` en tout ; confirmation après le second envoi.
- [x] T60 — Erreur réseau au scan : message du client et bouton « Réessayer » qui relance le scan.
  - Préparer : `POST /api/scan` → `networkError()`, puis `ScanResult`.
  - Agir : afficher la page ; cliquer « Réessayer ».
  - Vérifier : `NETWORK_ERROR_MESSAGE` et « Réessayer » ; après le clic, un deuxième `POST /api/scan` et l'écran de signature.

## Hors périmètre

- Rotation du QR, fenêtres, code plus vieux que 60 s, longueur du code, `expires_at` : `QrService.verifyCode` est couvert par ESIGN-06 (T16 à T20). Ici, seul son branchement est testé (T10, T11).
- Socle : 401 de `middleware.auth()`, compte désactivé avec une session ouverte (R7), ability `isStudent`, rendu des exceptions, matcher d'id numérique, méthode HTTP (`GET` non routé), `redirect` sûr de la page de connexion. On ne teste que leur usage par les nouvelles routes (T35 à T37) et le retour au scan avec la vraie page (T49).
- Concurrence via HTTP : testée une fois dans le service, avec de vrais commits (T24). La consommation du ticket par la route est vérifiée par la session (T39, T42, T45).
- Chaque refus 3 à 6 via HTTP : un représentant par famille (T31 pour 403, T33 pour 422, T34 pour 409, T45 pour la signature) ; les autres sont en unitaire.
- Diffusion Transmit des refus et des signatures au formateur : ESIGN-08. Ici, seul l'appel à `reportScanRefusal` est vérifié.
- Géolocalisation (maquette 1.2) : hors périmètre (question 7 du plan).
- PNG blanc envoyé directement à l'API : non détecté par le serveur (question 4 du plan, risque assumé).
- `touch-action: none`, rendu au doigt sur un vrai téléphone, `devicePixelRatio` limité à 2 et taille réelle du PNG : vérifiés à la démo (étape 12 du plan), jsdom n'ayant ni CSS calculé ni canvas.
- Lecture des sources (pas de `fetch` hors `api/`, pas de `dangerouslySetInnerHTML`, pas d'URL en dur) : lint et revue.
- Service worker et signature hors ligne : hors périmètre (parcours 12-13).

## Points à trancher par le feature-developer (signalés à l'orchestrateur)

1. **Signalement à la signature** : le plan (étape 3) fait appeler `reportScanRefusal` par `assertCanSign`, commun au scan et à la signature, mais le tableau du contrat (ligne S2) dit « non signalé » à la signature. Les tests suivent le contrat : signalé au scan (T12 à T15), **non** signalé à la signature (T21, T22). Le signalement doit donc se faire dans `scan` (ou `assertCanSign` reçoit une option).
2. **Tracé vide** : le plan décrit un clic sur « Valider » qui affiche le message ; la consigne de l'orchestrateur, un bouton désactivé. T54 retient les deux : bouton désactivé tant que rien n'est tracé, et message « Veuillez signer dans la zone prévue. » visible.
3. **Borne du ticket** : T2 retient un ticket valide jusqu'à `expiresAt` inclus (`now <= expiresAt`), comme `ends_at` pour la séance (T13).
4. **Motif du signalement** : T7 et T12 à T15 attendent un motif stable par refus (par exemple `SEANCE_CLOSED`, `SIGNATURE_NOT_OPEN`, `NOT_ENROLLED`, `NOT_MARKED_PRESENT`) ; noms au choix du développeur.

## Contrôle final

- Chaque critère d'acceptation du plan est couvert par au moins un test (tableau de couverture : 8 critères pour le scan, 6 pour la signature, 7 pour le front). Seul « code plus vieux que 60 s » renvoie à ESIGN-06 T17, conformément à la consigne de ne pas retester `verifyCode`.
- Chaque rôle a au moins un test de droits sur chaque nouvelle route : APPRENANT inscrit (T29, T39), APPRENANT d'une autre classe (T31, T46), FORMATEUR (T35), ADMIN (T35), non connecté (T36) ; CSRF (T37). Front : APPRENANT (T49 à T60) ; refus des autres rôles sur `/scan` déjà couvert par le socle (F13 de `RequireRole.test.tsx`).
- Chaque règle métier a au moins un cas d'erreur : ordre des vérifications (T17) ; QR (T11, T33) ; séance ouverte et appel validé (T12, T13, T21, T45) ; inscription active (T14, T22, T31, T46) ; Présent ou Retard (T15, T22, T30) ; déjà signé (T16, T23, T24, T34, T47) ; `user_id` de `auth.user` (T20, T25, T27, T30, T39, T42) ; ticket D3 (T3, T4, T20, T41 à T43) ; signature D5 (T28, T44) ; heure serveur, IP, UA (T18, T19, T39) ; données personnelles (T7, T40) ; limiteurs (T38, T48) ; front : paramètres invalides (T52), tracé vide (T54), double clic (T55), erreurs (T57 à T60).
- Doublons et concurrence : T16, T23, T24, T34, T47 ; front : un seul scan (T51), un seul envoi (T55).
- Non-régression : les tests du socle (`RequireRole.test.tsx` F13, `LoginPage.test.tsx` F26, `App.seanceLive.test.tsx` F20, `routes.spec.ts`), d'ESIGN-05 et d'ESIGN-06 passent sans modification (ceux qui simulent la page de scan restent valides).

Nombre de tests par niveau : unitaires 28 (T1 à T28), fonctionnels 20 (T29 à T48), front 12 (T49 à T60). Total : 60.
