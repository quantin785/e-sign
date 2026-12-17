```text
Ticket : ESIGN-07
Zone : A
Agent : code-reviewer
Outil : Claude Code
Date : 2026-12-17
Verdict : ✅
```

# Review — ESIGN-07-scan-signature

## Verdict : ✅ Approuvé

C'est le ticket le plus sensible du projet, et la partie sécurité tient : l'apprenant vient toujours de la session, les 6 vérifications sont faites dans l'ordre d'AGENTS.md, le ticket de signature est lié à l'utilisateur, à la séance et à une expiration, et il est vérifié de nouveau sous verrou au moment de signer. On ne peut pas signer sans un scan valide, et une double signature est impossible, même avec deux requêtes simultanées. Je n'ai trouvé **aucun point bloquant**. Les remarques ci-dessous sont des améliorations, à traiter maintenant ou dans un ticket suivant.

Périmètre relu : `git diff` (5 fichiers suivis) et les fichiers non suivis (`api/app/{controllers,services,validators}/scan/`, `api/tests/{unit,functional}/scan/`, `front/src/api/scan*.ts`, `front/src/components/seance/SignaturePad.tsx`, `front/src/pages/apprenant/scan/`). `05-qa.md` n'existait pas encore au moment de la relecture (la QA tourne en parallèle).

Contrôles relancés par le reviewer (`node ace test` n'a pas été relancé, à la demande de l'orchestrateur, qui l'a fait : API 213/213) :
- `front` : `npx vitest run` → **17 fichiers, 179 tests passés** ; `npm run lint` (oxlint) → aucun avertissement.
- `api` : `npm run lint` (eslint) → aucune erreur.

## Points bloquants

Aucun.

## Vérification des points sensibles

| Point | Constat |
|---|---|
| `user_id` depuis `auth.user` | `scan_controller.ts:19` et `:37` passent `auth.getUserOrFail()`. Les validators ne déclarent aucun `userId`, et VineJS ignore les champs non déclarés (T30, T39). |
| Ordre des 6 vérifications | 1 : `middleware.auth()` sur le groupe. 2 : `verifyCode` (`scan_service.ts:61`). 3 à 6 : `assertCanSign` (`:131` à `:142`) dans l'ordre clôturée → appel validé / `ends_at` → inscription `ACTIVE` → `PRESENT`/`LATE` → pas signé. T17 vérifie que c'est le premier refus qui sort. |
| Ticket D3 | `sign_ticket.ts` est pur et testé. `isSignTicketValidFor` vérifie la forme (la session vient de la base), l'utilisateur, la séance de l'URL et l'expiration (bornes incluses). |
| Consommation du ticket | `scan_controller.ts:31` valide le corps **avant** de lire le ticket et avant le `try` : un 422 garde le ticket (T44). Le `finally` (`:44`) le supprime après un succès ou après n'importe quel refus (T42, T45). Le 403 de rôle et le 429 du limiteur arrivent avant : le ticket n'est pas touché. |
| Signer sans scan | Impossible : seul `scan` crée le ticket, et `sign` refuse avant toute écriture si le ticket n'est pas valide (T20, T41 à T43). |
| Transaction et verrou | `lockSeance` (`FOR UPDATE` sur la séance), puis la ligne d'émargement en `forUpdate()` (`scan_service.ts:151`), puis `assertCanSign` de nouveau dans la transaction. T24 lance 5 fois deux signatures simultanées : une seule passe, l'autre reçoit `AlreadySignedException`. |
| Heure serveur | `signedAt: now` avec `now = DateTime.now()` côté serveur. Le client n'envoie aucune date. |
| IP et UA | `request.ip()` (`trustProxy: isPrivateAddress` dans le socle). Le user agent est tronqué à `USER_AGENT_MAX_LENGTH = 255`, nul s'il est absent (T19). |
| Validation de la signature | Préfixe `data:image/png;base64,`, longueur au plus `100 * 1024`, puis regex base64. La regex est linéaire (pas de ReDoS) et VineJS s'arrête à la première règle en échec : la regex ne tourne jamais sur plus de 100 Ko. |
| Limiteurs | `start/limiter.ts` : clé `scan_<userId>` / `sign_<userId>`. Ils sont placés sur la route, après le `middleware.auth()` du groupe. Sinon `getUserOrFail` lèverait une erreur et T38 / T48 (compteurs par apprenant) échoueraient. |
| CSRF | Deux routes `POST` et le Shield global. T37 couvre « sans jeton » et « faux jeton » sur les deux routes. |
| Fuites | Les réponses passent par `toApiSeance` et `emargement.toApiJson()`, qui ne contiennent ni signature, ni IP, ni UA, ni e-mail (T40). `reportScanRefusal` ne journalise que `seanceId`, `studentId` et `reason` (T7). |
| Signalement | Uniquement dans `scan`, uniquement pour les refus 3 à 5 (`refusalReasonOf`). Rien pour 2, 6 ni à la signature (T11, T16, T21, T22). |
| Front sans règle métier | Les messages de refus viennent de l'API. Le front contrôle seulement la forme des paramètres d'URL et le tracé vide (contrôle de saisie, plan Q4). Tous les appels passent par `src/api/scan.ts`. |
| Scan unique sous StrictMode | Garde `hasScannedRef` (`ScanPage.tsx:75-82`). T51 monte la page sous `<StrictMode>` et compte une seule requête. |
| Retour au scan après connexion | Socle inchangé : `RequireRole` → `/login?redirect=…`, puis `LoginPage` filtre la redirection avec `getSafeRedirect`. `client.ts` redirige un 401 vers `/login?redirect=<pathname+search>` (même origine). T49 couvre ce parcours avec la vraie page. |
| Périmètre | Côté socle, seul `api/start/limiter.ts` change. `roll_call_service.ts` ne change que par l'`export` d'`activeEnrollments`. Côté front, `routes/seanceLive.tsx` et `seance.css` (zone A). Aucun modèle, migration, `App.tsx`, `client.ts` ni `auth/*` modifié. |
| Couleurs | Les ajouts de `seance.css` n'utilisent que des variables (`--color-*-soft`, `--color-surface`…). `999px` est un rayon (et non une couleur), déjà utilisé par `.roll-call__step`. |
| Doublons avec ESIGN-05/06 | Le code réutilise `findSeanceWithRelations`, `lockSeance`, `activeEnrollments`, `QrService.verifyCode`, `toApiSeance`, `Button`, `Alert` et `utils/dates`. Il reste une petite redite, voir l'amélioration n° 1. |

### Correction du test T12 par l'orchestrateur

`api/tests/unit/scan/scan_service.spec.ts:144-159` : le code est calculé par `currentCodeOf(seance, now)` **avant** `closeSeanceInDatabase`. C'est nécessaire, car `QrService.getCurrentCode` refuse une séance clôturée (ESIGN-06). Le scan se fait ensuite au même `now`, sur la séance clôturée en base, avec un code qui reste valide pour `verifyCode` (le QR n'expire qu'à `ends_at`). Cela correspond à la préparation décrite dans `02-tests.md` (« le code reste valide pour `verifyCode` »). Les assertions n'ont pas changé : `ScanSeanceClosedException` et un signalement `SEANCE_CLOSED` pour S1 et A. **Le test n'est pas affaibli** : il vérifie toujours la vérification 3a avec un QR valide.

## Améliorations conseillées

1. `api/app/services/scan/scan_service.ts:132` : `now.toMillis() > seance.endsAt.toMillis()` réécrit `isAfter` de `qr_service.ts:145`, qui reste privé. On peut l'exporter (ou le déplacer dans un petit utilitaire `seance_live`) et écrire `isAfter(now, seance.endsAt)`. Le geste est petit, mais c'est la même règle « après `ends_at` » à deux endroits.
2. `api/app/validators/scan/scan_validator.ts:58` : le nom `useMessages` fait penser à un hook React pour un débutant qui passe du front à l'API. `withFrenchMessages` ou `overrideMessages` serait plus clair. Le même procédé existe déjà dans `roll_call_validator.ts:44`. Avec deux usages, la skill accepte la redite, mais il faudra une fonction commune au troisième validator.
3. `api/app/services/scan/scan_service.ts:131-133` : la vérification 3 (« séance ouverte ») suppose qu'un appel validé implique `status = OPEN`. C'est vrai aujourd'hui (`openSeance` dans `validateRollCall`). Pour la lecture, on peut l'écrire franchement (`if (seance.status !== 'OPEN' || seance.rollCallValidatedAt === null)`), ou ajouter un commentaire d'une ligne qui le dit.
4. `api/app/services/scan/scan_service.ts:34` : `SIGNABLE_STATUSES` est typé `string[]`. `const SIGNABLE_STATUSES: Emargement['status'][] = ['PRESENT', 'LATE']` documente le contrat et ferait échouer le typecheck si un statut était renommé.
5. `front/src/pages/apprenant/scan/ScanPage.tsx:73-82` : la garde `hasScannedRef` et l'état initial ne tiennent pas compte d'un **changement** des paramètres de l'URL dans la même instance de page. Dans la pratique, l'appareil photo ouvre une nouvelle navigation et le cas ne se produit pas. Si l'on veut s'en protéger : garder la dernière requête lancée (`lastScanKeyRef.current = \`${seanceId}:${code}\``), ou poser `key={location.search}` sur la page.
6. `front/src/components/seance/SignaturePad.tsx:88-96` :
   - `role="img"` annonce le canvas comme une image fixe, alors que c'est une zone interactive. Il suffit de relier l'indication avec `aria-describedby` (« Signez avec le doigt ») et d'enlever `role="img"`, ou de garder `role="img"` en précisant le geste dans `aria-label`. Il n'existe pas d'alternative au clavier. C'est acceptable dans ce cas, puisque le formateur peut corriger à la main (ESIGN-09), mais il faut le mentionner dans la soutenance.
   - Pendant l'envoi, le bouton « Effacer » est désactivé mais le canvas accepte encore le tracé. Un trait ajouté à ce moment n'est pas envoyé, et le cas reste sans conséquence. Pour plus de cohérence : ignorer `startStroke` quand `disabled`.
7. `api/app/controllers/scan/scan_controller.ts:44` : le `finally` supprime aussi le ticket après une erreur inattendue (500). C'est le bon choix par défaut (échec sûr, il suffit de rescanner). Une phrase dans le JSDoc éviterait qu'on « corrige » ce comportement plus tard.
8. `plan.md` (étape 13 du plan) : le journal de Dev A et la ligne ESIGN-07 du suivi ne sont pas encore à jour. Il faut y écrire les deux consignes laissées aux tickets suivants : ESIGN-10 doit clôturer via `lockSeance` pour se sérialiser avec `sign`, et ESIGN-11 doit faire suivre `qr.expires_at` si `ends_at` est reculé.

## Points positifs

- Le service se lit de haut en bas : `scan` puis `sign`, la vérification commune `assertCanSign` sans imbrication, des retours anticipés, et des exceptions nommées d'après la règle (`NotMarkedPresentException`, `SeanceClosedDuringSignException`…).
- Le message « déjà signé » donne l'heure de Paris, formatée côté serveur. Le front n'a aucun calcul de fuseau à faire.
- `sign_ticket.ts` est une petite unité pure, bien isolée et testée à ses bornes (expiration incluse, valeur mal formée lue en session).
- Le contrôleur reste court et explique les choix qui ne se voient pas dans le code (422 qui garde le ticket, consommation dans le `finally`).
- Les tests sont lisibles : leurs titres renvoient aux règles (R1, D3, D5, parcours 17). La concurrence est testée pour de vrai, avec 5 essais `Promise.allSettled`. T40 vérifie l'absence de données personnelles dans les réponses.
- Le front sépare bien les rôles : `api/scan.ts` fait les appels, `ScanPage` gère les états, `SignatureStep`, `SignatureConfirmation` et `ScanError` affichent, et `SignaturePad` n'appelle jamais l'API. Le canvas limite la densité à ×2 pour rester sous les 100 Ko, utilise les Pointer Events avec `setPointerCapture` et `touch-action: none`.
- Le ticket n'ajoute aucune dépendance (canvas natif).

## Verdict : ✅ Approuvé
