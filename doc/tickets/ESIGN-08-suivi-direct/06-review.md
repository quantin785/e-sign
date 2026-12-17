```text
Ticket : ESIGN-08
Zone : A
Agent : code-reviewer
Outil : Claude Code
Date : 2026-12-17
```

# Review — ESIGN-08-suivi-direct

Diff relu : changements non commités du worktree `feat/ESIGN-08-suivi-direct` (base `f39d46f`, ESIGN-07), fichiers non suivis compris. `05-qa.md` n'existait pas encore au moment de la relecture (QA en parallèle).

Contrôles relancés (Node 24) : API `npm run lint` OK, `npm run typecheck` OK, `node ace test` **296/296**. Front `npm run lint` OK, `npm run build` OK, Vitest **240/240**.

## Verdict : ✅ Approuvé

Aucun point bloquant. Deux améliorations importantes sont conseillées (robustesse du hook face aux erreurs d'abonnement). Elles peuvent être faites dans ce ticket ou notées pour ESIGN-09.

## Points bloquants

Aucun.

## Améliorations conseillées

### Important

- `front/src/api/seanceLive.ts:194` et `front/src/hooks/useSeanceLive.ts:117` : tout échec de `POST /__transmit/subscribe` est traité comme un refus d'accès. Le client Transmit appelle `onSubscribeFailed` pour **toute** réponse non 2xx (vérifié dans `node_modules/@adonisjs/transmit-client/build/index.js:136`) : 400 (refus du canal), mais aussi 401 (session expirée), 403 (jeton CSRF périmé) ou 500. Le cas se produit surtout au réabonnement après une coupure : la page affiche alors « Vous n'avez pas accès au suivi de cette séance. », masque la liste et ne propose aucun « Réessayer ». Le formateur doit recharger la page (F5) en pleine séance. → Transmettre le statut et ne traiter que 400 comme un refus :
  ```ts
  onSubscribeFailed: (response) => {
    if (isClosed) return
    if (response.status === 400) handlers.onDenied()
    else handlers.onConnectionLost() // bandeau « Connexion perdue. » + « Réessayer »
  },
  ```
  Ajouter un cas au test T31 (une réponse 500 donne `onConnectionLost`, pas `onDenied`). Pour 401, la rotation du QR (`useRotatingQr`) redirige déjà vers `/login` au plus tard au bout de 30 s, ce qui couvre le parcours 6g.
- `front/src/api/seanceLive.ts:209-211` : le `.catch(() => handlers.onConnectionLost())` ne s'exécute jamais. `Subscription.forceCreate()` du client avale déjà les erreurs réseau (`catch (error) {}`), donc `create()` ne rejette jamais. C'est du code mort qui fait croire à un cas géré. Conséquence : si le `POST subscribe` échoue sur le réseau au premier chargement, ni `onSubscribed` ni `onDenied` n'arrivent, et la page reste sur l'indicateur de chargement. → Supprimer le `.catch` (garder `void subscription.create()`), et noter la limite dans le JSDoc, ou ajouter un délai de garde dans le hook (passer à `'lost'` si aucun abonnement n'est confirmé au bout de N secondes). La correction précédente (500 → `onConnectionLost`) couvre déjà les erreurs HTTP.

### Mineur

- `front/src/hooks/useSeanceLive.ts:79` : un événement reçu **avant** la première confirmation d'abonnement (le serveur abonne l'uid, puis la réponse HTTP arrive au client) tombe dans `receive` avec `bufferedEvents === null` et `view === null` : il est perdu. Un `SIGNED` est rattrapé par le `GET /live` qui suit (publié après commit). Un `SCAN_REFUSED`, qui n'est pas en base, est perdu, mais la fenêtre ne dure que quelques millisecondes. → Initialiser `let bufferedEvents: SeanceLiveEvent[] | null = []` : les événements sont gardés jusqu'au premier rechargement. Le commentaire de la ligne 78 serait à adapter.
- `front/src/hooks/useSeanceLive.ts:69-145` : le hook fait environ 75 lignes, dont 50 pour le `useEffect` (4 fonctions imbriquées). Il reste lisible grâce au commentaire d'en-tête, mais il dépasse la limite d'environ 30 lignes de la skill. → Sortir le calcul de `reload` (fusion réponse + refus gardés + événements en attente) dans une fonction pure, par exemple `mergeReloadedState(previous, live, seanceId, events)`, testable comme `applyLiveEvent`.
- `front/src/hooks/useSeanceLive.ts` : aucun test ne couvre la réponse obsolète (deux rechargements rapprochés dont le premier répond en dernier), alors que le compteur `latestRequest` existe pour ça. → Un test : deux `onSubscription`, la première promesse `GET /live` est résolue après la seconde, l'état affiché est celui de la seconde.
- `front/src/hooks/useSeanceLive.ts:72` : `connection` n'est pas remis à `'connected'` quand `seanceId` change (navigation directe d'un suivi à un autre). → `setConnection('connected')` au début de l'effet, ou garder `seanceId` dans l'état comme pour `failure`.
- `front/src/components/seance/LiveSignatureBadge.tsx:16` et `front/src/hooks/useSeanceLive.ts:9` : la règle « Présent ou Retard » est écrite deux fois (`SIGNABLE_STATUSES` et `status === 'PRESENT' || status === 'LATE'`). → Exporter un `isSignableStatus(status)` depuis le hook et l'utiliser aux deux endroits.
- `api/app/services/seance_live/seance_live_service.ts:68-73` : `compareByName` est une copie exacte de celle de `roll_call_service.ts:676`. → L'exporter depuis `roll_call_service.ts` (comme `activeEnrollments`) avec un type générique `{ firstName: string; lastName: string }` et la réutiliser : le tri « comme l'appel » reste ainsi garanti par le code et non par une copie.
- `front/src/components/seance/LiveSignatureBadge.tsx:22` : `tone: string` accepte n'importe quelle valeur. → `tone: 'signed' | 'refused' | 'waiting' | 'none'`.
- `front/src/components/seance/seance.css` (`.live-table__signature`) : `display: flex` est posé directement sur un `<td>`. La cellule perd son comportement de cellule de tableau (alignement vertical, hauteur de ligne, bordures). Sur ordinateur, la colonne Signature peut se décaler du reste de la ligne quand une vignette est présente. → Mettre la vignette et le badge dans un `<div className="live-table__signature">` à l'intérieur du `<td>`.
- `front/src/hooks/fakeTransmit.ts` et `front/src/hooks/liveStateFixture.ts` : ce sont des aides de test, rangées dans `hooks/` à côté du code de production, alors que `02-tests.md` prévoyait `front/src/test/` (où vivent déjà `fixtures.ts` et `renderApp.tsx`). → Les déplacer dans `front/src/test/`.
- `front/src/hooks/useSignatureImages.ts:16-28` : au chargement, une requête part pour chaque ligne signée (30 requêtes en parallèle pour une classe complète). C'est acceptable pour le MVP, mais à garder en tête si les classes grossissent. Un échec n'est jamais retenté, même après une reconnexion : c'est conforme au plan, à documenter dans le JSDoc (« pas de nouvelle tentative avant un rechargement de la page »).
- `plan.md:370` : la ligne de journal indique « QA et review à faire ». → À mettre à jour en fin de ticket.

## Vérification des points d'attention

- **Routes `/__transmit/*`** : `transmit.registerRoutes((route) => route.use(middleware.auth()))` s'applique aux trois routes (vérifié dans `@adonisjs/transmit/build/src/transmit.js:19-27`). `subscribe` et `unsubscribe` sont des POST protégés par Shield, sans exception ajoutée. Testé (T23, T24).
- **Autorisation du canal** : `canFollowSeance` refuse un utilisateur absent, un identifiant hors `^[1-9]\d*$` et une séance inexistante, puis délègue à `SeancePolicy.view` (formateur de la séance ou admin, apprenant exclu). Une exception dans le callback donne `false` (`verifyAccess` de Transmit l'attrape). Un autre nom de canal (`seances/1/x`, `foo`) n'est pas protégé, mais la diffusion se fait par **égalité exacte** du nom (`Storage.findByChannel`), et on ne publie que sur `seanceChannel(id)`. S'abonner ailleurs ne donne donc rien. Le risque lié à l'uid choisi par le client est documenté dans `start/transmit.ts` : l'autorisation porte sur celui qui demande l'abonnement, et ouvrir un flux avec l'uid d'un autre ne récupère pas ses abonnements.
- **Publication** : `publishSignature` est appelée après la fin de `db.transaction` (`scan_service.ts:118`), ce que T10 démontre par une lecture sur une autre connexion. `transmit.broadcast` est synchrone (le bus est `null`, l'émission Emittery est en `void`) : le `try/catch` de `publish` attrape bien une erreur, et la signature reste en 201 (T13). Les événements sont construits champ par champ (liste blanche, T5 et T6), et aucune image ni donnée personnelle n'y figure.
- **`GET /api/seances/:id/signatures/:studentId`** : `findSeanceWithRelations` (404), puis `authorize('view')`, puis une requête filtrée sur `seance_id` **et** `user_id`, avec `signed_at`/`signature` non nuls (`firstOrFail`, 404). Le matcher `number` s'applique aux deux paramètres. Pas d'IDOR, pas de fuite entre séances (T62), et un apprenant est refusé même pour sa propre signature (T61). Le front n'affiche que `data:image/png;base64,` (T68), sans `dangerouslySetInnerHTML`. `GET /live` et les événements ne contiennent aucune image.
- **Hook** : la réponse obsolète est ignorée (`latestRequest`), les événements reçus pendant un rechargement sont rejoués (T40), et au démontage le hook se désabonne, ferme le client et ignore tout événement tardif (T41, y compris en StrictMode). Voir les remarques plus haut pour les erreurs d'abonnement.
- **Périmètre** : hors zone A, seule la ligne `() => import('#start/transmit')` de `adonisrc.ts` change. Les autres fichiers modifiés sont dans la zone A ou correspondent à la section de Dev A de `plan.md`. `config/transmit.ts`, `start/kernel.ts`, `App.tsx` et `vite.config.ts` ne changent pas.
- **CSS** : seulement des variables existantes pour les couleurs et les espacements, et les mêmes conventions que le reste du fichier (`1px` de bordure, `999px` pour les pilules). Le tableau s'empile sous 720 px. Les deux colonnes de la page s'affichent à partir de 1024 px.

## Points positifs

- La sécurité Transmit est réfléchie et expliquée en tête de `start/transmit.ts` : canal public par défaut, choix d'un seul nom de canal, risque lié à l'uid assumé.
- Les droits ne sont pas dupliqués : l'abonnement réutilise `SeancePolicy.view`, la même règle que `GET /live` et la vignette.
- Une panne SSE ne peut pas casser une signature : la publication se fait après le commit et l'erreur est journalisée sans donnée personnelle.
- `applyLiveEvent` et `countSignatures` sont des fonctions pures, faciles à tester et à expliquer.
- Le plein écran ne concerne que la carte QR : la liste des noms n'est jamais projetée.
- Les tests suivent le plan sans doublon : l'accès au canal est testé en unitaire, et le câblage HTTP vérifie seulement 401, CSRF, un abonnement accepté et un refusé. Les titres citent les règles.

## Verdict : ✅ Approuvé (corrections « important » conseillées avant la fusion si le temps le permet)

## Corrections

| Point | Correction |
|---|---|
| Important 1 : tout échec d'abonnement traité comme un refus | Seul un 400 appelle `onDenied` ; 401, 403, 5xx et réseau appellent `onConnectionLost` (« Réessayer »). Test T31 mis à jour, T31b ajouté (401, 403, 500). |
| Important 2 : `.catch` mort sur `subscription.create()` | Supprimé (`void subscription.create()`), limite notée en commentaire ; délai de garde de 10 s dans le hook. |
| Mineur : événement avant la première réponse perdu | `bufferedEvents` initialisé à `[]` (test T49). |
| Mineur : hook trop long | Fusion extraite dans `mergeReloadedState` (fonction pure, test T51). |
| Mineur : réponse obsolète non testée | Test T48. |
| Mineur : `connection` non remise à zéro | Gardée avec l'id de séance (test T50). |
| Mineur : règle « Présent ou Retard » en double | `isSignableStatus` exportée par le hook, utilisée par `countSignatures` et `LiveSignatureBadge`. |
| Mineur : `compareByName` en double | Exportée de `roll_call_service.ts` (type générique), réutilisée par `seance_live_service.ts`. |
| Mineur : `tone: string` | Union `'signed' \| 'refused' \| 'waiting' \| 'none'`. |
| Mineur : `display: flex` sur un `<td>` | `<div className="live-table__signature">` dans la cellule. |
| Mineur : aides de test dans `hooks/` | Conservées dans `front/src/hooks/` (décision du coordinateur) ; `02-tests.md` corrigé. |
| Mineur : JSDoc de `useSignatureImages` | Une requête par ligne signée, échec non retenté (limite assumée). |
| Mineur : journal de `plan.md` | « QA 🔁 puis corrigée, review ✅ ». |
