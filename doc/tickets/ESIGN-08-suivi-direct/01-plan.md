```text
Ticket : ESIGN-08
Zone : A
Agent : ticket-planner
Outil : Claude Code
Date : 2026-12-17
```

# ESIGN-08 — Suivi des signatures en direct (Transmit)

## Besoin

Pendant la séance, le formateur voit sur une seule page le QR à projeter et la liste des inscrits. Une signature y apparaît dès qu'elle est enregistrée, et un scan refusé aussi (ex. apprenant marqué Absent qui a scanné), sans recharger la page (maquette 2.3, R4 formateur). L'API publie un événement sur le canal Transmit `seances/:id` **après le commit** de chaque signature et à chaque refus de scan. Seuls le formateur de la séance et l'admin peuvent s'abonner, et c'est la session qui le vérifie. Après une coupure, le front recharge l'état complet depuis l'API : les signatures faites pendant la coupure sont en base (parcours 6f).

## Type

Feature

## Questions ouvertes

1. **Page `/suivi` séparée, ou suivi intégré à la page QR ?**
   → hypothèse retenue : la maquette 2.3 (« QR au tableau et signatures ») montre **une seule page** : la carte QR à gauche, les « Signatures en direct » à droite, sous l'en-tête formateur. On la construit à l'URL du contrat **`/formateur/seances/:id/suivi`** (layout formateur). Après la validation de l'appel, la page d'appel redirige vers `/suivi` et non plus vers `/qr`. La page `/qr` (ESIGN-06, sans en-tête) **reste telle quelle**. Elle est toujours dans le contrat et sert au parcours 4d (QR envoyé sur Teams ou sur une tablette, ou deuxième écran). On ne garde donc pas deux maquettes pour la même chose : `/suivi` suit la 2.3, et `/qr` est une simple vue de projection.
2. **Que fait le bouton « Plein écran » de la maquette 2.3 ?**
   → hypothèse retenue : il passe **seulement la carte QR** en plein écran (`element.requestFullscreen()` sur la carte, pas sur la page). Ainsi, on ne projette jamais à la classe la liste des noms et des absences (données personnelles). On sort avec Échap. Si l'API Fullscreen n'existe pas, le bouton n'est pas affiché, comme sur la page QR.
3. **Écarts assumés avec la maquette 2.3** (fidélité exacte demandée par plan.md) :
   - distance « · 12 m » et « · 1340 m » dans les badges, « situé à plus de 100 m de la salle » dans le bandeau : **hors périmètre**, car il n'y a pas de géolocalisation (déjà décidé dans ESIGN-07, question 7). Le texte du bandeau devient : « Un apprenant marqué absent qui scanne le QR est refusé et signalé ici. S'il est bien en salle, corrigez l'appel. » ;
   - « Prolonger de 15 min » : **non affiché** (D9, `QR_EXTEND_MINUTES` ignorée, aucun ticket ne le porte) ;
   - « Clôturer la séance » : **non affiché**. ESIGN-10 l'ajoutera sur cette page, et on n'affiche pas de bouton qui ne fait rien ;
   - « ← Corriger l'appel » : lien vers `/formateur/seances/:id/appel`, qui est en lecture seule après la validation. La vraie correction arrive avec ESIGN-09.
   Tout le reste est repris exactement : titre et pastille « Étape 2 sur 2 · appel validé à HH:MM », ligne « date · horaire · salle », carte QR (titre, texte d'aide, compte à rebours, « Valide jusqu'à »), compteur « X / Y présents ont signé » avec sa barre, bandeau d'information, tableau Apprenant / Appel / Signature avec avatars et badges.
4. **Quel état complet recharger ?** `GET /api/seances/:id/roll-call` ne donne ni `signedAt` ni `method`, et le test d'ESIGN-05 (`roll_call_show.spec.ts:96`) fige exactement ses clés.
   → hypothèse retenue : on ajoute une route de la zone A, **`GET /api/seances/:id/live`**, avec la policy `view`. Elle renvoie la séance et, pour chaque inscrit actif, `status`, `signedAt` et `method`. Le contrat d'ESIGN-05 ne change pas, et ESIGN-09 et ESIGN-10 réutiliseront cette lecture sur la même page. C'est un **ajout au contrat de la zone A** (comme `GET /roll-call` dans ESIGN-05), à reporter dans plan.md section 4.
5. **Quel contenu pour les événements ?**
   → hypothèse retenue : le **minimum**, avec une liste blanche explicite (jamais `emargement.toJSON()`). Il n'y a ni nom, ni image de signature, ni IP, ni user agent : le front a déjà les noms grâce à l'état chargé.
   ```ts
   type SeanceLiveEvent =
     | { type: 'SIGNED'; studentId: number; signedAt: string; method: 'QR' | 'MANUAL' }
     | { type: 'SCAN_REFUSED'; studentId: number; reason: ScanRefusalReason; refusedAt: string }
   ```
   ESIGN-09 réutilisera `publishSignature` pour la présence manuelle (`method: 'MANUAL'`) et ajoutera son propre type (`STATUS_CHANGED`) à l'union.
6. **Un refus `NOT_ENROLLED` vient d'un apprenant absent de la liste.** Faut-il diffuser son nom ?
   → hypothèse retenue : non, on reste au minimum. Le front affiche au-dessus du tableau une alerte sans nom : « Scan refusé à 09:16 : un apprenant non inscrit dans cette classe a tenté de signer. » On peut l'enrichir plus tard si le formateur a besoin du nom.
7. **Les refus restent-ils affichés après une reconnexion ?** Ils ne sont pas en base (journal de Dev A du 16/12).
   → hypothèse retenue : le hook les garde en mémoire, avec le dernier refus par apprenant. Un rechargement de l'état après une reconnexion SSE ne les efface pas, mais un rafraîchissement du navigateur (F5) les perd. C'est une limite connue, cohérente avec la décision « événement temps réel seulement ».
8. **Où brancher Transmit côté API ?** Le README de `@adonisjs/transmit` 3.0.3 (lu dans `node_modules`) demande un fichier `start/transmit.ts` déclaré dans les `preloads` de `adonisrc.ts`, et un appel à `transmit.registerRoutes(...)`. Les routes `__transmit/*` ne sont pas créées toutes seules.
   → hypothèse retenue : créer `api/start/transmit.ts`, qui appartient à A selon plan.md 3.1, et **ajouter une ligne aux `preloads` de `api/adonisrc.ts`**. Ce fichier du socle appartient à A, et Dev B n'a aucune raison d'y toucher. **Modification du socle signalée.** Autre solution, si l'équipe veut un `adonisrc.ts` figé : importer `#start/transmit` en tête de `start/routes/seance_live.ts`. C'est moins lisible, donc on ne la retient pas.
9. **Faut-il activer le ping de Transmit (`pingInterval`, aujourd'hui `false`) ?** Un reverse proxy coupe souvent un flux SSE inactif au bout de 60 s.
   → hypothèse retenue : on ne touche pas à `config/transmit.ts` dans ce ticket. Une coupure provoque une reconnexion automatique, et le hook recharge alors l'état complet, donc rien n'est perdu. On le note pour ESIGN-18 (déploiement : ping de 30 s, pas de gzip sur `text/event-stream`).

## Règles métier concernées

- **R4 formateur** : il voit les signatures en temps réel, sans recharger la page, et aussi les tentatives refusées (apprenant non marqué présent).
- **Parcours formateur 6d** : un élève marqué absent qui scanne est refusé et signalé au formateur.
- **Parcours formateur 6f** : en cas de perte de connexion, les signatures continuent de s'enregistrer côté serveur, puis on reprend à la reconnexion (rechargement de l'état complet).
- **Parcours formateur 6g** : en cas de déconnexion involontaire (session expirée), le client API du socle redirige vers `/login` avec l'URL de retour, puis ramène sur `/suivi`.
- Un formateur n'agit et ne consulte que **ses** séances. L'admin voit tout (R1 admin). Les droits sont vérifiés **côté serveur** : `SeancePolicy.view` sert à la fois pour l'abonnement au canal et pour `GET /live`.
- L'heure affichée est celle du **serveur** (`signedAt` de la ligne, `refusedAt` calculé par le serveur).
- On ne diffuse jamais la donnée d'une autre séance, ni l'image de signature, ni l'IP, ni le user agent.
- Un événement de signature n'est publié **qu'après le commit**, sinon un abonné verrait une signature ensuite annulée.
- Les refus ne sont pas historisés en base : seulement un événement temps réel et une ligne de log (décision du 16/12).
- Ni `status` ni `final_status` ne sont modifiés par ce ticket, qui ne fait que lire et diffuser.

## Critères d'acceptation

### API : canal et autorisation

- [ ] Les routes `GET /__transmit/events`, `POST /__transmit/subscribe` et `POST /__transmit/unsubscribe` existent, et toutes passent par `middleware.auth()` : sans session, la réponse est 401, et un compte désactivé reçoit aussi 401.
- [ ] `subscribe` et `unsubscribe` exigent le jeton CSRF (Shield, aucune exception ajoutée) : sans en-tête `X-XSRF-TOKEN`, la réponse est 403.
- [ ] La vérification d'accès au canal `seances/:id` répond **vrai** pour le formateur de la séance et pour un admin, et **faux** pour un autre formateur (F2 sur S1), pour un apprenant (même inscrit dans la classe), pour une séance inexistante et pour un id non numérique (`seances/abc`, `seances/1.5`).
- [ ] Un apprenant ou F2 qui demande l'abonnement à `seances/<S1>` n'est pas abonné (réponse 400 de Transmit, et `transmit.getSubscribersFor('seances/<S1>')` ne contient pas son uid).

### API : publication

- [ ] Une signature réussie (`POST /api/seances/:id/sign`) publie **un seul** événement `SIGNED` sur `seances/<id>` avec exactement `type`, `studentId`, `signedAt` (ISO, égal à celui de la ligne en base) et `method: 'QR'`. Le contenu ne comporte ni `signature`, ni `ipAddress`, ni `userAgent`, ni nom, ni e-mail.
- [ ] Une signature refusée ne publie **aucun** `SIGNED` : séance clôturée pendant la signature, déjà signé (double clic), ticket invalide, statut repassé Absent. Seul l'événement de la signature effectivement commitée est diffusé.
- [ ] Un scan refusé pour les motifs 3 à 5 (`SEANCE_CLOSED`, `SIGNATURE_NOT_OPEN`, `NOT_ENROLLED`, `NOT_MARKED_PRESENT`) publie un `SCAN_REFUSED` avec exactement `type`, `studentId`, `reason`, `refusedAt`, **et** écrit toujours la ligne `logger.warn` d'ESIGN-07 (test T7 inchangé).
- [ ] Un QR invalide ou expiré, ou un « déjà signé » au scan, ne publie rien.
- [ ] Les événements ne sortent jamais sur le canal d'une autre séance : une signature sur S1 ne publie rien sur `seances/<S2>`.
- [ ] Si la diffusion échoue (exception levée par `transmit.broadcast`), la signature reste enregistrée, la réponse reste 201 et l'erreur est journalisée.

### API : `GET /api/seances/:id/live`

- [ ] La route renvoie 200 `{ seance: Seance, students: LiveStudent[] }` pour le formateur de la séance et pour l'admin, avec `LiveStudent = { id, firstName, lastName, status: AttendanceStatus | null, signedAt: string | null, method: 'QR' | 'MANUAL' | null }` (clés exactes). Les élèves sont les inscrits `ACTIVE`, triés par nom puis prénom, comme l'appel.
- [ ] Sans session, la réponse est 401. Pour un apprenant ou un autre formateur, c'est 403. Pour une séance inexistante, 404. Pour un id non numérique, 404 (matcher `number`).
- [ ] La réponse ne contient ni `signature`, ni `ipAddress`, ni `userAgent`, ni `finalStatus`, ni la donnée d'une autre séance ou d'un apprenant non inscrit.
- [ ] La route reste lisible sur une séance clôturée ou passée (policy `view`).

### Front

- [ ] `/formateur/seances/:id/suivi` (layout formateur) affiche la maquette 2.3, avec les écarts de la question 3 : la carte QR tourne comme sur `/qr` et le tableau reprend les colonnes Apprenant, Appel et Signature.
- [ ] Le badge de la colonne Signature dépend de la ligne : « Signé à HH:MM » en vert si `signedAt`, sinon « Scan refusé à HH:MM » en rouge si un refus a été reçu pour cet apprenant, sinon « En attente » en gris si l'appel dit Présent ou Retard, sinon « Non concerné » (Absent, Excusé).
- [ ] Le compteur affiche « X / Y présents ont signé », où Y est le nombre de lignes Présent ou Retard et X le nombre de ces lignes signées. La barre est proportionnelle.
- [ ] Quand un événement `SIGNED` arrive, la ligne passe à « Signé à HH:MM » et le compteur augmente **sans nouvelle requête `GET`**.
- [ ] Quand un événement `SCAN_REFUSED` arrive pour un inscrit, sa ligne affiche « Scan refusé à HH:MM ». Pour un apprenant absent du tableau (`NOT_ENROLLED`), une alerte sans nom s'affiche au-dessus du tableau.
- [ ] Une signature reçue après un refus remplace le badge de refus.
- [ ] À chaque abonnement réussi au canal (le premier, puis chaque réabonnement après une reconnexion), le hook recharge `GET /live`. Les refus déjà reçus restent affichés, et un événement reçu pendant ce rechargement n'est pas écrasé par la réponse.
- [ ] Si l'abonnement est refusé, la page affiche « Vous n'avez pas accès au suivi de cette séance. » Si `GET /live` répond 403, elle affiche le message de l'API. Dans les deux cas, aucune liste n'apparaît.
- [ ] Une connexion perdue affiche « Connexion perdue : reconnexion en cours… ». Après l'échec des tentatives de Transmit, la page affiche « Connexion perdue. » avec un bouton « Réessayer » qui recrée la connexion et recharge l'état.
- [ ] En quittant la page, le front se désabonne et ferme le flux SSE (aucune fuite de connexion).
- [ ] Le bouton « Plein écran » met seulement la carte QR en plein écran (question 2).
- [ ] Après la validation de l'appel, la page d'appel mène à `/suivi`, par la redirection et par le lien.
- [ ] Aucun appel réseau dans les composants ou les pages : tout passe par `front/src/api/seanceLive.ts`.

## Fichiers impactés

| Fichier | Action | Rôle |
|---|---|---|
| `api/start/transmit.ts` | créer | `transmit.registerRoutes((route) => route.use(middleware.auth()))` sur les 3 routes, et `transmit.authorize<{ id: string }>('seances/:id', (ctx, { id }) => canFollowSeance(ctx.auth.user, id))` |
| `api/adonisrc.ts` | modifier (**socle de A, signalé**) | ajout de `() => import('#start/transmit')` aux `preloads`, après `#start/routes` |
| `api/app/services/seance_live/seance_live_channel.ts` | créer | `seanceChannel(seanceId)` (`seances/<id>`), `canFollowSeance(user, idParam)` (id entier positif, séance trouvée, `new SeancePolicy().view(user, seance)`), types `SeanceLiveEvent`, `publishSignature(emargement)`, `publishScanRefusal(seanceId, studentId, reason, refusedAt)`, et un `publish` interne qui entoure `transmit.broadcast` d'un `try/catch` avec `logger.error` |
| `api/app/services/seance_live/seance_live_service.ts` | créer | `getLiveState(seance)` : inscrits `ACTIVE` et leur ligne d'émargement (`status`, `signedAt`, `method`), triés comme l'appel (réutilise `activeEnrollments`) |
| `api/app/controllers/seance_live/seance_live_controller.ts` | créer | `show` : `findSeanceWithRelations`, `authorize('view')`, service, `toApiSeance` |
| `api/start/routes/seance_live.ts` | modifier | `router.get('/seances/:id/live', [SeanceLiveController, 'show'])` dans le groupe existant (auth, matcher `number`) |
| `api/app/services/scan/scan_service.ts` | modifier | `sign` : `publishSignature(emargement)` **après** `db.transaction` (sur la ligne relue) ; `scan` passe `now` au reporter |
| `api/app/services/scan/scan_refusal_reporter.ts` | modifier | garde le `logger.warn`, ajoute `publishScanRefusal`, nouveau paramètre optionnel `now = DateTime.now()` (appelants et test T7 inchangés) |
| `api/tests/unit/seance_live/seance_live_channel.spec.ts` | créer (test-developer) | accès au canal, contenu exact des événements, erreur de diffusion avalée |
| `api/tests/unit/seance_live/seance_live_service.spec.ts` | créer (test-developer) | état complet |
| `api/tests/functional/seance_live/seance_live_show.spec.ts` | créer (test-developer) | `GET /live` : droits, forme, données exclues |
| `api/tests/functional/seance_live/transmit_access.spec.ts` | créer (test-developer) | routes `__transmit` : 401, CSRF, abonnement refusé |
| `api/tests/functional/scan/*.spec.ts`, `api/tests/unit/scan/scan_service.spec.ts` | modifier (test-developer) | publication après commit, aucune publication en cas d'échec (via `transmit.on('broadcast', …)`) |
| `front/src/api/seanceLive.ts` | modifier | types `LiveStudent`, `SeanceLive`, `SeanceLiveEvent`, `ScanRefusalReason` ; `getSeanceLive(id)` ; `subscribeToSeanceLive(id, handlers)`, qui crée le client `Transmit` (`baseUrl: window.location.origin`), s'abonne à `seances/<id>`, relaie `onEvent`, `onSubscribed`, `onDenied`, `onConnectionChange` et `onConnectionLost`, et renvoie une fonction de nettoyage (désabonnement et `close()`) |
| `front/src/hooks/useSeanceLive.ts` | créer | état `{ live, refusals, unknownRefusals, connection, error, isLoading, retry }`, applique les événements, recharge à chaque abonnement, met en mémoire les événements reçus pendant un rechargement puis les réapplique |
| `front/src/pages/formateur/seance/SeanceLivePage.tsx` | créer | page de la maquette 2.3 (`useRotatingQr` + `useSeanceLive`) |
| `front/src/components/seance/LiveSignatureTable.tsx` | créer | tableau Apprenant / Appel / Signature (réutilise `StudentAvatar` et `attendanceLabels`) |
| `front/src/components/seance/LiveSignatureBadge.tsx` | créer | badge de la colonne Signature (4 cas, question 3 et critères) |
| `front/src/components/seance/seance.css` | modifier | styles de la page et du tableau (variables existantes uniquement) |
| `front/src/routes/seanceLive.tsx` | modifier | `{ path: '/formateur/seances/:id/suivi', element: <SeanceLivePage /> }` dans `seanceLiveTrainerRoutes` |
| `front/src/pages/formateur/seance/RollCallPage.tsx` (+ son test, ligne 490) | modifier | redirection et lien après validation vers `/suivi` au lieu de `/qr` |
| `front/src/hooks/useSeanceLive.test.ts`, `front/src/pages/formateur/seance/SeanceLivePage.test.tsx`, `front/src/api/seanceLive.test.ts` | créer / modifier (test-developer) | client Transmit simulé (`vi.mock('@adonisjs/transmit-client')`) |
| `plan.md` (section de Dev A uniquement) | modifier en fin de ticket | ligne ESIGN-08, journal : route `GET /seances/:id/live` ajoutée, préchargement `start/transmit.ts`, consignes pour ESIGN-09 et 10 |

Aucun fichier de la zone B. `config/transmit.ts`, `start/routes.ts`, `start/kernel.ts`, `vite.config.ts` et `App.tsx` ne changent pas. Le proxy Vite relaie déjà `/__transmit`, avec `xfwd`. **Aucune dépendance ajoutée** : `@adonisjs/transmit` 3.0.3 et `@adonisjs/transmit-client` sont déjà installés.

## Modèle de données

Aucun changement : pas de migration, pas de nouveau modèle. Les refus ne sont pas stockés.

## Étapes

1. **Canal et accès (API).** Créer `seance_live_channel.ts` avec `seanceChannel` et `canFollowSeance`. L'id du canal est une chaîne (paramètre de `matchit`) : on refuse tout ce qui ne correspond pas à `^\d+$`. On réutilise `SeancePolicy.view`, sans dupliquer la règle. Tests unitaires de l'accès.
2. **Routes Transmit.** Créer `start/transmit.ts` (`registerRoutes` avec `middleware.auth()` sur les 3 routes, puis `authorize('seances/:id', …)`) et ajouter le préchargement dans `adonisrc.ts`. Vérifier avec `node ace list:routes` que `__transmit/events`, `subscribe` et `unsubscribe` existent et portent `auth`. Tests fonctionnels : 401 sans session, 403 sans CSRF, abonnement refusé pour un apprenant ou F2.
3. **Publication.** Ajouter `publishSignature` et `publishScanRefusal` dans le même fichier (liste blanche des champs, dates en ISO, `try/catch` et `logger.error`). Brancher `publishScanRefusal` dans `reportScanRefusal` et `publishSignature` dans `ScanService.sign`, **après** la fin de `db.transaction`. Tests avec `transmit.on('broadcast', …)` : ce mécanisme passe par Emittery, qui est asynchrone, donc attendre un tour de boucle (`await setImmediate`) avant de vérifier.
4. **État complet.** `SeanceLiveService.getLiveState`, `SeanceLiveController.show`, route `GET /api/seances/:id/live`. Tests fonctionnels : droits, clés exactes, données exclues.
5. **Client front.** Dans `api/seanceLive.ts`, ajouter les types, `getSeanceLive` et `subscribeToSeanceLive`. Le client Transmit envoie déjà le cookie (`credentials: 'include'`, `withCredentials`) et l'en-tête `X-XSRF-TOKEN` lu dans le cookie (vérifié dans `node_modules/@adonisjs/transmit-client/build/index.js`). Un refus d'abonnement ne lève pas d'exception : il passe par le hook `onSubscribeFailed`. Une reconnexion réabonne tout seul et déclenche `onSubscription`. L'échec des 5 tentatives déclenche `onReconnectFailed`.
6. **Hook `useSeanceLive`.** Il charge au montage, puis s'abonne. À chaque `onSubscribed`, il recharge l'état et garde de côté les événements reçus pendant ce temps pour les réappliquer ensuite. Il ignore une réponse obsolète (compteur de requêtes, comme `useSeanceTitle`). Il garde les refus en mémoire (`Map` par `studentId`, plus une liste pour les apprenants inconnus du tableau) et fait le nettoyage au démontage. Fonctions pures et testables : `applyLiveEvent(state, event)` et `countSignatures(students)`.
7. **Page et composants.** `SeanceLivePage`, `LiveSignatureTable` et `LiveSignatureBadge` reprennent la maquette 2.3, avec le « Plein écran » de la carte QR. Ajouter la route `/suivi` et faire pointer la page d'appel vers `/suivi`.
8. **Contrôles.** API : `node ace test`, `npm run lint`, `npm run typecheck`. Front : `npm run lint`, `npm run build`, tests Vitest. Démo sur le seed : deux navigateurs, F1 sur `/suivi` de S1 et un apprenant sur son téléphone. La signature apparaît en direct. Un apprenant marqué Absent qui scanne fait apparaître « Scan refusé ». Couper l'API, signer pendant la coupure via un autre onglet une fois l'API relancée : la page se recharge et affiche la signature. Un apprenant ou F2 ne peut pas s'abonner au canal de S1 (curl : `POST /__transmit/subscribe` avec la session et le CSRF, puis contrôle par le test fonctionnel).
9. Mettre à jour la section de Dev A dans `plan.md` (graphify n'est pas utile : il n'y a pas de graphe dans ce dépôt).

## Risques et points d'attention

- **Sécurité des canaux** : seul `seances/:id` est protégé par `authorize`. Pour Transmit, un canal non déclaré est **public** : tout utilisateur connecté peut s'y abonner. On ne publie donc **jamais** sur un autre nom de canal que celui de `seanceChannel()`. Les tests vérifient le nom exact du canal de chaque événement.
- **uid de flux choisi par le client** : Transmit vérifie les droits de **celui qui demande l'abonnement**, pas du propriétaire du flux. Pour en profiter, un attaquant devrait connaître l'uid (UUID aléatoire, jamais diffusé) du flux d'une autre personne. Le risque est accepté et documenté dans `start/transmit.ts`.
- **Flux ouvert après la déconnexion ou la désactivation** : un flux SSE déjà ouvert reste abonné jusqu'à sa fermeture. Le front le ferme en quittant la page, et la déconnexion quitte la page. Côté serveur, le risque est accepté : session d'une journée, et le flux ne contient que des id et des heures.
- **Publier après le commit** : la publication est placée hors du callback de `db.transaction`, jamais dedans. Un test le garantit avec « séance clôturée pendant la signature » et « double clic ».
- **Une diffusion ne doit jamais faire échouer une signature** : le `try/catch` est placé dans `publish`, avec `logger.error`.
- **Événement plus récent que l'état rechargé** : une course de quelques millisecondes est possible entre `GET /live` et un `SIGNED`. Elle est réglée par le tampon de l'étape 6. Sans lui, une signature pourrait disparaître de l'écran jusqu'au rechargement suivant.
- **Session et flux long** : le `GET /__transmit/events` passe par le middleware de session, et la réponse ne se termine jamais. À vérifier pendant la QA : aucune erreur dans les logs, la session reste valide et les autres requêtes de la page fonctionnent pendant que le flux est ouvert.
- **Proxy et gzip** : rien à faire en développement (proxy Vite). En production (ESIGN-18, zone B) : pas de gzip sur `text/event-stream`, un ping si le proxy coupe les connexions inactives, et le service worker (ESIGN-16) ne met jamais `/__transmit` en cache.
- **Compteur « X / Y » calculé dans le front** : c'est un affichage des données reçues (lignes Présent ou Retard, signées ou non), pas une décision. La règle « seuls Présent et Retard peuvent signer » reste appliquée par le serveur.
- **Fichiers modifiés hors des nouveaux fichiers** : `adonisrc.ts` (socle de A, une ligne), `RollCallPage.tsx` et son test (zone A, ESIGN-05 et 06), test `roll_call_show` **inchangé**. Ce ticket dépend d'ESIGN-07, qui n'est pas encore fusionné : il faut fusionner ESIGN-07 avant d'ouvrir la PR.
- **Consignes pour la suite** : ESIGN-09 appellera `publishSignature` (présence manuelle) et ajoutera `STATUS_CHANGED`, toujours après le commit. ESIGN-10 publiera `SEANCE_CLOSED`, et la page passera alors en lecture seule. Ces deux tickets ajoutent leurs boutons sur `/suivi`.
- **Taille de la démo** : environ 50 à 60 tests au total, sans doublon avec ceux d'ESIGN-07 (on ne reteste pas les 6 vérifications du scan, seulement la publication).

## Décision ajoutée en cours de ticket : vignette de signature

Validée par l'utilisateur, elle **remplace** la consigne « pas de bouton Voir la signature ». La page de suivi affiche la signature de chaque ligne signée en vignette, dans la colonne Signature.

- **Nouvelle route au contrat (zone A)** : `GET /api/seances/:id/signatures/:studentId`, avec `SeancePolicy.view` (formateur de la séance ou admin). Réponse 200 `{ signature: "data:image/png;base64,..." }`. 404 si l'apprenant n'a pas de ligne d'émargement **signée dans cette séance** (jamais la signature d'une autre séance). Logique dans `SeanceLiveService.getSignature`, contrôleur `SeanceLiveController.signature`.
- **L'image ne passe jamais par Transmit ni par `GET /live`** : la liste blanche des événements et des lignes `LiveStudent` ne change pas. Le front charge l'image à la demande.
- **Front** : `getSignature(seanceId, studentId)` dans `api/seanceLive.ts` ; hook `useSignatureImages` (une requête par ligne signée, à l'affichage puis à l'arrivée d'un `SIGNED`) ; composant `SignatureThumbnail`, qui n'appelle pas l'API, vérifie que l'image commence par `data:image/png;base64,` et n'utilise pas `dangerouslySetInnerHTML`. Un échec de chargement est ignoré : la ligne garde « Signé à HH:MM ».
- **Plein écran** : la carte QR ne contient jamais de signature.
