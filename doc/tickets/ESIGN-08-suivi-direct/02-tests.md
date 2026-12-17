```text
Ticket : ESIGN-08
Zone : A
Agent : test-designer
Outil : Claude Code
Date : 2026-12-17
```

# Tests — ESIGN-08-suivi-direct

Convention de lecture : S1 = séance en cours de F1 (classe C1), appel validé, QR créé ; S2 = autre séance (autre classe, autre formateur) ; A et B = apprenants de C1 marqués `PRESENT` ; X = apprenant inscrit seulement en C2 ; F2 = autre formateur ; ADMIN = administrateur. Les fixtures viennent de `api/tests/unit/scan/scan_fixtures.ts` (`createScanScenario`, `ticketFor`, `markSigned`, `setRowStatus`, `setEnrollmentStatus`, `closeSeanceInDatabase`, `spyOnScanRefusals`, `CLIENT`, `SIGNATURE`…) et de `roll_call_fixtures.ts` (`freezeNowAt`, `truncateAllTables`…).

## Simuler et espionner Transmit (API)

API vérifiée dans `api/node_modules/@adonisjs/transmit` et `@boringnode/transmit` : `transmit` (import `@adonisjs/transmit/services/main`) est un singleton avec `broadcast(channel, payload)`, `on('broadcast' | 'subscribe' | …, cb)`, `authorize(channel, cb)`, `getSubscribersFor(channel)` et `createStream(...)`. Le hook `on('broadcast')` passe par Emittery, donc il est **asynchrone**.

Deux outils, à mettre dans un nouveau fichier d'aide `api/tests/unit/seance_live/live_fixtures.ts` (à appeler dans `group.each.setup`, le nettoyage est renvoyé comme `restore`) :

- **`stubBroadcast()`** (tests unitaires) : remplace `transmit.broadcast` par une fonction **synchrone** qui range `{ channel, payload }` dans un tableau (`published()`), et `clear()`. Pas d'attente, donc « aucun événement » se vérifie sans faux positif dû au timing. Variante `stubBroadcastThatThrows()` : la fonction lève `new Error('SSE down')`. Restauration : on remet la fonction d'origine (sauvegardée avant).
- **`listenToBroadcasts()`** (tests fonctionnels) : `transmit.on('broadcast', …)` sur le **vrai** `broadcast`, puis `await setImmediate` (`node:timers/promises`) avant de lire. Cela prouve que la route est branchée sur la vraie instance de Transmit. Se désabonne avec la fonction renvoyée par `on`.
- **Logger** : même technique que `spyOnScanRefusals` (remplacer `logger.error` puis `delete logger.error` en nettoyage). Un espion `spyOnLogError()` dans le même fichier d'aide.
- **Flux SSE** (abonnement) : un vrai flux ne se termine jamais, donc le client Japa ne peut pas le lire. Pour tester `POST /__transmit/subscribe`, on crée d'abord un flux factice avec `transmit.createStream({ uid, context, request, response, injectResponseHeaders })` (requête et réponse Node factices de type `PassThrough`) : **sans flux pour l'`uid`, Transmit répond 400 même quand l'accès est autorisé**, ce qui rendrait le refus indiscernable d'un uid inconnu. Le test nominal (204) prouve donc que l'`uid` est connu, et le test de refus s'appuie sur `transmit.getSubscribersFor('seances/<S1>')`. Fermer les flux dans le nettoyage (`transmit.shutdown()` ne doit pas être appelé : il ferme l'instance partagée).
- **Temps figé** : `freezeNowAt`. Les dates des événements s'attendent en ISO.

## Simuler le client Transmit (front)

`@adonisjs/transmit-client` n'est pas utilisé ailleurs dans les tests existants. On le remplace avec `vi.mock('@adonisjs/transmit-client', …)` par une fausse classe `Transmit` (fichier d'aide `front/src/hooks/fakeTransmit.ts`, rangé à côté du hook pour ne pas toucher au dossier partagé `front/src/test/`, importé par les trois fichiers de test) :

- le constructeur range ses options (`baseUrl`, `onSubscription`, `onSubscribeFailed`, `onReconnectAttempt`, `onReconnectFailed`) dans `FakeTransmit.instances` (le test les déclenche à la main : `instance.options.onSubscription('seances/1')`) ;
- `subscription(channel)` renvoie un faux objet avec `create: vi.fn(async () => {})`, `delete: vi.fn(async () => {})` et `onMessage(handler)` qui range le handler (le test envoie un événement avec `instance.emit('seances/1', event)`), et renvoie une fonction de désabonnement `vi.fn` ;
- `close: vi.fn()`, `on` et `off` (`vi.fn`) ;
- `FakeTransmit.reset()` dans `beforeEach` (instances vidées).

Le test lit `instances`, `subscription.delete` et `close` pour vérifier le nettoyage. `mockFetch` (sans changement) simule les `GET /api/seances/1/live`. Pour la page : même mock de `qrcode` que `QrPage.test.tsx` et `vi.useFakeTimers` comme dans ce fichier pour le compte à rebours.

**Anti-doublon** (consigne validée) : chaque règle métier est testée à un seul niveau.
- L'accès au canal (qui peut s'abonner) est testé **en unitaire** (`canFollowSeance`). Les routes `__transmit` ne vérifient que le câblage : 401, CSRF, un abonnement accepté, un abonnement refusé.
- Le contenu des événements, la publication après commit, l'absence de publication en cas d'échec et l'erreur de diffusion avalée sont testés **en unitaire** (service). Une seule route par type d'événement vérifie que la vraie instance Transmit reçoit bien l'événement (T27, T28).
- Les refus du scan (quels motifs sont signalés) sont déjà verrouillés par ESIGN-07 (T11 à T16 espionnent `reportScanRefusal`) : on ne reteste pas qui est signalé, seulement que le signalement est diffusé (T8).
- `GET /live` : droits, format, données exclues en route ; l'assemblage des lignes en unitaire.
- Ne sont pas retestés : bornes de `isCurrent`, compte désactivé, matcher d'id, codes HTTP des exceptions du scan, les 6 vérifications, le verrou de signature, la policy `view` sur séance clôturée (socle U13), le contrat de `GET /roll-call` (ESIGN-05).
- Côté front, `LiveSignatureBadge` et `LiveSignatureTable` sont testés à travers la page. Le hook ne teste que l'état et les appels ; la page ne teste que l'affichage.

Titres en français avec la règle citée (ex. `R4 formateur : …`).

## Couverture des critères

| Critère d'acceptation (plan) | Tests qui le couvrent |
|---|---|
| Routes `__transmit` : 401 sans session (compte désactivé : socle) | T23 |
| `subscribe` et `unsubscribe` exigent le CSRF (403) | T24 |
| Accès au canal : vrai pour le formateur de la séance et l'admin, faux pour autre formateur, apprenant, séance inexistante, id non numérique | T2, T3, T4 |
| Abonnement refusé pour apprenant ou F2 (400, pas dans `getSubscribersFor`) | T26 (apprenant, câblage), T3 (F2) ; abonnement accepté : T25 |
| Signature réussie : un seul `SIGNED`, clés exactes, `signedAt` = ligne, rien de sensible | T5, T10, T27 |
| Signature refusée : aucun `SIGNED` (clôturée pendant la signature, double clic, ticket invalide, Absent) | T11, T12 |
| Refus 3 à 5 : `SCAN_REFUSED` exact **et** `logger.warn` d'ESIGN-07 | T6, T8, T14, T28 ; `warn` : ESIGN-07 T7 inchangé |
| QR invalide ou « déjà signé » : rien publié | ESIGN-07 T11 et T16 (`reportScanRefusal` non appelé) + T8 (la diffusion suit le signalement) |
| Jamais sur le canal d'une autre séance | T5, T6 (canal exact, rien sur S2) |
| Erreur de diffusion : signature gardée, 201, erreur journalisée | T7 (journal), T13 (signature conservée) |
| `GET /live` : 200 `{ seance, students }`, clés exactes, tri, `signedAt`, `method` | T15 à T17 (assemblage), T18 (route) |
| `GET /live` : 401, 403, 404 | T20, T21 (id non numérique : matcher, socle) |
| `GET /live` : aucune donnée exclue | T17, T22 |
| `GET /live` lisible sur séance clôturée | socle U13 (policy `view`), non retesté |
| Front : page `/suivi` fidèle à la maquette 2.3 et aux écarts | T45, T46, T55 |
| Front : 4 badges de la colonne Signature | T48, T50 |
| Front : compteur « X / Y » et barre | T36, T47 |
| Front : `SIGNED` met la ligne et le compteur à jour sans `GET` | T38, T49 |
| Front : `SCAN_REFUSED` (inscrit, non inscrit), remplacé par une signature | T34, T35, T50, T51 |
| Front : rechargement à chaque abonnement, refus conservés, événement pendant le rechargement | T37, T39, T40 |
| Front : abonnement refusé, `GET /live` 403, aucune liste | T42, T43, T52 |
| Front : connexion perdue, « Réessayer » | T44, T53 |
| Front : désabonnement et fermeture du flux en quittant la page | T32, T41 |
| Front : « Plein écran » limité à la carte QR | T54 |
| Front : la page d'appel mène à `/suivi` (redirection et lien) | T56, T57 |
| Front : tout passe par `api/seanceLive.ts` | T29 à T32 ; pas de `fetch` ailleurs : lint et revue |

## Tests unitaires

Fichiers prévus : `api/tests/unit/seance_live/seance_live_channel.spec.ts`, `seance_live_service.spec.ts`, `live_fixtures.ts` (aide), et modification de `api/tests/unit/scan/scan_refusal_reporter.spec.ts` (T7 inchangé) et `scan_service.spec.ts`. Base : `testUtils.db().withGlobalTransaction()`, sauf T10, T12 (vrais commits, `truncateAllTables()` dans `group.each.setup`, comme ESIGN-07 T24).

### Canal et événements `seance_live_channel.ts`

- [x] T1 — `seanceChannel(12)` vaut `seances/12`.
  - Préparer : rien.
  - Agir : `seanceChannel(12)`.
  - Vérifier : `'seances/12'` (c'est le seul nom de canal utilisé pour publier, voir T5 et T6).
- [x] T2 — R1 admin, R12 formateur : `canFollowSeance` est vrai pour le formateur de la séance et pour l'admin.
  - Préparer : S1 de F1 ; ADMIN.
  - Agir : `canFollowSeance(F1, String(S1.id))` et `canFollowSeance(ADMIN, String(S1.id))`.
  - Vérifier : `true` les deux fois.
- [x] T3 — R12 formateur, R1 apprenant : `canFollowSeance` est faux pour un autre formateur, pour un apprenant **inscrit** dans la classe de la séance et pour un apprenant non inscrit.
  - Préparer : S1 de F1 ; F2 ; A (inscrit en C1) ; X.
  - Agir : `canFollowSeance(user, String(S1.id))` pour F2, A, X.
  - Vérifier : `false` à chaque fois.
- [x] T4 — Un identifiant de canal invalide ou inconnu est refusé sans exception.
  - Préparer : `test.each` : séance inexistante (`'999999'`), `'abc'`, `'1.5'`, `'0'`, `'-1'`, `''`, `'1e3'`, `' 1'`, identifiant d'une séance existante suivi de texte (`'<S1.id>abc'`).
  - Agir : `canFollowSeance(F1, valeur)` (et pour l'admin sur deux d'entre elles).
  - Vérifier : `false` pour chaque valeur ; aucune exception.
- [x] T5 — R4 formateur, données personnelles : `publishSignature` publie un seul `SIGNED` sur le canal exact de la séance, avec une liste blanche de champs.
  - Préparer : `stubBroadcast()` ; ligne d'émargement de A signée avec `signature`, `ipAddress`, `userAgent` reconnaissables, `student` (prénom, nom, e-mail connus) et séance chargés ; `test.each` sur `method` : `'QR'`, `'MANUAL'`.
  - Agir : `publishSignature(emargement)`.
  - Vérifier : un seul appel, canal `seances/<S1.id>` (et rien pour `seances/<S2.id>`) ; payload strictement `{ type: 'SIGNED', studentId: A.id, signedAt: <ISO de la ligne>, method }` ; le texte du payload ne contient ni la signature, ni l'IP, ni le user agent, ni le prénom, ni le nom, ni l'e-mail.
- [x] T6 — R4 formateur : `publishScanRefusal` publie un seul `SCAN_REFUSED` sur le canal exact, avec une liste blanche de champs.
  - Préparer : `stubBroadcast()` ; `refusedAt` = `2026-12-17T09:16:00.000Z`.
  - Agir : `publishScanRefusal(S1.id, A.id, 'NOT_MARKED_PRESENT', refusedAt)`.
  - Vérifier : un seul appel, canal `seances/<S1.id>` ; payload strictement `{ type: 'SCAN_REFUSED', studentId: A.id, reason: 'NOT_MARKED_PRESENT', refusedAt: '2026-12-17T09:16:00.000Z' }`.
- [x] T7 — Une erreur de diffusion ne remonte jamais et est journalisée.
  - Préparer : `stubBroadcastThatThrows()` ; `spyOnLogError()`.
  - Agir : `publishSignature(emargement)`, puis `publishScanRefusal(S1.id, A.id, 'NOT_ENROLLED', now)`.
  - Vérifier : aucune exception dans les deux cas ; `logger.error` appelé une fois par cas, avec l'id de la séance et sans donnée personnelle.

### Signalement des refus `scan_refusal_reporter.ts`

- [x] T8 — Les motifs 3 à 5 déjà signalés par ESIGN-07 sont aussi diffusés au formateur, en plus du `warn`.
  - Préparer : `stubBroadcast()` et `spyOnScanRefusals()` ; `test.each` : `SEANCE_CLOSED`, `SIGNATURE_NOT_OPEN`, `NOT_ENROLLED`, `NOT_MARKED_PRESENT`.
  - Agir : `reportScanRefusal(S1.id, A, motif, now)`.
  - Vérifier : un seul événement `SCAN_REFUSED` sur `seances/<S1.id>` avec `studentId = A.id`, le motif et `refusedAt` = `now` en ISO ; le `warn` est toujours écrit une fois (même contenu qu'ESIGN-07).
- [x] T9 — Sans `now` explicite, `refusedAt` est l'heure du serveur.
  - Préparer : `freezeNowAt(T0 + 9 s)`, `stubBroadcast()`.
  - Agir : `reportScanRefusal(S1.id, A, 'NOT_ENROLLED')` (appel à trois arguments, comme avant ce ticket).
  - Vérifier : `refusedAt` = `T0 + 9 s` en ISO.

### Service : `ScanService` (publication)

On n'invente aucun nouveau scénario de refus : ESIGN-07 verrouille déjà quels refus sont signalés (non signalés : QR invalide et déjà signé, donc non diffusés).

- [x] T10 — R4 formateur, publication **après** le commit : une signature réussie publie un seul `SIGNED`, quand la ligne est déjà visible hors transaction.
  - Préparer : vrais commits ; S1, A `PRESENT`, ticket valide ; `stubBroadcast()` dont la fonction lance aussitôt une lecture de la ligne de A sur une **autre** connexion (hors de la transaction de `sign`) et en garde la promesse.
  - Agir : `sign(A, S1.id, ticket, SIGNATURE, CLIENT, now)`, puis attendre la promesse de lecture.
  - Vérifier : un seul événement `SIGNED` sur `seances/<S1.id>`, `studentId = A.id`, `method = 'QR'`, `signedAt` égal à celui de la ligne en base ; la lecture hors transaction voit `signed_at` rempli ; rien publié sur `seances/<S2.id>`. (La lecture est lancée avant la fin de l'appel : si la publication se faisait dans la transaction, elle verrait une ligne non signée.)
- [x] T11 — Une signature refusée ne publie rien.
  - Préparer : `stubBroadcast()` ; `test.each` : sans ticket, ticket d'un autre apprenant, séance clôturée entre le scan et la signature, statut repassé `ABSENT`, inscription passée `LEFT`, déjà signé (seconde signature séquentielle).
  - Agir : `sign(...)` (exception attendue).
  - Vérifier : l'exception d'ESIGN-07 ; aucun appel à `broadcast` (pour « déjà signé », seul l'événement de la première signature existe).
- [x] T12 — R5 apprenant, concurrence : deux signatures simultanées (double clic) ne publient qu'un seul `SIGNED`.
  - Préparer : vrais commits ; S1, A `PRESENT`, ticket valide ; `stubBroadcast()` ; 5 séances neuves.
  - Agir : `Promise.allSettled([sign(A, …, signatureA), sign(A, …, signatureB)])`, répété.
  - Vérifier : à chaque tour, exactement un événement `SIGNED` et son `signedAt` est celui de la ligne en base.
- [x] T13 — Une diffusion qui échoue ne fait pas échouer la signature.
  - Préparer : `stubBroadcastThatThrows()`, `spyOnLogError()` ; S1, A `PRESENT`, ticket valide.
  - Agir : `sign(A, S1.id, ticket, SIGNATURE, CLIENT, now)`.
  - Vérifier : le service renvoie l'émargement et la séance ; en base, `signed_at`, `signature`, `method = 'QR'` sont remplis ; `logger.error` appelé une fois.
- [x] T14 — Le scan transmet son heure `now` au signalement : le refus est diffusé avec cette heure.
  - Préparer : `stubBroadcast()` ; A marqué `ABSENT` ; `now = T0 + 5 s`.
  - Agir : `scan(A, S1.id, codeCourant, now)` (refus « non marqué présent »).
  - Vérifier : un seul `SCAN_REFUSED` avec `studentId = A.id`, `reason = 'NOT_MARKED_PRESENT'`, `refusedAt` = `now` ; ni `status`, ni `final_status`, ni `signed_at` modifiés.

### Service : `SeanceLiveService.getLiveState`

- [x] T15 — Les élèves sont les inscrits `ACTIVE` de la classe de la séance, triés par nom puis prénom.
  - Préparer : C1 avec trois inscrits `ACTIVE` (noms dans le désordre, deux noms identiques et prénoms différents), un `LEFT`, un `DONE` (tous deux avec une ligne d'émargement), un apprenant d'une autre classe ; une ligne signée sur S2 pour A.
  - Agir : `getLiveState(S1)`.
  - Vérifier : seuls les trois `ACTIVE`, dans l'ordre nom puis prénom, identique à celui de l'appel ; aucune donnée de S2 (A de S2 n'influence pas S1).
- [x] T16 — Un inscrit sans ligne d'émargement a `status`, `signedAt` et `method` nuls ; une ligne d'appel non signée a son `status` et `signedAt` nul.
  - Préparer : B sans ligne ; A `LATE` non signé ; une classe sans inscrit (cas limite).
  - Agir : `getLiveState(S1)`, puis sur la séance de la classe vide.
  - Vérifier : B = `{ status: null, signedAt: null, method: null }` ; A = `{ status: 'LATE', signedAt: null, method: null }` ; liste vide pour la classe vide, sans exception.
- [x] T17 — Une ligne signée donne `signedAt` en ISO et `method` ; chaque élève n'a que les clés `id`, `firstName`, `lastName`, `status`, `signedAt`, `method`.
  - Préparer : A signé via `markSigned` (`method = 'QR'`, signature, IP et user agent connus), B signé en `MANUAL`, `final_status` rempli sur A.
  - Agir : `getLiveState(S1)`.
  - Vérifier : A et B ont `signedAt` = valeur en base en ISO et la bonne `method` ; clés **exactes** ; le texte du résultat ne contient ni la signature, ni l'IP, ni le user agent, ni `finalStatus`, ni l'e-mail.

## Tests fonctionnels

Fichiers prévus : `api/tests/functional/seance_live/seance_live_show.spec.ts` (T18 à T22), `transmit_access.spec.ts` (T23 à T26), et ajouts à `api/tests/functional/scan/sign_store.spec.ts` (T27) et `scan_store.spec.ts` (T28). Connexion via `loginAs`, `withCsrfToken()` sauf T23 et T24. Un helper `getLive(client, seanceId, user?)` dans `roll_call_requests.ts`.

### GET `/api/seances/:id/live`

- [x] T18 — Nominal : F1 reçoit 200 `{ seance, students }` avec les clés exactes d'un `LiveStudent`.
  - Préparer : S1, A signé (`signedAt`, `method = 'QR'`), B `PRESENT` non signé, C `ABSENT`.
  - Agir : `GET /api/seances/S1/live` en F1.
  - Vérifier : 200 ; clés de la racine exactement `seance` et `students` ; `seance.id = S1.id` ; chaque élève a exactement `id`, `firstName`, `lastName`, `status`, `signedAt`, `method` ; A : `signedAt` ISO et `method = 'QR'` ; B et C : `signedAt` et `method` nuls ; statuts `PRESENT`, `PRESENT`, `ABSENT`.
- [x] T19 — R1 admin : l'admin lit la séance d'un formateur.
  - Préparer : S1 de F1.
  - Agir : `GET /live` en ADMIN.
  - Vérifier : 200, même forme que T18.
- [x] T20 — Droits : visiteur 401, apprenant inscrit 403, autre formateur 403, et rien n'est divulgué.
  - Préparer : `test.each` sur (aucune session, A inscrit en C1, F2).
  - Agir : `GET /live`.
  - Vérifier : 401 « Vous devez être connecté. » ; 403 « Accès refusé. » ; corps strictement `{ message }` (aucune liste d'élèves).
- [x] T21 — Séance inexistante : 404.
  - Préparer : F1 connecté.
  - Agir : `GET /api/seances/999999/live`.
  - Vérifier : 404.
- [x] T22 — Données personnelles : la réponse ne contient ni la signature, ni l'IP, ni le user agent, ni `finalStatus`, ni la donnée d'une autre séance ou d'un non-inscrit.
  - Préparer : A signé avec signature, IP et user agent reconnaissables ; `final_status` rempli ; S2 avec un apprenant signé (nom reconnaissable) ; un inscrit `LEFT` de C1.
  - Agir : `GET /live` en F1, texte brut de la réponse.
  - Vérifier : absence des valeurs reconnaissables et des clés `signature`, `ipAddress`, `userAgent`, `finalStatus`, `email` ; absence des noms de S2 et de l'inscrit `LEFT`.

### Routes `__transmit`

- [x] T23 — Sans session, `GET /__transmit/events`, `POST /__transmit/subscribe` et `POST /__transmit/unsubscribe` répondent 401.
  - Préparer : `test.each` sur les trois routes ; jeton CSRF valide pour les `POST` ; aucune session.
  - Agir : appeler la route.
  - Vérifier : 401 « Vous devez être connecté. », sans ouvrir de flux.
- [x] T24 — CSRF : `subscribe` et `unsubscribe` sans jeton ou avec un faux jeton répondent 403.
  - Préparer : F1 connecté via `TestBrowser`, flux factice créé pour son `uid`.
  - Agir : `POST /__transmit/subscribe` puis `/unsubscribe` avec `xsrfToken: null`, puis `'faux'`.
  - Vérifier : 403 « Jeton de sécurité invalide. Rechargez la page. » ; `getSubscribersFor('seances/<S1>')` ne contient pas l'`uid`.
- [x] T25 — Câblage : F1, formateur de S1, est abonné à `seances/<S1.id>`.
  - Préparer : flux factice pour un `uid` ; F1 connecté, jeton CSRF.
  - Agir : `POST /__transmit/subscribe` `{ uid, channel: 'seances/<S1.id>' }`.
  - Vérifier : 204 ; `transmit.getSubscribersFor('seances/<S1.id>')` contient l'`uid`.
- [x] T26 — Câblage : un apprenant inscrit dans la classe de S1 n'est pas abonné (400).
  - Préparer : flux factice pour un `uid` (sans lui, le 400 ne prouverait rien) ; A connecté.
  - Agir : `POST /__transmit/subscribe` sur `seances/<S1.id>`.
  - Vérifier : 400 ; `getSubscribersFor('seances/<S1.id>')` ne contient pas l'`uid`. Le détail des cas refusés (autre formateur, ids invalides) est en unitaire (T3, T4).

### Publication de bout en bout (vraie instance Transmit)

- [x] T27 — `POST /api/seances/:id/sign` publie un `SIGNED` sans changer la réponse.
  - Préparer : `listenToBroadcasts()` ; A `PRESENT`, scan puis ticket en session ; `freezeNowAt(T0 + 20 s)`.
  - Agir : `POST /api/seances/S1/sign` en A, puis `await setImmediate`.
  - Vérifier : réponse 200 identique à ESIGN-07 (clés `seance` et `emargement`) ; un seul événement sur `seances/<S1.id>` : `{ type: 'SIGNED', studentId: A.id, signedAt: <T0 + 20 s en ISO>, method: 'QR' }`, sans signature ni IP ni user agent.
- [x] T28 — `POST /api/scan` d'un apprenant marqué Absent répond 403 et publie un `SCAN_REFUSED`.
  - Préparer : `listenToBroadcasts()` ; A `ABSENT` ; `freezeNowAt(T0 + 5 s)`.
  - Agir : `POST /api/scan` en A avec le code courant, puis `await setImmediate`.
  - Vérifier : 403 avec le message d'ESIGN-07 ; un seul événement `{ type: 'SCAN_REFUSED', studentId: A.id, reason: 'NOT_MARKED_PRESENT', refusedAt: <T0 + 5 s en ISO> }` sur `seances/<S1.id>`.

## Tests front

Vitest + Testing Library, `mockFetch`, `setXsrfCookie`, `renderApp`, `json`, `pendingReply`, fixtures de `front/src/test/`, fausse classe `Transmit` (voir plus haut). Fixture `LiveState` : séance 1 « Développement web », `status: 'OPEN'`, 10:00-11:30 heure de Paris, salle « B204 », `rollCallValidatedAt` à 09:02 UTC (soit 10:02), 4 élèves : Alice `PRESENT` signée à 09:05 UTC (`method: 'QR'`), Bruno `LATE` non signé, Chloé `ABSENT`, David `EXCUSED`. Y = 2 (Présent ou Retard), X = 1.

Fichiers prévus : `front/src/api/seanceLive.test.ts` (modifié), `front/src/hooks/useSeanceLive.test.ts` (nouveau), `front/src/pages/formateur/seance/SeanceLivePage.test.tsx` (nouveau), `front/src/App.seanceLive.test.tsx` (un test ajouté), `RollCallPage.test.tsx` (deux tests modifiés).

### Couche API `api/seanceLive.ts`

- [x] T29 — `getSeanceLive` fait un `GET /api/seances/5/live` sans jeton CSRF, et une erreur remonte le message de l'API.
  - Préparer : `mockFetch` : 200 `LiveState`, puis 403 `{ message: 'Accès refusé.' }`.
  - Agir : `getSeanceLive(5)` deux fois.
  - Vérifier : méthode `GET`, URL exacte ; réponse renvoyée telle quelle ; `ApiError` avec « Accès refusé. » au second appel.
- [x] T30 — `subscribeToSeanceLive` crée le client sur l'origine courante, s'abonne à `seances/5` et relaie les événements et l'abonnement.
  - Préparer : fausse classe `Transmit`, handlers `vi.fn`.
  - Agir : `subscribeToSeanceLive(5, handlers)` ; `options.onSubscription('seances/5')` ; `options.onSubscription('seances/9')` ; envoyer un événement `SIGNED` sur le canal.
  - Vérifier : `baseUrl = window.location.origin` ; `subscription('seances/5')` appelé et `create()` appelé ; `onSubscribed` appelé pour `seances/5` seulement ; `onEvent` appelé avec l'événement reçu.
- [x] T31 — Refus d'abonnement, tentatives de reconnexion et échec définitif sont relayés.
  - Préparer : comme T30.
  - Agir : `options.onSubscribeFailed(new Response(null, { status: 403 }))`, `options.onReconnectAttempt(1)`, `options.onReconnectFailed()`.
  - Vérifier : `onDenied`, `onConnectionChange` (reconnexion en cours) et `onConnectionLost` appelés une fois chacun.
- [x] T32 — La fonction de nettoyage désabonne et ferme le flux, une seule fois.
  - Préparer : abonnement de T30.
  - Agir : appeler la fonction de nettoyage deux fois.
  - Vérifier : `subscription.delete` et `close` appelés chacun une fois ; plus aucun handler appelé si un événement arrive ensuite.

### Fonctions pures et hook `useSeanceLive.ts`

- [x] T33 — `applyLiveEvent` avec `SIGNED` : la ligne de l'apprenant reçoit `signedAt` et `method`, les autres lignes sont inchangées.
  - Préparer : `LiveState` ; événement `{ type: 'SIGNED', studentId: Bruno.id, signedAt, method: 'QR' }`.
  - Agir : `applyLiveEvent(state, event)`.
  - Vérifier : Bruno signé, Alice et les autres identiques ; l'état d'origine n'est pas modifié ; un `studentId` inconnu laisse l'état inchangé.
- [x] T34 — `applyLiveEvent` avec `SCAN_REFUSED` pour un inscrit : le refus est gardé (le dernier par apprenant), et une signature ultérieure le remplace.
  - Préparer : deux refus pour Chloé (10:16 puis 10:18) ; puis un `SIGNED` pour Chloé.
  - Agir : appliquer les trois événements dans l'ordre.
  - Vérifier : après les refus, un seul refus pour Chloé, celui de 10:18 ; après le `SIGNED`, plus de refus pour Chloé et sa ligne est signée.
- [x] T35 — `applyLiveEvent` avec `SCAN_REFUSED` pour un apprenant absent du tableau : le refus va dans `unknownRefusals`.
  - Préparer : événement avec `studentId` qui n'est pas dans `students`.
  - Agir : `applyLiveEvent`.
  - Vérifier : une entrée dans `unknownRefusals` (motif et heure), aucune ligne modifiée, aucun nom.
- [x] T36 — R4 formateur : `countSignatures` compte les lignes Présent ou Retard signées sur les lignes Présent ou Retard.
  - Préparer : `LiveState` de la fixture ; puis une liste sans Présent ni Retard ; puis une ligne `ABSENT` avec `signedAt` (cas incohérent).
  - Agir : `countSignatures(students)`.
  - Vérifier : `{ signed: 1, total: 2 }` ; `{ signed: 0, total: 0 }` sans division ni exception ; la ligne `ABSENT` signée n'est comptée ni au total ni aux signés.
- [x] T37 — Chargement : le hook s'abonne, puis charge l'état une seule fois quand l'abonnement est confirmé.
  - Préparer : fausse classe `Transmit`, `GET /live` en attente (`pendingReply`).
  - Agir : monter le hook ; déclencher `onSubscription('seances/1')` ; résoudre la réponse.
  - Vérifier : `isLoading` vrai puis faux ; `live` = état de l'API ; un seul `GET /api/seances/1/live`.
- [x] T38 — Un événement `SIGNED` est appliqué sans nouvelle requête.
  - Préparer : hook chargé.
  - Agir : envoyer un `SIGNED` pour Bruno.
  - Vérifier : Bruno signé dans `live` ; toujours un seul `GET /live` en tout.
- [x] T39 — Reconnexion : chaque nouvel abonnement recharge l'état, et les refus déjà reçus restent.
  - Préparer : hook chargé ; un `SCAN_REFUSED` reçu pour Chloé ; seconde réponse `GET /live` où Bruno a signé pendant la coupure.
  - Agir : déclencher `onSubscription('seances/1')` une seconde fois.
  - Vérifier : second `GET /live` ; Bruno signé ; le refus de Chloé est toujours dans `refusals`.
- [x] T40 — Un événement reçu pendant un rechargement est réappliqué par-dessus la réponse.
  - Préparer : hook chargé ; second `GET /live` en attente (`pendingReply`) avec un état où Bruno n'a pas signé.
  - Agir : déclencher la réabonnement ; envoyer un `SIGNED` de Bruno **avant** la réponse ; résoudre la réponse.
  - Vérifier : Bruno apparaît signé (la réponse plus ancienne n'écrase pas l'événement) ; un `SCAN_REFUSED` reçu dans la même fenêtre est aussi conservé.
- [x] T41 — Démontage : le hook se désabonne, ferme le flux et ne met plus rien à jour ; en StrictMode un seul flux reste actif.
  - Préparer : hook monté dans `<StrictMode>` ; une réponse `GET /live` en attente.
  - Agir : démonter ; résoudre la réponse ; envoyer un événement.
  - Vérifier : `delete` et `close` appelés pour chaque flux créé, aucun flux resté ouvert à la fin ; aucun avertissement React de mise à jour après démontage.
- [x] T42 — Abonnement refusé : le hook expose l'erreur d'accès et aucune liste.
  - Préparer : fausse classe `Transmit`.
  - Agir : déclencher `onSubscribeFailed`.
  - Vérifier : `error` = accès refusé au suivi ; `live` nul ; pas de `GET /live`.
- [x] T43 — `GET /live` répond 403 : le hook expose le message de l'API et aucune liste.
  - Préparer : `GET /live` → 403 `{ message: 'Accès refusé.' }`.
  - Agir : abonnement confirmé.
  - Vérifier : `error` = « Accès refusé. » ; `live` nul ; `isLoading` faux.
- [x] T44 — Connexion : `connection` passe à « reconnexion » puis « perdue », et `retry` recrée le flux et recharge l'état.
  - Préparer : hook chargé.
  - Agir : `onReconnectAttempt(1)` ; `onReconnectFailed()` ; appeler `retry()` ; confirmer le nouvel abonnement.
  - Vérifier : états attendus dans l'ordre ; l'ancien flux est fermé ; une seconde instance de `Transmit` existe ; nouveau `GET /live` ; `connection` revient à « connecté ».

### Page `SeanceLivePage` (maquette 2.3)

Route `/formateur/seances/1/suivi` rendue par `renderApp`, formateur connecté. `LiveSignatureTable` et `LiveSignatureBadge` sont testés ici.

- [x] T45 — La page reprend la maquette 2.3 : en-tête, pastille, ligne « date · horaire · salle » et carte QR.
  - Préparer : `LiveState` ; `GET /qr/current` (ESIGN-06) ; temps figé.
  - Agir : ouvrir la page, confirmer l'abonnement.
  - Vérifier : titre de la séance ; pastille « Étape 2 sur 2 · appel validé à 10:02 » (heure de Paris) ; « jeudi 17 décembre 2026 · 10:00 – 11:30 · B204 » ; carte QR : titre, texte d'aide, QR encodant origine + chemin de scan, compte à rebours, « Valide jusqu'à … » ; en-tête formateur du layout présent.
- [x] T46 — Écarts assumés avec la maquette : bandeau d'information réécrit, pas de distance, pas de « Prolonger », pas de « Clôturer », lien « Corriger l'appel ».
  - Préparer : page chargée.
  - Agir : lire la page.
  - Vérifier : bandeau « Un apprenant marqué absent qui scanne le QR est refusé et signalé ici. S'il est bien en salle, corrigez l'appel. » ; aucun texte contenant « m de la salle » ; aucun bouton « Prolonger » ni « Clôturer la séance » ; lien « ← Corriger l'appel » vers `/formateur/seances/1/appel`.
- [x] T47 — Compteur « X / Y présents ont signé » et barre proportionnelle.
  - Préparer : fixture (1 sur 2) ; second état 0 sur 0 (aucun Présent ni Retard).
  - Agir : ouvrir la page.
  - Vérifier : « 1 / 2 présents ont signé » et barre à 50 % (rôle `progressbar`, valeur 1 sur 2) ; « 0 / 0 » avec barre à 0 sans erreur.
- [x] T48 — Le tableau liste Apprenant / Appel / Signature, avec le bon badge par ligne.
  - Préparer : fixture.
  - Agir : ouvrir la page.
  - Vérifier : colonnes « Apprenant », « Appel », « Signature » ; ordre des lignes de l'API ; avatars (initiales) ; Appel : « Présent », « Retard », « Absent », « Excusé » ; Signature : Alice « Signé à 10:05 » (vert), Bruno « En attente » (gris), Chloé et David « Non concerné ».
- [x] T49 — R4 formateur : un événement `SIGNED` met à jour la ligne et le compteur sans recharger.
  - Préparer : page chargée, un seul `GET /live` fait.
  - Agir : envoyer un `SIGNED` pour Bruno à 09:12 UTC.
  - Vérifier : « Signé à 10:12 » sur sa ligne ; compteur « 2 / 2 présents ont signé » ; toujours un seul `GET /live`.
- [x] T50 — R4 formateur : un `SCAN_REFUSED` pour un inscrit affiche « Scan refusé à HH:MM » en rouge, et une signature ultérieure remplace ce badge.
  - Préparer : page chargée.
  - Agir : `SCAN_REFUSED` pour Chloé (`NOT_MARKED_PRESENT`, 09:16 UTC) ; puis, après avoir corrigé l'appel et rechargé via une réabonnement, `SIGNED` pour Chloé.
  - Vérifier : « Scan refusé à 10:16 » sur la ligne de Chloé, la ligne et le compteur ne changent pas ; après le `SIGNED`, « Signé à … » et plus de « Scan refusé » pour elle.
- [x] T51 — Un refus `NOT_ENROLLED` affiche une alerte sans nom au-dessus du tableau.
  - Préparer : page chargée.
  - Agir : `SCAN_REFUSED` `NOT_ENROLLED` avec un `studentId` absent du tableau, 09:16 UTC.
  - Vérifier : alerte « Scan refusé à 10:16 : un apprenant non inscrit dans cette classe a tenté de signer. » ; aucun nom, aucune ligne ajoutée ou modifiée ; la liste des inscrits reste identique.
- [x] T52 — Accès refusé : message dédié, aucune liste.
  - Préparer : `test.each` : abonnement refusé (`onSubscribeFailed`) ; `GET /live` 403 `{ message: 'Accès refusé.' }`.
  - Agir : ouvrir la page.
  - Vérifier : « Vous n'avez pas accès au suivi de cette séance. » dans le premier cas, « Accès refusé. » dans le second ; aucun tableau, aucun nom d'apprenant.
- [x] T53 — Connexion perdue : bandeau « Connexion perdue : reconnexion en cours… », puis « Connexion perdue. » avec « Réessayer ».
  - Préparer : page chargée.
  - Agir : `onReconnectAttempt(1)` ; `onReconnectFailed()` ; cliquer « Réessayer ».
  - Vérifier : les deux messages dans l'ordre ; après le clic, une nouvelle connexion est créée et la page se recharge ; le message disparaît à la confirmation de l'abonnement.
- [x] T54 — « Plein écran » met seulement la carte QR en plein écran ; sans l'API Fullscreen, le bouton n'est pas proposé.
  - Préparer : `requestFullscreen` simulé sur `HTMLElement.prototype` (`vi.fn`) ; page chargée ; puis cas sans l'API.
  - Agir : cliquer « Plein écran ».
  - Vérifier : `requestFullscreen` appelé une fois, avec un élément qui **contient le titre de la carte QR** et **ne contient ni le tableau ni aucun nom d'apprenant** ; sans l'API, pas de bouton « Plein écran ».
- [x] T55 — La route `/formateur/seances/:id/suivi` est dans le layout formateur ; un apprenant et un visiteur n'y accèdent pas.
  - Préparer : `App.seanceLive.test.tsx`, pages simulées comme dans ses tests existants ; `test.each` : formateur, apprenant, visiteur.
  - Agir : `renderApp('/formateur/seances/1/suivi')`.
  - Vérifier : le formateur voit la page dans son layout ; l'apprenant est renvoyé vers son accueil ; le visiteur vers `/login?redirect=…`. (Le détail de `RequireRole` reste au socle.)

### Page d'appel (tests existants modifiés)

- [x] T56 — Modification de T56 existant : juste après la confirmation, le formateur arrive sur `/formateur/seances/1/suivi` (et non plus `/qr`), sans recharger.
  - Préparer : test existant `RollCallPage.test.tsx` (`expectQrPage` devient `expectSuiviPage`, qui attend la page de suivi).
  - Agir : valider l'appel.
  - Vérifier : chemin courant `/formateur/seances/1/suivi` ; aucune écriture supplémentaire.
- [x] T57 — Modification de T55 existant (ligne 490) : appel déjà validé, le lien « Afficher le QR » mène à `/formateur/seances/1/suivi`.
  - Préparer : test existant.
  - Agir : ouvrir la page d'un appel validé.
  - Vérifier : `href="/formateur/seances/1/suivi"`. (La page `/qr` d'ESIGN-06 n'est pas modifiée : ses tests restent verts.)

## Hors périmètre

- Bornes de `isCurrent`, compte désactivé, matcher d'id numérique, rendu des exceptions, policy `view` sur séance clôturée : socle (U13, `auth_session`, `errors`). On ne teste que l'usage par les nouvelles routes.
- Les 6 vérifications du scan, le ticket, le verrou de signature : ESIGN-07. Ici, seule la diffusion qui suit est testée.
- `GET /api/seances/:id/roll-call` : contrat d'ESIGN-05 inchangé, son test existant (`roll_call_show.spec.ts`) n'est pas modifié.
- `react/no-danger`, absence de `fetch` hors `front/src/api/` : lint et revue, pas de test qui lit les sources.
- Chaque motif de refus 3 à 5 via HTTP : un seul représentatif (T28) ; les quatre motifs sont couverts par T8.
- Annulation (rollback) réelle de la transaction par une erreur SQL en cours d'écriture : le cas « ligne déjà signée » (T11, T12) montre qu'aucun événement n'est publié pour une signature qui n'est pas commitée ; provoquer une erreur SQL artificielle ne vaut pas sa fragilité.
- Ping, gzip et coupure du proxy sur le flux SSE, service worker : ESIGN-16 et ESIGN-18 ; vérifiés à la démo (flux ouvert pendant que les autres requêtes de la page répondent, étape 8 du plan).
- Réception réelle d'un événement par un vrai `EventSource` (réseau) : démo à deux navigateurs, étape 8 du plan. Le client Transmit est simulé côté front.
- Un flux SSE déjà ouvert reste abonné après une déconnexion ou une désactivation : risque accepté dans le plan.
- Persistance des refus après F5 : décision du plan (événement temps réel seulement).
- Disposition précise, couleurs, `touch-action` et rendu du plein écran réel : démo et QA (jsdom n'a ni CSS calculé ni plein écran).

## Points à arbitrer

1. **Espion de diffusion** : le plan évoque `transmit.on('broadcast', …)` (asynchrone, `setImmediate`). Ce document le garde pour les deux tests de bout en bout (T27, T28) et utilise un **remplacement synchrone de `transmit.broadcast`** pour les tests unitaires (plus fiable pour les « aucun événement »). À confirmer.
2. **Test « après commit » (T10)** : la lecture sur une autre connexion lancée au moment de la diffusion est un test « sensible » (il échoue si la publication est dans la transaction, mais peut passer par chance si le commit arrive avant la lecture). T11 et T12 verrouillent le reste. Une alternative est un test qui lit l'ordre des appels, mais elle exigerait d'espionner `db.transaction`. À confirmer que T10 suffit.
3. **Flux factice pour T24 à T26** : `transmit.createStream` avec requête et réponse Node factices est le seul moyen d'avoir un 204 (sans flux, 400 dans tous les cas). Si le test-developer le trouve trop fragile, T25 et T26 peuvent descendre en unitaire sur `transmit.subscribe({ uid, channel, context })` avec un contexte contenant `auth.user`, sans perdre T23 et T24.
4. **Fichiers d'aide front** : décision du coordinateur, `fakeTransmit.ts` et `liveStateFixture.ts` restent dans `front/src/hooks/` (pas dans le dossier partagé `front/src/test/`).
5. **Test d'id non numérique** sur `/live` (404) : volontairement non retesté (matcher d'id du socle).
6. **Nom des états** du hook (`connection`, `error`) : T42 à T44 emploient les termes du plan (« reconnexion en cours », « perdue ») ; les valeurs exactes sont au choix du feature-developer, les tests se règlent dessus.
7. **Timeout de la double réponse** (réponse `GET /live` obsolète qui arrive après une plus récente) : non testé séparément, T40 et T41 couvrent les cas listés dans la demande ; à ajouter si le feature-developer garde un compteur de requêtes distinct.

## Contrôle final

- Chaque critère d'acceptation est couvert par au moins un test (tableau de couverture) ; seuls « QR invalide ou déjà signé : rien publié » et « séance clôturée lisible » renvoient à des tests existants (ESIGN-07 T11 et T16, socle U13), conformément à la consigne de ne pas retester.
- Chaque rôle a au moins un test de droits sur les nouvelles routes : `GET /live` : formateur propriétaire (T18), ADMIN (T19), APPRENANT inscrit, autre formateur et non connecté (T20) ; canal `seances/:id` : formateur propriétaire et ADMIN (T2), autre formateur, apprenant (T3), apprenant par la route (T26), non connecté (T23). Front : formateur (T45 à T55), apprenant et visiteur (T55).
- Chaque règle métier a au moins un cas d'erreur : droits (T3, T4, T20, T26, T52) ; publication après commit et jamais en cas d'échec (T10, T11, T12) ; diffusion qui échoue (T7, T13) ; liste blanche des champs (T5, T6, T17, T22) ; refus 3 à 5 (T8, T14, T28) ; canal exact (T1, T5, T6) ; état complet (T15 à T17) ; reconnexion et coupure (T39, T40, T44, T53).
- Doublons et concurrence : double signature simultanée, un seul événement (T12) ; événement et rechargement simultanés (T40) ; double montage StrictMode (T41).
- Non-régression : `roll_call_show.spec.ts`, ESIGN-07 T7 (`warn`), `QrPage.test.tsx` passent sans modification ; seuls deux tests de `RollCallPage.test.tsx` changent (T56, T57).

Nombre de tests par niveau : unitaires 17 (T1 à T17), fonctionnels 11 (T18 à T28), front 29 (T29 à T57, dont 2 modifications de tests existants). Total : 57 (55 nouveaux, 2 modifiés).

## Notes du test-developer

Les 57 tests sont codés (état rouge : la feature n'existe pas). Écarts et choix par rapport à l'énoncé :

- **Fichier d'aide API** `api/tests/unit/seance_live/live_fixtures.ts` : `stubBroadcast` (avec un rappel optionnel pour T10), `stubBroadcastThatThrows`, `listenToBroadcasts` (vrai `transmit.on('broadcast')`, T27 et T28), `spyOnLogError`, `createFakeStream`.
- **T24 à T26 (arbitrage 3)** : le flux factice (`transmit.createStream` avec une réponse `PassThrough`) a été vérifié et fonctionne (abonnement accepté, 400 pour un `uid` inconnu, flux retiré à la fermeture). Le repli en unitaire n'est donc pas appliqué.
- **Jeux de données** : Japa ne type pas `.with()` (erreur `tsc`). Les cas multiples (T4, T5, T8, T11, T20, T23) sont donc générés par un `forEach` qui crée un test par valeur, avec la valeur dans le titre.
- **Forme de `getLiveState`** : le test suppose `{ seance, students }` (comme `getRollCall`), pas un simple tableau.
- **T5, T10, T27 (dates)** : les instants sont comparés en millisecondes (`isoToMillis`), pas en chaîne, pour ne pas dépendre du fuseau de l'ISO produit. Seul T6 compare la chaîne exacte (`DateTime.utc` donne `...Z`).
- **T11 « déjà signé »** : la première signature est faite avec la diffusion simulée ; le test compare le nombre d'événements avant et après la seconde.
- **Front, aide** : `front/src/hooks/fakeTransmit.ts` (faux client) et `front/src/hooks/liveStateFixture.ts` (état `LiveState` de l'énoncé), à côté du hook, rien dans `front/src/test/`.
- **Front, types attendus** (à créer dans `api/seanceLive.ts` et `hooks/useSeanceLive.ts`) : `SeanceLive = { seance, students: LiveStudent[] }`, `SeanceLiveEvent`, `getSeanceLive`, `subscribeToSeanceLive(id, { onEvent, onSubscribed, onDenied, onConnectionChange, onConnectionLost })`. Hook : `{ live, refusals: Map<studentId, { reason, refusedAt }>, unknownRefusals: { reason, refusedAt }[], connection: 'connected' | 'reconnecting' | 'lost', error: string | null, isLoading, retry }`. `applyLiveEvent(state, event)` prend et renvoie `{ live, refusals, unknownRefusals }`. `error` contient directement le message affiché.
- **Page** : la carte QR est repérée par un titre de niveau 2 contenant « QR » (le texte exact vient de la maquette, non lisible ici). Les couleurs des badges ne sont pas testées (jsdom n'a pas de CSS).
- **T55** : la page `SeanceLivePage` est simulée (`vi.mock`) et non la route, pour que le test échoue tant que la route n'existe pas. Un apprenant voit « Accès refusé. » (comportement réel de `RequireRole`) et non une redirection vers son accueil.
- **T56 et T57** : tests existants renommés (`expectQrPage` devient `expectSuiviPage`, qui lit le chemin du router) ; l'ancien T55 s'intitule « T57 (ex-T55) ». `RollCallPage.test.tsx` simule désormais `@adonisjs/transmit-client`, car la page de suivi s'ouvre après la validation.
- **Rouges déjà verts** : T11 (6 cas) et T21 passent avant la feature (rien n'est publié, la route n'existe pas donc 404). Ils ne prennent leur sens qu'une fois la feature écrite.
- **Hors ticket, déjà rouges avant** : `RollCallPage` T86, `App.test` F21/F22, `LoginPage` F25, `ScanPage` T57d, `PlanningPage` T1 à T3 (front), et 5 tests `admin_seances` et `planning` (API). Cause : cette branche n'a pas les corrections de dates de `develop` (`formatDate` court, fonctions de dates absentes). T45 attend « jeudi 17 décembre 2026 » : il faudra une fonction de date longue.

## Ajout : vignette de signature

Tests ajoutés avec la route `GET /api/seances/:id/signatures/:studentId` (décision de 01-plan.md, fin du fichier). Total du ticket : 57 + 11 = 68 tests.

### API fonctionnel (`api/tests/functional/seance_live/seance_live_signature.spec.ts`)

Scénario : S1 de F1, A a signé, B est présent sans signature ; S2 d'une autre classe où X a signé.

- [x] T58 — le formateur de la séance reçoit 200 `{ signature }` (data URL) avec la clé exacte.
- [x] T59 — R1 admin : l'admin reçoit 200.
- [x] T60 — R12 formateur : un autre formateur reçoit 403.
- [x] T61 — R1 apprenant : un apprenant, même le signataire, reçoit 403.
- [x] T62 — 404 pour un apprenant non signé et pour un apprenant signé dans une autre séance (sa signature n'apparaît jamais).
- [x] T63 — sans session : 401.

### Front, à travers la page (`SeanceLivePage.test.tsx`, bloc « vignette de signature »)

- [x] T64 — une ligne signée au chargement affiche la vignette (`alt` « Signature de Alice Adam »).
- [x] T65 — la vignette est chargée après un événement `SIGNED`.
- [x] T66 — aucune requête de signature pour une ligne non signée ; la carte QR (plein écran) ne contient aucune signature.
- [x] T67 — un échec de chargement laisse « Signé à HH:MM » et le reste de la page.
- [x] T68 — une image qui n'est pas un PNG en data URL n'est jamais affichée.
