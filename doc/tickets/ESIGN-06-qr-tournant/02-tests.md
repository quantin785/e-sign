```text
Ticket : ESIGN-06
Zone : A
Agent : test-designer
Outil : Claude Code
Date : 2026-12-17
```

# Tests — ESIGN-06-qr-tournant

Convention de lecture : S1 = séance en cours de F1 (classe C1, apprenants `ACTIVE`), appel validé sauf mention contraire (fixture `markRollCallValidated`) ; F2 = autre formateur ; ADMIN = administrateur. Les séances sont créées avec les helpers de `api/tests/unit/seance_live/roll_call_fixtures.ts`, relativement à l'heure figée.

**Heure figée** : `Settings.now` de Luxon, comme dans `roll_call_show.spec.ts` (le serveur de test tourne dans le même processus et le lit aussi). On choisit un instant aligné sur une fenêtre, `T0 = k × rotationSeconds × 1000` ms, puis on se décale (`T0 + 12 s`, `T0 + 30 s`…). `Settings.now` est remis à `() => Date.now()` dans le `teardown` de chaque test. Les méthodes du service reçoivent aussi `now` explicitement quand c'est plus lisible.

**CSRF** : `withCsrfToken()` du client Japa, sauf T32 (`TestBrowser` du socle, `xsrfToken: null` puis `'faux'`).

**Anti-doublon** (décision validée) : chaque règle métier est testée à un seul niveau. Les règles du QR (fenêtres, `verifyCode`, idempotence, concurrence, refus d'état) sont testées en unitaire. Les routes ne testent que le nominal, les droits par rôle, le CSRF, le format de réponse (absence du secret) et un cas représentatif par famille d'erreur. Le socle (bornes de `isCurrent`, compte désactivé, matcher d'id, codes HTTP des exceptions du socle) et ESIGN-05 ne sont pas retestés.

Titres des tests en français, avec la règle citée (ex. `R3 formateur : ...`).

## Couverture des critères

| Critère d'acceptation (plan) | Tests qui le couvrent |
|---|---|
| `POST` avant validation de l'appel : 409 + message, aucune ligne | T5 (message), T9 (service), T33 (route, représentant des 409) |
| Après validation : 200 `QrDisplay`, secret aléatoire 32 octets, `expires_at = ends_at`, `created_by = auth.user` | T6, T23, T26, T27 |
| Second `POST` ou deux simultanés : 200, une seule ligne, même secret, même code | T7, T8 (service), T25 (route) |
| `GET /qr/current` : 200 `QrDisplay`, 404 + message tant qu'aucun `POST`, n'écrit rien | T5, T13, T14, T22, T35, T36 |
| Les réponses ne contiennent jamais le `secret` | T6 (service), T24 (`POST`), T35 (`GET`) |
| Refus 401 / 404 / 403 (F2, apprenant, F1 hors séance en cours) / 409 clôturée / 409 expirée | T28 à T31, T34, T38 à T40 ; T5 (messages) ; T10, T11, T15 (service) |
| `POST` sans CSRF refusé par Shield | T32 |
| Le code change quand la fenêtre change (horloge simulée) | T4, T13 |
| `secondsRemaining` = `rotationSeconds - écoulé`, entre 1 et `rotationSeconds` | T12, T23, T35 |
| Le code délivré par l'API est celui que le scan acceptera (contrat avec ESIGN-07) | T21 |
| `verifyCode` accepte le code courant et le précédent | T16 |
| `verifyCode` refuse avant-précédent, futur, autre séance, longueur ou vide, après `expires_at`, séance sans QR, sans exception | T17 à T20 |
| Config : `QR_ROTATION_SECONDS` lu une fois, 30 par défaut, refuse ≤ 0 ou non entier | T1, T2 |
| Front : lien « Afficher le QR » après validation, sauf `CLOSED`, aussi à la réouverture | T55 à T57 |
| Front : `/formateur/seances/:id/qr` plein écran, FORMATEUR et ADMIN | T54 (+ F20 du socle, inchangé) |
| Front : un `POST`, puis `GET` à chaque fenêtre après `secondsRemaining` + marge ; QR = `origin + scanPath` | T41, T42, T43, T49, T50 |
| Front : compte à rebours chaque seconde, barre de progression, « Valide jusqu'à HH:mm » (Paris) | T44, T49, T50 |
| Front : 403 / 404 / 409 → arrêt, message, lien retour, pas de QR ; réseau → message et réessai toutes les 5 s | T45, T46, T51, T52 |
| Front : aucun timer actif après le départ de la page (et au changement d'id) | T47, T48 |

## Tests unitaires

Fichiers prévus : `api/tests/unit/seance_live/qr_config.spec.ts`, `api/tests/unit/seance_live/qr_service.spec.ts`. Service testé avec `testUtils.db().withGlobalTransaction()` et les factories, sauf T8 (concurrence : vraies transactions, tables vidées par `truncateAllTables()` dans `group.each.setup`, comme T33 d'ESIGN-05).

### Configuration `api/config/qr.ts`

Pour être testable sans recharger le module, `config/qr.ts` exporte, en plus de `rotationSeconds`, la fonction pure qui valide la valeur lue (nom laissé au développeur, ex. `parseRotationSeconds(value: number | undefined)`).

- [x] T1 — Une valeur entière positive est acceptée ; l'absence de valeur donne 30.
  - Préparer : `undefined`, `30`, `1`, `45`.
  - Agir : appeler la fonction de validation.
  - Vérifier : `30`, `30`, `1`, `45` ; `rotationSeconds` exporté vaut 30 dans l'environnement de test.
- [x] T2 — Une valeur nulle, négative ou non entière est refusée au démarrage.
  - Préparer : `0`, `-30`, `1.5`, `NaN`.
  - Agir : appeler la fonction de validation.
  - Vérifier : une erreur est levée à chaque fois, avec un message en français qui cite `QR_ROTATION_SECONDS`.

### Fonctions pures `windowIndexAt` et `computeCode`

- [x] T3 — `windowIndexAt` : même index dans une fenêtre, nouvel index pile à la borne.
  - Préparer : `T0` aligné ; instants `T0`, `T0 + 29 999 ms`, `T0 + 30 000 ms`, `T0 - 1 ms`.
  - Agir : `windowIndexAt(instant)`.
  - Vérifier : `k`, `k`, `k + 1`, `k - 1`.
- [x] T4 — R3 formateur : `computeCode` est stable dans une fenêtre et change à la suivante.
  - Préparer : deux secrets différents, index `k` et `k + 1`.
  - Agir : `computeCode(secretA, k)` deux fois, `computeCode(secretA, k + 1)`, `computeCode(secretB, k)`.
  - Vérifier : les deux premiers sont identiques ; les trois codes distincts deux à deux ; chaque code respecte `/^[A-Za-z0-9_-]{16}$/` (16 caractères base64url).

### Erreurs `qr_errors.ts`

- [x] T5 — Les trois nouvelles exceptions ont le statut et le message du contrat.
  - Préparer : `new RollCallNotValidatedException()`, `new QrNotCreatedException()`, `new QrExpiredException()`.
  - Agir : lire `status` et `message` (ou rendre l'exception comme le fait `roll_call_errors_json.spec.ts`).
  - Vérifier : 409 « Validez l'appel avant d'afficher le QR. » ; 404 « Le QR de cette séance n'a pas encore été affiché. » ; 409 « La séance est terminée : le QR n'est plus valide. » ; le corps rendu est `{ message }`, sans autre clé.

### Service : `QrService.createOrGet`

- [x] T6 — Nominal : crée un seul QR avec un secret aléatoire de 32 octets, `expires_at = ends_at`, `created_by` = l'utilisateur passé, et renvoie un `QrDisplay` complet sans secret.
  - Préparer : S1 appel validé, `Settings.now` = `T0 + 12 s`.
  - Agir : `createOrGet(S1.id, F1)`.
  - Vérifier : une ligne `qr_codes` ; `Buffer.from(secret, 'base64url').length === 32` ; `expires_at` égal à `ends_at` ; `created_by = F1.id`. Le résultat a exactement les clés `seanceId`, `code`, `scanPath`, `rotationSeconds`, `secondsRemaining`, `expiresAt` (pas de `secret`, et `JSON.stringify` du résultat ne contient pas la valeur du secret) ; `code = computeCode(secret, k)` ; `scanPath = /scan?seance=<id>&code=<code>` ; `rotationSeconds = 30` ; `secondsRemaining = 18` ; `expiresAt` = `ends_at` en ISO. Une seconde séance reçoit un secret différent.
- [x] T7 — Idempotence : un second appel ne crée rien, ne régénère pas le secret et renvoie le même code dans la même fenêtre.
  - Préparer : premier `createOrGet(S1.id, F1)` à `T0 + 2 s` ; noter le secret et l'`id`.
  - Agir : `createOrGet(S1.id, ADMIN)` à `T0 + 20 s`.
  - Vérifier : toujours une ligne, même `id`, même secret, `created_by` toujours `F1.id` ; même `code`.
- [x] T8 — Concurrence : deux créations simultanées donnent un seul QR et le même code.
  - Préparer : S1 appel validé, tables vidées (vrais commits).
  - Agir : `Promise.all([createOrGet(S1.id, F1), createOrGet(S1.id, F1)])`, répété 5 fois sur des séances neuves.
  - Vérifier : les deux promesses sont résolues (aucune erreur `UNIQUE`, aucune exception) ; une seule ligne par séance ; les deux résultats ont le même `code`.
- [x] T9 — R3 formateur : appel non validé → `RollCallNotValidatedException`, aucune ligne.
  - Préparer : S1 `OPEN` (statuts enregistrés) mais `roll_call_validated_at` nul.
  - Agir : `createOrGet(S1.id, F1)`.
  - Vérifier : exception ; 0 ligne `qr_codes`.
- [x] T10 — R10 formateur : séance `CLOSED` → `SeanceClosedException`, testé avant l'appel non validé.
  - Préparer : deux séances `CLOSED` : l'une avec appel validé, l'autre sans.
  - Agir : `createOrGet` sur chacune.
  - Vérifier : `SeanceClosedException` dans les deux cas ; 0 ligne.
- [x] T11 — Séance terminée : `now > ends_at` → `QrExpiredException`, aucune ligne ; pile à `ends_at`, la création réussit.
  - Préparer : S1 appel validé ; instants `ends_at + 1 ms` et `ends_at`.
  - Agir : `createOrGet(S1.id, F1, instant)`.
  - Vérifier : exception et 0 ligne pour le premier ; succès pour le second.

### Service : `QrService.getCurrentCode`

- [x] T12 — `secondsRemaining` est calculé par le serveur et reste entre 1 et `rotationSeconds`.
  - Préparer : QR créé sur S1 ; instants `T0`, `T0 + 12 s`, `T0 + 29 s`, `T0 + 29 999 ms`.
  - Agir : `getCurrentCode(seance, instant)`.
  - Vérifier : `30`, `18`, `1`, `1` ; jamais `0` ni `31`.
- [x] T13 — R3 formateur : même code dans la fenêtre, code différent à la fenêtre suivante, sans aucune écriture.
  - Préparer : QR créé à `T0 + 1 s` ; noter `updated_at` et le nombre de lignes.
  - Agir : `getCurrentCode` à `T0 + 1 s`, `T0 + 29 s`, puis `T0 + 30 s`.
  - Vérifier : les deux premiers codes sont égaux à celui de `createOrGet` ; le troisième est différent ; nombre de lignes et `updated_at` inchangés ; secret inchangé.
- [x] T14 — Aucun QR pour la séance → `QrNotCreatedException`, et rien n'est créé.
  - Préparer : S1 appel validé, aucun `createOrGet`.
  - Agir : `getCurrentCode(S1)`.
  - Vérifier : exception ; 0 ligne `qr_codes`.
- [x] T15 — Séance `CLOSED` → `SeanceClosedException` ; séance terminée (`now > expires_at`) → `QrExpiredException`.
  - Préparer : QR créé, puis séance passée `CLOSED` ; second QR créé, instant `expires_at + 1 s`.
  - Agir : `getCurrentCode` sur chaque cas.
  - Vérifier : l'exception attendue dans chaque cas ; QR non modifié.

### Service : `QrService.verifyCode` (fonction publique pour ESIGN-07)

Tous les cas de refus doivent **résoudre `false`** : on vérifie aussi qu'aucune promesse n'est rejetée.

- [x] T16 — Accepte le code de la fenêtre courante et celui de la précédente.
  - Préparer : QR sur S1 ; `codeW = computeCode(secret, k)`, `codePrev = computeCode(secret, k - 1)` ; `now = T0 + 5 s`.
  - Agir : `verifyCode(S1.id, codeW, now)`, `verifyCode(S1.id, codePrev, now)` ; puis `verifyCode(S1.id, codeW, T0 + 30 s)` (le code vient de passer « précédent »).
  - Vérifier : `true`, `true`, `true`.
- [x] T17 — Refuse le code d'il y a deux fenêtres et celui d'une fenêtre future.
  - Préparer : comme T16 ; `computeCode(secret, k - 2)` et `computeCode(secret, k + 1)`.
  - Agir : `verifyCode` à `T0 + 5 s` ; puis le code de `k` à `T0 + 60 s` (plus de 60 s).
  - Vérifier : `false` à chaque fois, sans exception.
- [x] T18 — Refuse un code valide d'une autre séance.
  - Préparer : deux séances avec QR, S1 et S2 ; code courant de S2.
  - Agir : `verifyCode(S1.id, codeS2, now)`.
  - Vérifier : `false`.
- [x] T19 — Refuse une chaîne vide, trop courte, trop longue ou de longueur en octets différente, sans exception.
  - Préparer : `''`, code courant amputé d'un caractère, code courant + `'A'`, 16 caractères dont un accentué (`'é'` : 16 caractères mais 17 octets, cas qui ferait lever `timingSafeEqual`).
  - Agir : `verifyCode(S1.id, valeur, now)`.
  - Vérifier : `false` pour chaque valeur ; aucune promesse rejetée.
- [x] T20 — Refuse après `expires_at` (même le code courant) et pour une séance sans QR ou inconnue ; ne vérifie pas le statut de la séance.
  - Préparer : QR sur S1 ; S3 sans QR ; id 999999 ; S1 passée `CLOSED` avec un instant avant `expires_at`.
  - Agir : `verifyCode(S1.id, code courant, expires_at + 1 s)` ; `verifyCode(S3.id, 'x'.repeat(16))` ; `verifyCode(999999, ...)` ; `verifyCode(S1.id, code courant)` sur la séance `CLOSED`.
  - Vérifier : `false`, `false`, `false` ; `true` pour la séance `CLOSED` (le contrôle d'état relève d'ESIGN-07, étape 5 de AGENTS.md).

## Tests fonctionnels

Fichiers prévus : `api/tests/functional/seance_live/qr_store.spec.ts` et `qr_current.spec.ts`, avec un petit fichier d'aide `qr_requests.ts` (URLs, messages attendus) à la manière de `roll_call_requests.ts`. Connexion via `loginAs`.

### POST `/api/seances/:id/qr`

- [x] T21 — Le code délivré par la route est celui que le scan acceptera : `scanPath` décodé donne `seance` = id et `code` = `code`, et `verifyCode` l'accepte.
  - Préparer : S1 appel validé, F1 connecté, `Settings.now` figé.
  - Agir : `POST` ; lire `scanPath` avec `URLSearchParams` ; appeler `QrService.verifyCode(S1.id, code)` à la même heure.
  - Vérifier : `seance` = `String(S1.id)`, `code` = `code` de la réponse ; `verifyCode` renvoie `true`.
- [x] T22 — Les deux routes ne sont pas atteignables par la mauvaise méthode (aucune écriture en `GET`).
  - Préparer : S1 appel validé, F1 connecté.
  - Agir : `GET /api/seances/:id/qr` et `POST /api/seances/:id/qr/current` (avec CSRF).
  - Vérifier : 404 ou 405 ; 0 ligne `qr_codes`.
- [x] T23 — Nominal : F1 sur S1 appel validé reçoit 200 `QrDisplay` et une ligne est créée.
  - Préparer : `Settings.now` figé à `T0 + 10 s`.
  - Agir : `POST` en F1.
  - Vérifier : 200 ; corps avec exactement les 6 clés du contrat ; `seanceId = S1.id` ; `secondsRemaining = 20` ; `rotationSeconds = 30` ; `expiresAt` = `ends_at` ISO ; une ligne en base, `created_by = F1.id`.
- [x] T24 — Sécurité : le secret n'apparaît nulle part dans la réponse.
  - Préparer : `POST` en F1 ; lire le secret en base.
  - Agir : chercher dans le texte brut de la réponse et dans ses en-têtes.
  - Vérifier : ni la valeur du secret, ni la clé `secret`, ni `createdBy`.
- [x] T25 — Un second `POST` renvoie aussi 200 avec le même code (route idempotente).
  - Préparer : premier `POST` en F1 à `T0 + 3 s`.
  - Agir : second `POST` en F1 à `T0 + 8 s`.
  - Vérifier : 200 (pas 409) ; même `code` ; une seule ligne.
- [x] T26 — `created_by` vient de la session : les champs du corps sont ignorés.
  - Préparer : corps `{ createdBy: F2.id, secret: 'impose', seanceId: <autre id>, expiresAt: <date lointaine> }`.
  - Agir : `POST` en F1.
  - Vérifier : 200 ; `created_by = F1.id` ; secret en base différent de `'impose'` ; `seanceId` de la réponse = id de l'URL ; `expires_at = ends_at`.
- [x] T27 — ADMIN affiche le QR de la séance en cours d'un formateur : 200, `created_by = admin.id`.
  - Préparer : ADMIN connecté, S1 appel validé.
  - Agir : `POST`.
  - Vérifier : 200 ; ligne avec `created_by = admin.id`.
- [x] T28 — R1 formateur : F2 reçoit 403, aucune ligne.
  - Préparer : F2 connecté.
  - Agir : `POST` sur S1.
  - Vérifier : 403 `{ message: 'Accès refusé.' }` ; 0 ligne.
- [x] T29 — Un apprenant inscrit à C1 reçoit 403, aucune ligne.
  - Préparer : apprenant de C1 connecté.
  - Agir : `POST` sur S1.
  - Vérifier : 403 ; 0 ligne.
- [x] T30 — Non connecté : 401, aucune ligne.
  - Préparer : aucune session, jeton CSRF valide.
  - Agir : `POST` sur S1.
  - Vérifier : 401 `{ message: 'Vous devez être connecté.' }` ; 0 ligne.
- [x] T31 — R2 formateur : F1 sur sa séance à venir (hors séance en cours, appel marqué validé) reçoit 403.
  - Préparer : séance de F1 qui commence dans 2 h, `roll_call_validated_at` rempli.
  - Agir : `POST` en F1.
  - Vérifier : 403 ; 0 ligne.
- [x] T32 — CSRF : `POST` sans jeton ou avec un faux jeton → 403 « Jeton de sécurité invalide. Rechargez la page. », aucune ligne.
  - Préparer : F1 connecté via `TestBrowser`, S1 appel validé.
  - Agir : `POST` avec `xsrfToken: null`, puis `'faux'`.
  - Vérifier : 403 et ce message dans les deux cas ; 0 ligne.
- [x] T33 — Famille 409 (représentant) : appel non validé → 409, aucune ligne.
  - Préparer : S1 non validée, F1 connecté.
  - Agir : `POST`.
  - Vérifier : 409, corps strictement `{ message: "Validez l'appel avant d'afficher le QR." }` ; 0 ligne. (Clôturée et expirée : T10, T11, T15 en unitaire.)
- [x] T34 — Famille 404 (représentant) : séance inconnue → 404 « Ressource introuvable. ».
  - Préparer : F1 connecté.
  - Agir : `POST /api/seances/999999/qr`.
  - Vérifier : 404 et message exact ; 0 ligne.

### GET `/api/seances/:id/qr/current`

- [x] T35 — Nominal : après un `POST`, F1 reçoit 200 `QrDisplay` (même code dans la même fenêtre), sans secret, et rien n'est écrit.
  - Préparer : `POST` à `T0 + 2 s` ; noter `updated_at` de la ligne.
  - Agir : `GET` en F1 à `T0 + 15 s`.
  - Vérifier : 200 ; 6 clés du contrat ; même `code` que le `POST` ; `secondsRemaining = 15` ; secret absent du texte brut ; une ligne, `updated_at` inchangé.
- [x] T36 — Avant tout `POST` : 404 « Le QR de cette séance n'a pas encore été affiché. », et le `GET` ne crée pas de QR.
  - Préparer : S1 appel validé, aucun QR.
  - Agir : `GET` en F1, deux fois.
  - Vérifier : 404 et message exact les deux fois ; 0 ligne.
- [x] T37 — ADMIN : 200.
  - Préparer : QR créé par F1 ; ADMIN connecté.
  - Agir : `GET`.
  - Vérifier : 200 et même `code`.
- [x] T38 — R1 formateur : F2 reçoit 403, sans code dans le corps.
  - Préparer : QR créé ; F2 connecté.
  - Agir : `GET`.
  - Vérifier : 403 ; le corps ne contient pas le code courant.
- [x] T39 — Un apprenant inscrit à C1 reçoit 403 (il ne peut pas lire le code à distance).
  - Préparer : QR créé ; apprenant de C1 connecté.
  - Agir : `GET`.
  - Vérifier : 403 ; corps sans code.
- [x] T40 — Non connecté : 401.
  - Préparer : QR créé ; aucune session.
  - Agir : `GET`.
  - Vérifier : 401 `{ message: 'Vous devez être connecté.' }`.

## Tests front

Vitest + Testing Library, `mockFetch` et fixtures de `front/src/test/fixtures.ts`. `qrcode` est simulé (`vi.mock('qrcode')`, `toDataURL` renvoie une donnée qui permet de retrouver l'URL reçue). Timers simulés avec `vi.useFakeTimers()` et `vi.advanceTimersByTimeAsync`. Fixture `QrDisplay` locale au test (`seanceId: 1`, `code: 'abc'`, `scanPath: '/scan?seance=1&code=abc'`, `rotationSeconds: 30`, `expiresAt: '2026-12-17T11:30:00.000Z'`).

Fichiers prévus : `front/src/api/seanceLive.test.ts` (ajout), `front/src/hooks/useRotatingQr.test.ts`, `front/src/pages/formateur/seance/QrPage.test.tsx`, `front/src/pages/formateur/seance/RollCallPage.test.tsx` (ajout). `QrCodeImage` et `QrCountdown` sont testés via la page.

### Couche API

- [x] T41 — `createQr(5)` envoie `POST /api/seances/5/qr` avec `X-XSRF-TOKEN` ; `getCurrentQr(5)` envoie `GET /api/seances/5/qr/current` sans cet en-tête ; une erreur 409 remonte le `message` de l'API.
  - Préparer : `setXsrfCookie`, `mockFetch`.
  - Agir : appeler les deux fonctions, puis `createQr` avec une réponse 409.
  - Vérifier : méthodes, URLs, en-têtes ; `ApiError` avec le message.

### Hook `useRotatingQr`

- [x] T42 — Au montage : un seul `POST`, puis `qr` et `secondsRemaining` reçus du serveur ; `isLoading` passe de `true` à `false`.
  - Préparer : `POST` répond `secondsRemaining: 7`.
  - Agir : `renderHook(() => useRotatingQr(1))`.
  - Vérifier : `isLoading` vrai puis faux ; `qr.code = 'abc'` ; `secondsRemaining = 7` ; un seul `POST`, aucun `GET`.
- [x] T43 — Le `GET` suivant part après `secondsRemaining × 1000 + 500 ms` (heure du serveur), pas toutes les 30 s fixes.
  - Préparer : `POST` → `secondsRemaining: 7` ; `GET` → `code: 'def'`, `secondsRemaining: 30`.
  - Agir : avancer de 7 499 ms, puis 1 ms ; puis de 30 499 ms et 1 ms.
  - Vérifier : aucun `GET` à 7 499 ms, un `GET` à 7 500 ms ; `qr.code = 'def'` ; second `GET` exactement à +30 500 ms ; toujours un seul `POST`.
- [x] T44 — Le compteur diminue chaque seconde et se recale sur la valeur du serveur à chaque réponse.
  - Préparer : `POST` → `secondsRemaining: 7` ; `GET` → `secondsRemaining: 28` (horloge du PC en décalage).
  - Agir : avancer de 3 s, puis jusqu'à la réponse du `GET`.
  - Vérifier : `4` après 3 s ; ne descend jamais sous 0 ; `28` (et non `30`) juste après la réponse du `GET`.
- [x] T45 — Sur 403, 404 ou 409 : le hook expose le message et s'arrête (aucune nouvelle requête).
  - Préparer : `test.each` sur 403, 404, 409 au `POST` ; variante : `POST` 200 puis `GET` 409.
  - Agir : avancer de 120 s.
  - Vérifier : `error` = message de l'API ; `qr` nul dans le cas `POST` ; aucune requête supplémentaire ; `vi.getTimerCount() === 0`.
- [x] T46 — Sur une erreur réseau : message exposé, nouvel essai après 5 s (pas avant), l'erreur disparaît au succès.
  - Préparer : `POST` : `networkError()` puis 200.
  - Agir : avancer de 4 999 ms puis 1 ms.
  - Vérifier : `error = NETWORK_ERROR_MESSAGE` ; aucun nouvel essai à 4 999 ms ; second `POST` à 5 000 ms ; `error` nul et `qr` rempli ensuite.
- [x] T47 — Au démontage, aucun timer ne reste actif, même si une requête était en cours.
  - Préparer : cas 1 : `POST` résolu ; cas 2 : `GET` en attente (`pendingReply`).
  - Agir : `unmount()`, puis résoudre la requête en attente et avancer de 60 s.
  - Vérifier : `vi.getTimerCount() === 0` ; aucune nouvelle requête ; aucun avertissement React de mise à jour après démontage.
- [x] T48 — Au changement d'id, les timers de l'ancienne séance sont arrêtés et un `POST` part pour la nouvelle.
  - Préparer : `useRotatingQr(1)` chargé ; réponses pour la séance 2.
  - Agir : `rerender` avec l'id 2, avancer de 60 s.
  - Vérifier : un `POST /api/seances/2/qr` ; plus aucun `GET /api/seances/1/qr/current` après le changement.

### Page `QrPage`

- [x] T49 — Nominal : le QR encode exactement `window.location.origin + scanPath`, avec le compte à rebours, la barre et « Valide jusqu'à 12:30 » (heure de Paris).
  - Préparer : `POST` → fixture (`secondsRemaining: 30`, `expiresAt` 11:30 UTC).
  - Agir : `renderApp('/formateur/seances/1/qr')` en formateur.
  - Vérifier : `img` d'alt « QR code de la séance » ; `toDataURL` appelé avec `${window.location.origin}/scan?seance=1&code=abc` (aucune URL en dur) ; « Nouveau code dans 30 s » ; barre de progression (`role="progressbar"`, valeur cohérente avec 30/30) ; « Valide jusqu'à 12:30 ».
- [x] T50 — Au changement de fenêtre, le compte à rebours diminue et le QR affiché encode le nouveau code.
  - Préparer : `POST` → `secondsRemaining: 3` ; `GET` → `code: 'def'`, `secondsRemaining: 30`.
  - Agir : avancer d'1 s, puis jusqu'au `GET`.
  - Vérifier : « Nouveau code dans 2 s » et la barre mise à jour ; puis `toDataURL` appelé avec `.../scan?seance=1&code=def` et l'image mise à jour.
- [x] T51 — Sur 403, 404 ou 409 : message de l'API, lien « ← Retour à l'appel » vers `/formateur/seances/1/appel`, aucun QR.
  - Préparer : `test.each` : `POST` répond 403, 404, 409 avec un `message`.
  - Agir : afficher la page.
  - Vérifier : `Alert` avec le message ; lien et `href` ; pas d'`img` QR ni de compte à rebours.
- [x] T52 — Sur une erreur réseau, un message en français s'affiche et aucun QR n'est montré tant que l'essai suivant n'a pas réussi.
  - Préparer : `POST` → `networkError()` puis 200.
  - Agir : afficher la page, puis avancer de 5 s.
  - Vérifier : `NETWORK_ERROR_MESSAGE` visible sans QR ; ensuite le QR s'affiche et le message disparaît.
- [x] T53 — Chargement, puis bouton « Plein écran » qui appelle l'API Fullscreen si elle existe.
  - Préparer : `POST` en attente, puis résolu ; `document.documentElement.requestFullscreen` simulé (`vi.fn`), puis variante sans cette fonction.
  - Agir : afficher la page ; cliquer « Plein écran ».
  - Vérifier : indicateur de chargement sans QR avant la réponse ; `requestFullscreen` appelé une fois ; sans l'API, aucun plantage (bouton masqué ou clic sans effet).
- [x] T54 — Routage réel : `/formateur/seances/:id/qr` affiche `QrPage` sans en-tête pour FORMATEUR et ADMIN.
  - Préparer : `GET /api/me` formateur, puis admin ; `POST /api/seances/1/qr` → fixture.
  - Agir : `renderApp('/formateur/seances/1/qr')`.
  - Vérifier : QR affiché, un `POST /api/seances/1/qr` ; pas de bouton « Déconnexion ». (Refus apprenant et layout simulé : F20 de `App.seanceLive.test.tsx`, inchangé.)

### Lien depuis `RollCallPage`

- [x] T55 — Appel déjà validé au chargement (séance `OPEN`) : lien « Afficher le QR » vers `/formateur/seances/1/qr`.
  - Préparer : `GET roll-call` avec `rollCallValidatedAt` rempli, `status: 'OPEN'`, `isEditable: false`.
  - Agir : afficher la page d'appel.
  - Vérifier : lien présent, `href="/formateur/seances/1/qr"`.
- [x] T56 — Juste après la confirmation de l'appel, le lien apparaît sans recharger la page.
  - Préparer : appel modifiable ; `POST /validate` répond avec `rollCallValidatedAt` rempli.
  - Agir : valider puis confirmer.
  - Vérifier : lien « Afficher le QR » visible ; il n'était pas affiché avant.
- [x] T57 — Pas de lien si l'appel n'est pas validé, ni si la séance est `CLOSED` (même validée).
  - Préparer : deux réponses : non validé ; validé + `CLOSED`.
  - Agir : afficher la page.
  - Vérifier : aucun lien « Afficher le QR » dans les deux cas.

## Hors périmètre

- Régénération du QR (parcours 4c), un QR par groupe (4e), prolongation « Prolonger de 15 min » (`QR_EXTEND_MINUTES`, D9) : hors ticket (décisions validées).
- Signatures en direct sur la page QR (maquette 2.3) : ESIGN-08.
- Scan et ticket de signature : ESIGN-07. Seul `verifyCode` est testé ici (T16 à T21).
- Bornes de `isCurrent`, compte désactivé, matcher d'id numérique, codes HTTP des exceptions du socle (`SeanceClosedException`, 401, 403, CSRF) et règles de `SeancePolicy` : déjà couverts par le socle ; on ne teste ici que leur usage par les nouvelles routes (T28 à T32, T38 à T40).
- Clôturée et expirée via HTTP : un seul représentant par famille de 409 côté route (T33) ; les autres refus sont testés une fois dans le service (T10, T11, T15).
- Concurrence via HTTP : testée une fois dans le service (T8).
- `QrCodeImage` et `QrCountdown` isolés : testés via la page (T49, T50).
- Lecture des fichiers sources (pas de `fetch` hors `api/`, pas d'URL en dur, pas de `dangerouslySetInnerHTML`) : vérifiée par le lint et la revue, pas par des tests.
- Styles `.qr-page__*` et lisibilité au projecteur (taille, contraste) : vérifiés pendant la démo sur le seed (étape 9 du plan), pas par des tests automatiques.
- Titre et horaire de la séance sur la page QR (question 7 du plan) : le contrat `QrDisplay` ne contient ni titre ni horaire, et le plan ne dit pas d'où la page les tire. Point à trancher par le feature-developer (par exemple `getRollCall`) ; s'il les affiche, ajouter une vérification à T49.
- Limiteur de débit sur ces routes : aucun n'est prévu par le plan.

## Contrôle final

- Chaque critère d'acceptation du plan est couvert par au moins un test (voir le tableau de couverture : 12 lignes API et service, la configuration, 6 lignes front).
- Chaque rôle a au moins un test de droits sur chaque nouvelle route : ADMIN (T27, T37), FORMATEUR propriétaire (T23, T35), autre FORMATEUR (T28, T38), APPRENANT (T29, T39), non connecté (T30, T40) ; F1 hors séance en cours (T31). Front : FORMATEUR et ADMIN (T54), APPRENANT par F20 du socle.
- Chaque règle métier a au moins un cas d'erreur : R3 appel validé (T9, T33), R3 un seul QR (T7, T8, T25), R3 rotation (T4, T13, T17), R1 (T28, T38), R2 (T31), R10 clôture (T10, T15), expiration (T11, T15, T20), secret jamais exposé (T6, T24, T35), `created_by` de `auth.user` (T26), CSRF (T32), `GET` sans écriture (T13, T22, T36), séance inconnue (T34), `verifyCode` (T17 à T20), configuration (T2).
- Doublons et concurrence : T7, T8, T25 ; front : un seul `POST` (T42, T43).
- Non-régression : `App.seanceLive.test.tsx` (F20) et `routes.spec.ts` du socle passent sans modification ; les tests ESIGN-05 de `RollCallPage` passent toujours avec le lien ajouté.

Nombre de tests par niveau : unitaires 20 (T1 à T20), fonctionnels 20 (T21 à T40), front 17 (T41 à T57). Total : 57.
