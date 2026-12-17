```text
Ticket : ESIGN-07
Zone : A
Agent : ticket-planner
Outil : Claude Code
Date : 2026-12-17
```

# ESIGN-07 — Scan du QR et signature de l'apprenant

## Besoin

L'apprenant scanne le QR projeté avec l'appareil photo de son téléphone : la page `/scan?seance=<id>&code=<code>` s'ouvre (après connexion si besoin, avec retour automatique). `POST /api/scan` applique les 6 vérifications de AGENTS.md dans l'ordre, puis place en session un `signTicket` valable 5 min (D3). L'apprenant signe sur un canvas, et `POST /api/seances/:id/sign` enregistre la signature avec l'heure du serveur, l'IP, le user agent et `method = QR`. Chaque refus renvoie un message clair en français. Les refus qui suivent un QR valide sont signalés pour le formateur (diffusion en direct dans ESIGN-08).

## Type

Feature

## Questions ouvertes

1. **Où garder les refus « à signaler au formateur » sans migration ?**
   → hypothèse retenue : **rien en base.** Une fonction unique `reportScanRefusal(seanceId, student, reason)` écrit une ligne `logger.warn` structurée (séance, apprenant, motif). ESIGN-08 y ajoutera la diffusion Transmit sur `seances/:id`, sans changer les appelants. On ne signale que les refus qui suivent un **QR valide** (vérifications 3 à 6) : l'apprenant était alors dans la salle, et un code faux ou aléatoire ne doit pas remplir l'écran du formateur. Pourquoi : le schéma est figé, et le journal de Dev A du 16/12 a déjà décidé « événement temps réel seulement ». Limite assumée : un formateur qui n'a pas la page de suivi ouverte au moment du refus ne le voit pas. L'apprenant lit de toute façon « Signalez-vous au formateur ».
2. **Expiration : `qr.expires_at` ou `seance.ends_at` ?** (journal Dev A, review ESIGN-06 n° 5)
   → hypothèse retenue : `verifyCode` **ne change pas** (il regarde `qr.expires_at`), et le scan vérifie **en plus** la séance elle-même : non `CLOSED`, appel validé et `now <= seance.endsAt`. Les deux bornes s'appliquent, donc la plus courte gagne. Si ESIGN-11 avance `ends_at`, la séance refuse. S'il la recule, le QR refuse trop tôt. Dans les deux cas l'erreur **refuse au lieu d'accepter** (échec sûr). Le cas « `ends_at` reculé » reste à traiter par ESIGN-11 ; on le signale à Dev B dans le journal.
3. **Où définir le limiteur du scan ?**
   → hypothèse retenue : dans `api/start/limiter.ts`, à côté de `loginThrottle`. Le plan d'ESIGN-01 l'avait prévu (« scan dans ESIGN-07 »), et ce fichier du socle appartient à A. Si l'équipe le juge figé : déclarer le limiteur dans `api/start/routes/scan.ts`.
4. **Que fait le serveur d'un tracé vide ?** Un canvas vide donne quand même un PNG valide, et le décoder serait trop coûteux pour aujourd'hui.
   → hypothèse retenue : le serveur refuse un champ absent ou vide, ou un champ qui n'est pas une data URL PNG base64. Le front bloque « Valider » tant que rien n'est tracé (« Veuillez signer dans la zone prévue. »). Ce n'est pas une règle métier, c'est un contrôle de saisie. Limite connue, écrite dans les risques.
5. **Comment mesurer les 100 Ko (D5) ?**
   → hypothèse retenue : sur la longueur de la data URL, `maxLength(100 * 1024)` caractères, constante `SIGNATURE_MAX_LENGTH`. C'est simple à tester et cela reste sous la limite JSON d'Adonis (1 Mo par défaut). Une image d'environ 75 Ko suffit largement pour un trait noir.
6. **Que contient l'écran d'erreur, et à quoi sert la carte séance de la maquette 1.4 ?**
   → hypothèse retenue : les erreurs gardent le format du contrat `{ message }`, sans champ en plus. Le front affiche un titre générique (« Signature impossible »), le message de l'API et un bouton « Retour à l'accueil ». La carte séance n'est affichée que si le scan avait réussi avant l'erreur (erreur au moment de signer). Écart accepté avec la maquette 1.4.
7. **Bloc « Position vérifiée · à 12 m de la salle » (maquette 1.2)**
   → hypothèse retenue : **hors périmètre**. Aucune règle métier ne demande la géolocalisation, elle imposerait une permission au téléphone et ajouterait de la complexité. Ce bloc n'est pas affiché.
8. **Un nouveau scan remplace-t-il le ticket précédent ?**
   → hypothèse retenue : oui. Il n'y a qu'un `signTicket` en session (clé `signTicket`), et le dernier scan réussi l'écrase.
9. **Quand le ticket est-il consommé ?**
   → hypothèse retenue : il est supprimé après une signature réussie, et aussi quand il est refusé (autre utilisateur, autre séance, expiré). Il est **gardé** après une erreur de validation (tracé trop lourd, format) pour que l'apprenant puisse corriger sans rescanner. Après un refus métier à la signature (séance clôturée, statut repassé Absent, déjà signé), il est supprimé.

## Règles métier concernées

- AGENTS.md, étape 5 du parcours : les 6 vérifications **dans l'ordre** : session, QR (courant ou précédent), séance ouverte et appel validé, inscription `ACTIVE`, statut `PRESENT` ou `LATE`, pas encore signé.
- `user_id` toujours issu de `auth.user` (R1 apprenant). Un `userId` envoyé dans le corps est ignoré, et le validateur ne le déclare pas.
- Une seule signature par séance, jamais après la clôture (R5) : `UNIQUE(seance_id, user_id)`, verrou et nouvelle vérification au moment de signer.
- Authentification à chaque scan, puis retour au scan (R3) : `middleware.auth()` côté API, `RequireRole` et `?redirect=` côté front (déjà fait par ESIGN-02).
- Inscription active obligatoire (R4). Compte désactivé refusé même avec une session ouverte (R7, `middleware.auth()`).
- L'apprenant ne modifie jamais son statut (R8) : la signature ne touche ni `status` ni `final_status`.
- Limiteur : 5 scans par minute et par utilisateur, `429` au-delà (R9).
- Heure de signature = heure du serveur (`DateTime.now()` dans le service, jamais une valeur du client).
- Un apprenant marqué Absent ou Excusé est refusé, et le refus est signalé au formateur (R7 formateur).
- D3 : `signTicket` en session, valable 5 min, qui contient l'id de l'utilisateur et est vérifié contre `auth.user` (cas du téléphone partagé).
- D5 : signature en PNG data URL, 100 Ko au plus.
- Formateur et admin n'utilisent pas `/scan` ni `/sign` (ability `isStudent`, 403).

## Contrat de la zone A (formats précisés par ce ticket)

Les routes viennent de plan.md, section 4 (ticket 07). Les deux exigent l'authentification, le rôle `APPRENANT` et le CSRF.

```ts
// POST /api/scan
// Corps : { seanceId: number, code: string }   (aucun userId)
// 200 : { seance: Seance, signTicketExpiresAt: string }
// Erreurs : { message } ; 422 { errors } si le corps est invalide ; 429 au-delà de 5 par minute

// POST /api/seances/:id/sign
// Corps : { signature: string }   ("data:image/png;base64,…", 100 * 1024 caractères au plus)
// 200 : { seance: Seance, emargement: Emargement }   (toApiJson : jamais la signature, l'IP ni le user agent)
```

Refus, dans l'ordre (messages en français, renvoyés tels quels par `AppException`) :

| # | Cas | HTTP | Message | Signalé au formateur |
|---|---|---|---|---|
| 1 | Pas de session | 401 | (socle) « Vous devez être connecté. » → le front redirige vers `/login?redirect=…` | non |
| 1b | Pas apprenant | 403 | (socle) « Accès refusé. » | non |
| 1c | Plus de 5 scans en 1 min | 429 | (socle) « Trop de tentatives. Réessayez dans quelques minutes. » | non |
| 2 | Code faux, expiré, QR absent ou séance inconnue | 422 | « Ce QR n'est plus valide. Rescannez le QR affiché au tableau. » | non (journal seulement) |
| 3a | Séance clôturée | 409 | « Cette séance est clôturée : la signature n'est plus possible. » | oui |
| 3b | Appel non validé, ou séance terminée (`now > ends_at`) | 409 | « La signature n'est pas ouverte pour cette séance. » | oui |
| 4 | Pas d'inscription `ACTIVE` dans la classe | 403 | « Vous n'êtes pas inscrit dans la classe de cette séance. Contactez votre formateur. » | oui |
| 5 | Statut `ABSENT` ou `EXCUSED`, ou aucune ligne d'émargement | 403 | « Votre formateur ne vous a pas marqué présent à l'appel. Votre tentative lui a été signalée. » | oui |
| 6 | Déjà signé | 409 | « Vous avez déjà signé cette séance à HH:MM. » (heure de Paris, formatée par le serveur) | non |
| S1 | `/sign` sans ticket, ticket d'un autre utilisateur ou d'une autre séance, ticket expiré | 403 | « Votre autorisation de signer a expiré. Rescannez le QR. » | non |
| S2 | `/sign` : refus 3 à 6 constatés au moment de signer | comme ci-dessus ; une séance clôturée entre-temps donne « La séance a été clôturée. Votre signature n'a pas été enregistrée. » (parcours 17) | | non |

Un seul message pour le refus 2 : on ne distingue pas « expiré » de « faux ». `verifyCode` renvoie un booléen, et cela ne révèle pas quelles séances existent.

## Critères d'acceptation

API, scan :
- [ ] Un apprenant de C1 marqué Présent (ou Retard) sur S1 (appel validé, QR créé), avec le code courant **ou** le précédent, reçoit `200 { seance, signTicketExpiresAt }`. La session contient `signTicket = { userId, seanceId, expiresAt }` avec une expiration à `now + 5 min`.
- [ ] Chaque refus 2 à 6 renvoie le statut et le message du tableau. Quand plusieurs refus s'appliquent, c'est le **premier dans l'ordre** qui sort (ex. code faux **et** apprenant absent → refus 2).
- [ ] Un code plus vieux que 60 s, ou celui d'une autre séance, est refusé (2).
- [ ] Une séance passée `ends_at` est refusée même si `qr.expires_at` est plus tard (3b).
- [ ] Les refus 3 à 5 appellent `reportScanRefusal` avec la séance, l'apprenant et le motif. Les refus 2 et 6 ne l'appellent pas.
- [ ] Un formateur ou un admin reçoit 403, un visiteur 401, une requête sans jeton CSRF 403.
- [ ] Le 6ᵉ scan dans la même minute d'un même apprenant renvoie 429 avec `Retry-After`. Le compteur d'un autre apprenant n'est pas touché.
- [ ] Un `userId` ajouté au corps est ignoré : c'est la ligne de l'utilisateur de la session qui est vérifiée.

API, signature :
- [ ] Avec un ticket valide, `POST /seances/:id/sign` renvoie 200. La ligne Emargement a `signed_at` (heure serveur), `signature`, `method = 'QR'`, `ip_address = request.ip()`, `user_agent` (tronqué à 255 caractères), et `entered_by` et `manual_reason` restent nuls. `status` et `final_status` ne changent pas. Le ticket est supprimé de la session.
- [ ] Sans ticket, avec un ticket d'un autre `userId` (déconnexion puis connexion d'un autre apprenant sur le même navigateur), avec un ticket d'une autre séance ou expiré (plus de 5 min) : 403 S1, et rien n'est écrit.
- [ ] Deux `sign` simultanés (double clic) : une seule signature enregistrée, l'autre requête reçoit 409 « déjà signé » (ou 403 S1 si le ticket est déjà consommé).
- [ ] Séance clôturée, statut repassé Absent ou inscription passée `LEFT` entre le scan et la signature : refus, rien n'est écrit.
- [ ] Signature absente, vide, qui ne commence pas par `data:image/png;base64,`, ou de plus de `SIGNATURE_MAX_LENGTH` caractères : 422 `{ errors: [{ field: 'signature', … }] }`, et le ticket est gardé.
- [ ] La réponse ne contient jamais `signature`, `ipAddress` ni `userAgent`.

Front :
- [ ] Un visiteur sur `/scan?seance=1&code=abc` passe par `/login?redirect=…`, puis revient sur `/scan?seance=1&code=abc` après connexion (déjà testé par ESIGN-02 ; à vérifier avec la vraie page).
- [ ] `/scan` lit `seance` et `code` dans l'URL et appelle `POST /api/scan` **une seule fois**, même avec le double montage de StrictMode. Un paramètre manquant ou non numérique affiche « Ce QR n'est pas valide. Rescannez le QR affiché au tableau. » sans appeler l'API.
- [ ] Après un scan réussi : « Bonjour <prénom>, Signez votre présence », la carte de la séance (titre, badge « En cours », date et horaires, salle, formateur · classe), la zone de signature (« Signez avec le doigt », bouton « Effacer »), la mention « Heure enregistrée par le serveur. Vous ne pouvez signer qu'une fois pour cette séance. » et le bouton « Valider ma présence ».
- [ ] « Valider » sans tracé affiche « Veuillez signer dans la zone prévue. » et n'appelle pas l'API. Pendant l'envoi, le bouton est désactivé (double clic).
- [ ] Après la signature : « Présence enregistrée », « <titre> · signée à HH:MM » (heure renvoyée par l'API, affichée en heure de Paris), et un bouton « Retour à l'accueil » vers `/apprenant`.
- [ ] Une erreur de l'API affiche l'écran d'erreur (titre « Signature impossible », message de l'API, « Retour à l'accueil »). Une erreur réseau affiche le message du client avec un bouton « Réessayer ».
- [ ] Le canvas marche au doigt et à la souris (Pointer Events, `touch-action: none`). Le tracé n'est pas perdu quand la page défile.

## Fichiers impactés

| Fichier | Action | Rôle |
|---|---|---|
| `api/start/limiter.ts` | modifier | ajouter `scanThrottle` (5 par minute, clé `scan_<userId>`) et `signThrottle` (10 par minute, clé `sign_<userId>`) |
| `api/start/routes/scan.ts` | modifier | `POST /api/scan`, `POST /api/seances/:id/sign` (`.where('id', number)`), avec `middleware.auth()` puis les limiteurs |
| `api/app/controllers/scan/scan_controller.ts` | créer | `scan` et `sign` : valide, `bouncer.authorize('isStudent')`, appelle le service, répond |
| `api/app/validators/scan/scan_validator.ts` | créer | `scanValidator` (`seanceId` entier positif, `code` chaîne courte), `signValidator` (`signature`) ; constante `SIGNATURE_MAX_LENGTH` |
| `api/app/services/scan/scan_service.ts` | créer | `scan(student, seanceId, code, now)` et `sign(student, seanceId, ticket, signature, client, now)` ; fonction commune `assertCanSign` (vérifications 3 à 6) |
| `api/app/services/scan/sign_ticket.ts` | créer | type `SignTicket`, `SIGN_TICKET_TTL_MINUTES = 5`, clé `SIGN_TICKET_SESSION_KEY`, `createSignTicket` et `isSignTicketValidFor(ticket, userId, seanceId, now)` (fonctions pures, testées en unitaire) |
| `api/app/services/scan/scan_errors.ts` | créer | exceptions `AppException` du tableau (QR invalide, signature fermée, non inscrit, non marqué présent, déjà signé, ticket invalide, séance clôturée pendant la signature) |
| `api/app/services/scan/scan_refusal_reporter.ts` | créer | `reportScanRefusal` : `logger.warn` aujourd'hui, Transmit dans ESIGN-08 |
| `api/app/services/seance_live/roll_call_service.ts` | modifier | **exporter** `activeEnrollments` (pas d'autre changement) |
| `api/tests/unit/scan/*`, `api/tests/functional/scan/*` | créer | écrits par le test-developer |
| `front/src/api/scan.ts` | créer | `createSignTicket(seanceId, code)` → `POST /scan` ; `createSignature(seanceId, signature)` → `POST /seances/:id/sign` ; types `ScanResult`, `SignResult` |
| `front/src/routes/seanceLive.tsx` | modifier | `seanceLiveStudentRoutes = [{ path: '/scan', element: <ScanPage /> }]` |
| `front/src/pages/apprenant/scan/ScanPage.tsx` | créer | lit l'URL, enchaîne les états `loading` → `signing` → `submitting` → `done`, ou `error` |
| `front/src/pages/apprenant/scan/SignatureStep.tsx` | créer | écran de la maquette 1.2 (carte séance, pad, bouton) |
| `front/src/pages/apprenant/scan/SignatureConfirmation.tsx` | créer | haut de la maquette 1.3 seulement (l'historique est ESIGN-14) |
| `front/src/pages/apprenant/scan/ScanError.tsx` | créer | écran de la maquette 1.4, message de l'API |
| `front/src/components/seance/SignaturePad.tsx` | créer | canvas natif (Pointer Events), « Effacer », `onChange(hasDrawing)`, export `toDataURL('image/png')` |
| `front/src/components/seance/seance.css` (ou `pages/apprenant/scan/scan.css`) | modifier / créer | styles mobiles des trois écrans |
| tests front (`*.test.tsx`) à côté des fichiers | créer | test-developer |

Aucune nouvelle dépendance : canvas natif, pas de bibliothèque de signature.

## Modèle de données

Aucun changement (schéma figé). On utilise `emargements.signed_at`, `signature` (text), `method`, `ip_address`, `user_agent`. Les CHECK existants sont respectés : `method = 'QR'` va avec `signed_at` non nul, et la contrainte MANUAL ne s'applique pas. La contrainte `UNIQUE(seance_id, user_id)` existe déjà : la signature **met à jour** la ligne créée par l'appel, sans rien insérer. Le `signTicket` est rangé dans la session (store `database` du socle), pas dans une table.

## Étapes

1. **Ticket de signature (pur)** : `sign_ticket.ts` avec `createSignTicket(userId, seanceId, now)` (expiration à `now + 5 min`, en ISO) et `isSignTicketValidFor(ticket, userId, seanceId, now)` (valeur inconnue ou mal formée → `false`). Tests unitaires.
2. **Erreurs et signalement** : `scan_errors.ts` (messages du tableau) et `scan_refusal_reporter.ts`. Pour le message « déjà signé », l'heure est formatée côté serveur avec `setZone('Europe/Paris').toFormat('HH:mm')`.
3. **Service, `scan`** : `verifyCode(seanceId, code, now)` (refus 2), puis séance avec classe et formateur, puis `assertCanSign(seance, studentId, now)` : 3a, puis 3b (`rollCallValidatedAt` nul ou `now > endsAt`), puis 4 (`activeEnrollments(seance).where('userId', …)`), puis 5 (ligne Emargement avec `status` dans `['PRESENT', 'LATE']`), puis 6 (`signedAt` non nul). Les refus 3 à 5 appellent `reportScanRefusal` avant d'être levés. Le service renvoie le `SignTicket` et la séance. `now` est un paramètre, pour les tests.
4. **Service, `sign`** : vérifier le ticket (S1), puis dans `db.transaction` : `lockSeance(seanceId, trx)`, ligne Emargement `forUpdate()`, de nouveau `assertCanSign` (dans la transaction ; séance clôturée → message du parcours 17). Ensuite mettre à jour `signedAt = DateTime.now()`, `signature`, `method = 'QR'`, `ipAddress`, `userAgent.slice(0, USER_AGENT_MAX_LENGTH)`. Relire avec `preload('student')`.
5. **Validators** : `scanValidator` et `signValidator` (`vine.string().trim().startsWith('data:image/png;base64,').maxLength(SIGNATURE_MAX_LENGTH)`, plus une regex base64 sur la suite). Messages en français, dans la même forme que `roll_call_validator`.
6. **Limiteurs** : `scanThrottle` et `signThrottle` dans `start/limiter.ts` (`limiter.define`, clé sur `auth.user.id`). Ils passent **après** `middleware.auth()`, pour que la clé soit toujours un utilisateur.
7. **Contrôleur et routes** : le contrôleur reste court. `scan` : valide, autorise `isStudent`, appelle le service, fait `session.put(SIGN_TICKET_SESSION_KEY, ticket)`, répond. `sign` : valide **avant** de lire le ticket (une erreur 422 garde le ticket), lit le ticket, appelle le service, fait `session.forget` (succès ou refus métier), répond. `user` vient toujours de `auth.getUserOrFail()`, l'IP de `request.ip()`, le user agent de `request.header('user-agent')`.
8. **Tests API** (test-developer) : unitaires pour le ticket et l'ordre des refus ; fonctionnels pour les routes (seed S1, C1, C2, apprenant `LEFT`, désactivé), avec `now` simulé pour le code précédent et l'expiration du ticket. Vider le limiteur entre les tests (store mémoire).
9. **Front, appels API** : `api/scan.ts` et ses types.
10. **Front, `SignaturePad`** : canvas en Pointer Events (`setPointerCapture`), résolution `devicePixelRatio` limitée à 2, trait noir, `toDataURL('image/png')`, « Effacer ». Aucun appel API dans ce composant.
11. **Front, pages** : `ScanPage` (lecture de l'URL, scan lancé une seule fois grâce à un `useRef`), `SignatureStep`, `SignatureConfirmation`, `ScanError`, styles mobiles. Route dans `seanceLiveStudentRoutes`. Textes en français, dates avec `utils/dates` (`formatTime`, `formatTimeRange`).
12. **Vérifications** : `node ace test`, `npm run lint`, `npm run typecheck` (api) ; `npm run lint`, `npm run build`, tests front. Démo : S1, F1 fait l'appel et affiche le QR, un téléphone ou un 2ᵉ navigateur scanne, se connecte et signe ; un rescan affiche « déjà signé à HH:MM » ; un apprenant marqué Absent est refusé.
13. `(cd api && graphify update .)` n'est pas utile (pas de graphe dans ce dépôt). Mettre à jour la ligne ESIGN-07 du suivi et le journal de Dev A dans `plan.md`, dont la note sur `ends_at` pour ESIGN-11.

## Risques et points d'attention

- **Téléphone partagé** : le ticket contient `userId` et est comparé à `auth.user.id` à chaque signature. Le logout du socle vide déjà la session, et cette vérification sert de seconde barrière.
- **Course entre signature et clôture (ESIGN-10)** : `sign` verrouille la séance (`forUpdate`). ESIGN-10 devra aussi passer par `lockSeance` pour que les deux s'exécutent l'une après l'autre. À noter pour ESIGN-10.
- **Correction entre scan et signature (ESIGN-09)** : on revérifie le statut à la signature. Un apprenant repassé Absent après son scan ne peut plus signer.
- **Tracé vide** : le serveur ne détecte pas un PNG blanc (question 4). Le front empêche l'envoi, et le formateur garde la main par la correction. Risque faible et assumé.
- **Taille** : le canvas en résolution ×3 sur certains téléphones pourrait dépasser 100 Ko. On limite donc le ratio à 2 et on dessine un trait fin sur fond transparent. Si la limite est dépassée, le front affiche « Signature trop volumineuse, effacez et recommencez. » (message 422 de l'API).
- **StrictMode** : le double `useEffect` en développement enverrait 2 scans (2 sur 5 du limiteur). D'où la garde par `useRef`.
- **Limiteur en mémoire** (choix d'ESIGN-01) : les compteurs sont perdus au redémarrage, et les tests doivent les vider entre eux.
- **IP** : `request.ip()` dépend de `trustProxy` (socle, adresses privées). En dev, le proxy Vite envoie `X-Forwarded-For`.
- **Données personnelles** : la signature, l'IP et le user agent ne sortent jamais dans une réponse (`toApiJson`) ni dans les logs (`reportScanRefusal` ne journalise que des ids et un motif).
- **CSRF** : les deux routes sont en `POST`, et `client.ts` ajoute `X-XSRF-TOKEN`. Le premier POST d'un téléphone qui n'a pas encore le cookie passe d'abord par `/health` (déjà géré).
- **Service worker** : aucune mise en cache de `/api` (règle AGENTS.md). Il n'y a pas de signature hors ligne (hors périmètre, parcours 12-13).
- **Périmètre** : zone A seulement. Le seul fichier du socle touché est `start/limiter.ts` (question 3) ; `roll_call_service.ts` (zone A) ne change que par un `export`. Rien dans `App.tsx`, `client.ts`, `auth/*`, les modèles ni les migrations.
