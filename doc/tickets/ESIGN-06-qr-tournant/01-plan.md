```text
Ticket : ESIGN-06
Zone : A
Agent : ticket-planner
Outil : Claude Code
Date : 2026-12-17
```

# ESIGN-06-qr-tournant — QR tournant affiché après l'appel

Branche : `feat/ESIGN-06-qr-tournant` (basée sur ESIGN-05) · Dev A · zone A.

## Besoin

Une fois l'appel validé, le formateur de la séance en cours (ou l'admin) affiche le QR de la séance. Le serveur crée un seul QR par séance, avec un secret aléatoire qui reste en base. Le code affiché est un HMAC du secret et de la fenêtre de `QR_ROTATION_SECONDS` (30 s). Le serveur accepte le code de la fenêtre courante et celui de la précédente. Le QR encode l'URL `/scan?seance=<id>&code=<code>`. Côté front, la page plein écran `/formateur/seances/:id/qr` est faite pour le projecteur : elle se rafraîchit à chaque nouvelle fenêtre (hook `useRotatingQr`) et affiche un compte à rebours calé sur l'heure du serveur. ESIGN-06 expose aussi `verifyCode`, que réutilisera le scan (ESIGN-07).

## Type

Feature (API + front).

## Questions ouvertes

Chaque question a une hypothèse par défaut : le développement peut avancer avec elle.

1. **Où lire `QR_ROTATION_SECONDS` ?** La convention (4.2) veut une lecture unique dans `api/config/*`, et aucun fichier de config QR n'existe.
   → hypothèse retenue : on **crée** `api/config/qr.ts` (`api/config` appartient à A, nouveau fichier, aucun fichier existant n'est modifié). Il exporte `rotationSeconds = env.get('QR_ROTATION_SECONDS', 30)` et refuse au démarrage une valeur ≤ 0 ou non entière.
2. **Durée de vie (`expires_at`).**
   → hypothèse retenue : `expires_at = seance.ends_at`, comme sur la maquette (« Valide jusqu'à 12:30 »). Après cette heure, aucun code n'est accepté et aucun code n'est délivré. La prolongation (« Prolonger de 15 min », `QR_EXTEND_MINUTES`) reste **hors périmètre** (décision D9).
3. **Statut HTTP de `POST /qr` quand le QR existe déjà.**
   → hypothèse retenue : la route est idempotente et renvoie **toujours `200`** avec le même corps (`QrDisplay`), que le QR vienne d'être créé ou non. Le secret n'est jamais régénéré.
4. **Admin hors de la séance en cours.** `SeancePolicy.act` autorise l'admin sur toutes les séances.
   → hypothèse retenue : on garde la policy du socle. Le **service** refuse pour tout le monde (admin compris) une séance `CLOSED`, un appel non validé et un QR expiré. On reprend ainsi la logique d'ESIGN-05 (question 5).
5. **URL complète ou chemin ?** Le front et l'API ont la même origine (AGENTS.md).
   → hypothèse retenue : l'API renvoie `scanPath` (`/scan?seance=12&code=…`) et le front le préfixe avec `window.location.origin`. Aucune URL n'est écrite en dur et `APP_URL` n'est pas nécessaire.
6. **Parcours 4c (« QR régénéré ») et 4e (un QR par groupe).**
   → hypothèse retenue : les deux sont hors périmètre. Il y a un seul QR par séance et la rotation est automatique ; 4e est déjà exclu par plan.md (section 5). Le parcours 4d (Teams, tablette) est couvert, car la page plein écran marche sur n'importe quel écran partagé.
7. **Partie « Signatures en direct » de la maquette 2.3.**
   → hypothèse retenue : elle relève d'ESIGN-08. La page QR ne montre que le QR, le titre, l'horaire, le compte à rebours, « Valide jusqu'à HH:mm », un bouton « Plein écran » (API Fullscreen du navigateur) et un lien de retour vers l'appel.

## Règles métier concernées

- R3 formateur : le QR n'existe que pour la séance en cours, seulement **après la validation de l'appel**, avec **un seul QR par séance** (`UNIQUE(seance_id)` en base) et un code qui change toutes les 30 s.
- R1 formateur : le formateur n'agit que sur **sa** séance (403 sinon). L'admin passe par `SeancePolicy.act`.
- R10 formateur et AGENTS.md : une séance clôturée refuse le QR.
- Sécurité : le secret ne sort jamais du serveur. Seul le **code courant** est renvoyé. Les codes sont comparés à temps constant. `created_by` vient de `auth.user`. Le CSRF s'applique au `POST` et le `GET` n'écrit rien.
- D3 : le code ne sert qu'au scan, et ESIGN-07 délivrera ensuite un ticket de signature. ESIGN-06 n'a donc besoin que de `verifyCode`.
- Heure du serveur : la fenêtre et le temps restant sont calculés par le serveur. Le front ne s'appuie pas sur l'horloge du PC pour savoir quand changer de code.

## Critères d'acceptation

API :
- [ ] `POST /api/seances/:id/qr` avant la validation de l'appel → `409 { message: "Validez l'appel avant d'afficher le QR." }`, sans créer de ligne dans `qr_codes`.
- [ ] Après validation, `POST` → `200 QrDisplay` et une ligne `qr_codes` avec `secret` aléatoire (32 octets), `expires_at = ends_at` et `created_by = auth.user.id`.
- [ ] Un second `POST` (ou deux en même temps) → `200`, toujours une seule ligne, avec le même secret et le même code dans la même fenêtre.
- [ ] `GET /api/seances/:id/qr/current` → `200 QrDisplay`. Il renvoie `404 { message: "Le QR de cette séance n'a pas encore été affiché." }` tant qu'aucun `POST` n'a été fait, et il n'écrit rien.
- [ ] Les réponses ne contiennent jamais le `secret` (on vérifie que le JSON ne l'inclut pas).
- [ ] Refus : 401 sans session ; 404 pour une séance inconnue ; 403 pour F2 sur S1, pour un apprenant, ou pour F1 hors de la séance en cours ; 409 « La séance est clôturée. » si `CLOSED` ; 409 « La séance est terminée : le QR n'est plus valide. » après `expires_at`. Tout cela vaut pour le `POST` comme pour le `GET`.
- [ ] `POST` sans en-tête CSRF → refusé par Shield.
- [ ] Le code change quand la fenêtre change : deux appels à 30 s d'écart (horloge simulée) donnent deux codes différents.
- [ ] `secondsRemaining` vaut `rotationSeconds - (secondes écoulées depuis le début de la fenêtre)` et reste entre 1 et `rotationSeconds`.

Service (`verifyCode`) :
- [ ] Il accepte le code de la fenêtre courante et celui de la fenêtre précédente.
- [ ] Il refuse un code de deux fenêtres en arrière (plus de 60 s), un code d'une fenêtre future, un code d'une autre séance, un code de mauvaise longueur ou vide, un code après `expires_at`, et une séance sans QR. Il renvoie alors `false`, sans lever d'exception.

Front :
- [ ] Après validation de l'appel, `RollCallPage` affiche un lien « Afficher le QR » vers `/formateur/seances/:id/qr`, sauf si la séance est `CLOSED`. Le lien apparaît aussi à la réouverture d'un appel déjà validé.
- [ ] `/formateur/seances/:id/qr` est plein écran, sans en-tête (`seanceLiveFullscreenRoutes`), accessible aux rôles FORMATEUR et ADMIN.
- [ ] La page appelle `POST /qr` une fois, puis `GET /qr/current` à chaque nouvelle fenêtre, après `secondsRemaining` + une petite marge et non toutes les 30 s fixes. Le QR affiché encode `origin + scanPath`.
- [ ] Le compte à rebours « Nouveau code dans N s » diminue chaque seconde, avec une barre de progression. « Valide jusqu'à HH:mm » est affiché à l'heure de Paris.
- [ ] Sur un 403, 404 ou 409, le rafraîchissement s'arrête, le message de l'API s'affiche avec un lien de retour vers l'appel, et aucun QR n'est montré. Sur une erreur réseau, un message s'affiche et la page réessaie toutes les 5 s.
- [ ] Le rafraîchissement s'arrête quand on quitte la page (aucun timer ne reste actif).

## Fichiers impactés

| Fichier | Action | Rôle |
|---|---|---|
| `api/config/qr.ts` | créer | lecture unique de `QR_ROTATION_SECONDS` (30 par défaut, validée) |
| `api/app/services/seance_live/qr_service.ts` | créer | `QrService` : `createOrGet`, `getCurrentCode`, `verifyCode` ; fonctions pures `windowIndexAt`, `computeCode` |
| `api/app/services/seance_live/qr_errors.ts` | créer | `RollCallNotValidatedException` (409), `QrNotCreatedException` (404), `QrExpiredException` (409) |
| `api/app/controllers/seance_live/qr_controller.ts` | créer | `store` (POST) et `current` (GET) : séance → policy `act` → service → JSON |
| `api/start/routes/seance_live.ts` | modifier | ajoute les 2 routes du contrat dans le groupe existant |
| `api/tests/unit/seance_live/qr_service.spec.ts` | créer (test-developer) | fenêtres, HMAC, `verifyCode`, idempotence |
| `api/tests/functional/seance_live/qr_store.spec.ts`, `qr_current.spec.ts` | créer (test-developer) | routes, droits, CSRF, absence du secret |
| `front/src/api/seanceLive.ts` | modifier | type `QrDisplay`, `createQr`, `getCurrentQr` |
| `front/src/hooks/useRotatingQr.ts` | créer | POST puis GET à chaque fenêtre, compte à rebours, arrêt sur erreur |
| `front/src/components/seance/QrCodeImage.tsx` | créer | `QRCode.toDataURL(url)` → `<img alt>` (pas d'appel API) |
| `front/src/components/seance/QrCountdown.tsx` | créer | « Nouveau code dans N s » + barre + « Valide jusqu'à » |
| `front/src/pages/formateur/seance/QrPage.tsx` | créer | page plein écran du projecteur |
| `front/src/routes/seanceLive.tsx` | modifier | ajoute `{ path: '/formateur/seances/:id/qr', element: <QrPage /> }` dans `seanceLiveFullscreenRoutes` |
| `front/src/pages/formateur/seance/RollCallPage.tsx` | modifier | lien « Afficher le QR » après validation |
| `front/src/components/seance/seance.css` | modifier | styles `.qr-page__*` (grand QR centré, fond blanc, contraste) |
| tests front (`*.test.ts(x)` à côté des fichiers) | créer (test-developer) | hook (timers simulés), page, lien de l'appel |

Aucun fichier du socle n'est touché (migrations, modèles, `App.tsx`, `api/types.ts`, `client.ts`, `components/ui`, layouts, `index.css`, `start/routes.ts`).

**Dépendance** : `qrcode` et `@types/qrcode` (front) arrivent par la PR `chore/dependances-zone-a`, fusionnée dans la branche avant le développement. Elles servent à générer l'image du QR dans le navigateur ; c'est la seule librairie ajoutée. Rien n'est ajouté côté API : `node:crypto` suffit (`randomBytes`, `createHmac`, `timingSafeEqual`).

## Modèle de données

Aucun changement. On utilise la table `qr_codes` existante (`seance_id` UNIQUE, `secret`, `expires_at`, `created_by`, timestamps) et le modèle `QrCode`, dont le `secret` n'est jamais sérialisé (test socle U4).

## Contrat (formats propres à la zone A)

```ts
// POST /api/seances/:id/qr  et  GET /api/seances/:id/qr/current  → 200
type QrDisplay = {
  seanceId: number
  code: string            // code de la fenêtre courante (16 caractères base64url)
  scanPath: string        // `/scan?seance=${seanceId}&code=${code}` (valeurs encodées)
  rotationSeconds: number // QR_ROTATION_SECONDS
  secondsRemaining: number// secondes avant le prochain code, calculées par le serveur (1..rotationSeconds)
  expiresAt: string       // ISO, = ends_at de la séance
}
// Erreurs : { message } (401, 403, 404, 409)
```

## Conception du service (`qr_service.ts`)

- `QR_VALIDITY_WINDOWS = 2` (la fenêtre courante et la précédente) et `QR_CODE_LENGTH = 16`.
- `windowIndexAt(now) = Math.floor(now.toMillis() / (rotationSeconds * 1000))` : les fenêtres sont calées sur l'heure Unix du serveur.
- `computeCode(secret, windowIndex) = createHmac('sha256', secret).update(String(windowIndex)).digest('base64url').slice(0, QR_CODE_LENGTH)`.
- `createOrGet(seanceId, createdBy: User, now = DateTime.now())` : `db.transaction` et `forUpdate` sur la séance, comme dans ESIGN-05. On vérifie dans cet ordre : `CLOSED` (on réutilise `SeanceClosedException` de `roll_call_errors.ts`), appel non validé, `now > ends_at` (expiré). Si un `QrCode` existe déjà pour la séance, on le renvoie ; sinon on le crée avec `randomBytes(32).toString('base64url')`. Le verrou sur la séance règle la concurrence entre deux `POST`, et `UNIQUE` sert de filet de sécurité. La fonction renvoie `toQrDisplay(qr, now)`.
- `getCurrentCode(seance, now = DateTime.now())` : mêmes contrôles `CLOSED` et expiré, puis `QrNotCreatedException` si le QR n'existe pas, puis `toQrDisplay`.
- `verifyCode(seanceId, code, now = DateTime.now()): Promise<boolean>` est la **fonction publique pour ESIGN-07**. Elle renvoie `false` si la séance n'a pas de QR, si `now > expiresAt` ou si la longueur ne correspond pas. Sinon, elle compare `code` avec le code des fenêtres `w` et `w - 1` par `timingSafeEqual` sur des `Buffer`, et compare toujours les deux fenêtres, sans s'arrêter au premier résultat. Elle ne vérifie **pas** le statut de la séance ni l'appel : ESIGN-07 le fait dans l'ordre de AGENTS.md, étape 5.
- Le paramètre `now` permet des tests sans attendre 30 s.

## Étapes

1. **Config** : `api/config/qr.ts` (question 1).
2. **Service et erreurs** : `qr_errors.ts`, puis `qr_service.ts` (fonctions pures, puis `createOrGet`, `getCurrentCode`, `verifyCode`). Tests unitaires avec un `now` simulé.
3. **Contrôleur et routes** : `QrController.store` et `current`. Chaque action utilise `findSeanceWithRelations` (de `roll_call_service.ts`), puis `bouncer.with(SeancePolicy).authorize('act', seance)`, puis le service. `store` passe `auth.getUserOrFail()`. On ajoute les 2 routes à `start/routes/seance_live.ts` (groupe `/api`, `auth`, `id` numérique). Tests fonctionnels : droits, CSRF, idempotence, absence du secret.
4. **Front, API** : type `QrDisplay`, `createQr` (`apiPost`) et `getCurrentQr` (`apiGet`) dans `api/seanceLive.ts`.
5. **Front, hook** `useRotatingQr(seanceId)`. Il renvoie `{ qr, secondsRemaining, error, isLoading }`. Il commence par `createQr`, puis programme un `setTimeout` de `secondsRemaining * 1000 + QR_REFRESH_MARGIN_MS` (500 ms) qui appelle `getCurrentQr`. Un `setInterval` d'une seconde décrémente le compteur affiché, qui repart de la valeur serveur à chaque réponse. Sur une `ApiError` 401, 403, 404 ou 409, le hook s'arrête et expose l'erreur. Sur une erreur réseau (statut 0), il réessaie après `QR_RETRY_DELAY_MS` (5000). Les timers sont nettoyés au démontage et au changement d'id.
6. **Front, composants** : `QrCodeImage` (prop `url`, `useEffect` → `QRCode.toDataURL(url, { margin: 1, width })`, `<img alt="QR code de la séance">`) et `QrCountdown` (props `secondsRemaining`, `rotationSeconds`, `expiresAt`, avec `formatTime` de `utils/dates`).
7. **Front, page et routes** : `QrPage` (chargement, erreur avec lien « ← Retour à l'appel », QR avec l'URL `window.location.origin + scanPath`, bouton « Plein écran » qui appelle `document.documentElement.requestFullscreen()` s'il existe), entrée dans `seanceLiveFullscreenRoutes`, styles dans `seance.css`.
8. **Lien depuis l'appel** : dans `RollCallPage`, `Link` « Afficher le QR » (style bouton) quand `seance.rollCallValidatedAt && seance.status !== 'CLOSED'`. C'est une condition d'affichage : c'est le serveur qui décide de l'accès.
9. **Vérifications** : `node ace test`, `npm run lint`, `npm run typecheck` (api) ; `npx vitest run`, `npm run lint`, `npm run build` (front). Démo sur S1 du seed : POST avant l'appel → 409 ; appel validé → le QR s'affiche et change toutes les 30 s ; F2 → 403 ; `verifyCode` avec `now + 61 s` → `false`.

## Risques et points d'attention

- **Secret** : il est stocké en clair dans `qr_codes.secret`, colonne jamais sérialisée. Le contrôleur ne renvoie que `toQrDisplay`, jamais le modèle. Le secret ne doit apparaître ni dans les logs ni dans les messages d'erreur.
- **Temps constant** : `timingSafeEqual` lève une exception si les longueurs diffèrent. On teste donc la longueur avant (cette information ne révèle rien). On n'utilise jamais `===` sur un code.
- **Horloge** : le compte à rebours repart de la valeur serveur à chaque réponse. Un écart d'horloge du PC n'a donc aucun effet, et l'acceptation du code précédent couvre la latence (jusqu'à 60 s de validité).
- **Concurrence** : le verrou `forUpdate` sur la séance et `UNIQUE(seance_id)` garantissent un seul QR, même avec deux onglets.
- **Fenêtre d'action** : `SeancePolicy.act` s'arrête à `ends_at` pour le formateur, comme `expires_at`, ce qui est cohérent. Si ESIGN-09/10 élargissent la fenêtre, le QR reste limité à `ends_at`.
- **Admin** : il peut afficher le QR de n'importe quelle séance dont l'appel est validé, non clôturée et non expirée (question 4).
- **Lisibilité au projecteur** : QR grand (environ 70 % de la hauteur), fond blanc, marge minimale. Le QR doit rester scannable à quelques mètres.
- **Tests front** : `qrcode` est simulé dans les tests (`vi.mock`), et les timers sont simulés avec `vi.useFakeTimers()`.
- **Seed** : aucun QR n'est présent (test socle). La démo part de S1 avec l'appel à faire.
