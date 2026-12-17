```text
Ticket : ESIGN-06
Zone : A
Agent : code-reviewer
Outil : Claude Code
Date : 2026-12-17
Verdict : 🔁
```

# Review — ESIGN-06-qr-tournant

## Verdict : 🔁 Changements demandés

La partie sécurité et métier est solide : rien de bloquant côté API ni dans le hook. Il y a **un seul point bloquant**, et il est petit : quatre couleurs écrites en dur dans `seance.css`, ce que la convention du thème interdit. Il se corrige en quelques minutes. Les autres remarques sont des améliorations.

Périmètre relu : `git diff` (10 fichiers modifiés) et les fichiers non suivis de la branche `feat/ESIGN-06-qr-tournant` (base ESIGN-05). `05-qa.md` n'existait pas encore pendant cette review : la QA tournait en parallèle.

## Contrôles lancés (Node 24)

- `api` : `node ace test`, lancé trois fois.
  - **1re exécution : 162 passés, 3 échoués.** Parmi eux, T11 (`qr_service.spec.ts:199`, `countAfterRefusal` différent de 0). Ces tests comptent **toutes** les lignes `qr_codes` (`countQrCodes()` sans id) alors que la QA utilisait la même base au même moment : ce n'est pas un défaut du code (voir l'amélioration n° 1).
  - **2e et 3e exécutions : 165 passés (165).**
- `api` : `npm run lint` et `npm run typecheck` → code de sortie 0.
- `front` : `npx vitest run` → **159 tests passés (159)** ; `npm run lint` (oxlint) → code de sortie 0 ; `npm run build` → OK.

## Points bloquants

- `front/src/components/seance/seance.css:257`, `:263`, `:269`, `:317` : **couleurs en dur** (`#fef3c7`, `#fee2e2`, `#dbeafe`, `#ffffff`). Le thème du socle (`front/src/index.css`, l. 1-5) dit : « Les couleurs et tailles sont des variables : les pages les réutilisent au lieu de les recopier ». La skill demande aussi « pas de valeurs magiques ». Avant ce ticket, `seance.css` n'avait aucune couleur en dur. Le résultat est aussi incohérent : « Présent » utilise encore `var(--color-present-soft)` (l. 251), alors que Retard, Absent et Excusé ont une teinte en dur.
  → Correction proposée :
  - `.qr-page` (l. 317) : `background: var(--color-surface);` (c'est exactement `#ffffff`) ;
  - boutons de statut (l. 257 à 269) : revenir à `var(--color-late-soft)`, `var(--color-absent-soft)` et `var(--color-excused-soft)`. Si la maquette 2.2 exige une teinte plus marquée, ne pas recopier la valeur dans la règle : la déclarer **une fois**, nommée, en tête de `seance.css` (`index.css` est un fichier du socle de B, figé), puis demander à B de la reporter dans le thème :
    ```css
    /* Teintes plus marquées des boutons de statut sélectionnés (maquette 2.2), à reporter dans index.css. */
    .status-picker {
      --status-late-selected: #fef3c7;
      --status-absent-selected: #fee2e2;
      --status-excused-selected: #dbeafe;
    }
    ```
    et traiter Présent de la même façon pour que les quatre boutons soient cohérents.

## Améliorations conseillées

1. **Tests API fragiles quand la base est partagée.** `countQrCodes()` sans id apparaît 14 fois dans `qr_service.spec.ts`, `qr_store.spec.ts` et `qr_current.spec.ts` (ex. T9, T10, T11, T14, T22, T28 à T34, T36). Il compte toute la table, donc il suffit d'une ligne laissée par un autre processus pour faire échouer le test, comme lors de la 1re exécution ci-dessus (même cause que l'amélioration n° 3 d'ESIGN-05). → Utiliser `countQrCodes(seance.id)` quand il n'y a qu'une séance en jeu ; garder le compte global uniquement pour « séance inconnue » (T34).
2. **Titre et horaire absents de la page du QR.** `front/src/pages/formateur/seance/QrPage.tsx:28-52` : la question 7 du plan et la maquette 2.3 prévoient le titre de la séance et l'horaire. La page n'a ni l'un ni l'autre, et n'a même pas de `<h1>`, ce qui gêne l'accessibilité et le repérage au projecteur. Ce n'est pas dans les critères d'acceptance, donc ce point n'est pas bloquant. → Au minimum, ajouter un `<h1>` (« QR de la séance »). Pour le titre réel, il faut soit ajouter `title`, `startsAt` et `endsAt` à `QrDisplay` (format propre à la zone A, à noter dans le plan), soit appeler `getRollCall`.
3. **Promesses rejetées sans gestion d'erreur.**
   - `front/src/components/seance/QrCodeImage.tsx:20` : `QRCode.toDataURL(...)` n'a pas de `.catch`. En cas d'échec, l'image reste vide sans message et une « unhandled rejection » part dans la console.
   - `QrPage.tsx:16` : `requestFullscreen()` renvoie une promesse, qui est rejetée si le navigateur refuse (iframe, permissions). → `document.documentElement.requestFullscreen().catch(() => {})`, avec un commentaire d'une ligne (« le plein écran est un confort : un refus n'empêche pas d'afficher le QR »).
4. **Erreur gardée après un changement d'id.** `front/src/hooks/useRotatingQr.ts:33-78` : l'effet ne remet pas `error` à `null` quand `seanceId` change. Le message de la séance précédente reste donc affiché et `isLoading` vaut `false` jusqu'à la première réponse. Le cas est rare (même composant, id différent), mais `setError(null)` au début de l'effet suffit.
5. **Deux sources pour la fin de validité.** `qr_service.ts:142` refuse selon `seance.endsAt`, alors que `verifyCode` (l. 121) regarde `qr.expiresAt`, recopié à la création. Si ESIGN-11 permet à l'admin de modifier `ends_at` d'une séance dont le QR existe déjà, les deux divergent : la page affichera le code alors que le scan le refusera, ou l'inverse. Rien à changer aujourd'hui. → Le noter dans le plan, ou en commentaire, pour ESIGN-07 et ESIGN-11.
6. **Tests front un peu faibles.**
   - `QrPage.test.tsx:160-170` (T53, variante) : `if (fullscreenButton) fireEvent.click(...)` est une assertion conditionnelle, donc le test passe aussi si le bouton s'affiche sans API. → Vérifier explicitement `expect(screen.queryByRole('button', { name: /Plein écran/ })).not.toBeInTheDocument()`.
   - `QrPage.test.tsx:144` : `document.documentElement.requestFullscreen = requestFullscreen` n'est jamais remis à son état initial. Les deux tests T53 dépendent donc de leur ordre. → Le supprimer dans `afterEach`.
   - `RollCallPage.test.tsx:330-331` (T97) : après la navigation vers la page du QR, les vérifications « pas de bouton Valider » et « pas de Tous présents » passent à coup sûr, puisque la page de l'appel n'est plus affichée. → Les supprimer : `expectQrPage()` et le nombre de `POST validate` suffisent.
7. **Lisibilité des helpers de test** (`api/tests/unit/seance_live/roll_call_fixtures.ts`).
   - `freezeNowAt(Date.now())()` dans les `teardown` (`qr_store.spec.ts:42`, `qr_current.spec.ts:36`) est difficile à lire pour un débutant : on fige l'horloge pour l'annuler aussitôt. → Exporter un `restoreClock()` explicite.
   - `captureError(...): Promise<any>` (l. 223) contredit « pas de `any` ». → `Promise<unknown>`, avec un `assert.instanceOf` qui fait le reste.
   - Les helpers QR (`countQrCodes`, `readQr`, `QR_WINDOW_MS`…) sont rangés dans `roll_call_fixtures.ts`, dont le nom ne les annonce pas. Un `qr_fixtures.ts` serait plus facile à trouver (optionnel).
8. **Colonne « Action » vide.** `RollCallPage.tsx:210` : la colonne réservée à ESIGN-09 affiche un en-tête « Action » sans contenu sur ordinateur. C'est fidèle à la maquette, mais c'est du code « au cas où ». → Acceptable si l'équipe le veut pour la démo ; sinon, l'ajouter avec ESIGN-09.

## Vérification des adaptations de tests demandées

- **`RollCallPage.test.tsx`** (alignement sur la maquette 2.2, validé par l'utilisateur). Le comportement a changé : la confirmation ouvre maintenant la page du QR, au lieu d'afficher « Appel validé à HH:MM » sur place. Les adaptations suivent ce changement **sans affaiblir** ce qui reste vérifiable :
  - T94, T96 et T100 vérifient toujours l'ordre `PUT` puis `POST validate`, le jeton CSRF, l'anti double clic et la relance après un échec ;
  - le filtre `!request.url.endsWith('/qr')` de `writeRequests` n'exclut que le `POST /qr` envoyé par la page du QR après la navigation, ce qui est légitime ;
  - la lecture seule à la réouverture d'un appel validé reste couverte par T101 et T55 ;
  - le compteur « Sans statut », sorti des cartes, est toujours vérifié (T87, T90) sous sa nouvelle forme ;
  - seules les vérifications de T97 sur l'état affiché après la validation (« Retard » renvoyé par l'API) ont disparu, parce que cet écran n'existe plus. Ce n'est pas un affaiblissement (voir aussi l'amélioration n° 6).
- **`QrPage.test.tsx` T50 et T53.** Les versions actuelles correspondent à l'énoncé de `02-tests.md`.
  - T50 vérifie que le compte à rebours baisse (2 s et `aria-valuenow`), que le `GET` part après la fin de la fenêtre et que l'image encode le nouveau code (`src` comprise).
  - T53 vérifie l'indicateur de chargement, l'absence de QR avant la réponse et un seul appel à `requestFullscreen`.
  - Rien n'est affaibli, sauf la variante de T53, qui n'affirme rien (amélioration n° 6).
  - L'appel du `GET` à `secondsRemaining × 1000 + 500 ms`, pas avant, est vérifié à la milliseconde près par T43 (hook).

## Points positifs

- **Secret** : il vient de `randomBytes(32)` et n'est jamais renvoyé. Le contrôleur ne renvoie que `toQrDisplay`, jamais le modèle, et `serializeAs: null` protège quand même le `toJSON`. Aucun log n'existe, et aucun message d'erreur ne contient le secret : les erreurs 500 sont masquées par le handler du socle. T6, T24 (corps **et** en-têtes) et T35 le vérifient.
- **HMAC et troncature** : HMAC-SHA256 du numéro de fenêtre, tronqué à 16 caractères base64url (96 bits), avec des constantes nommées (`QR_SECRET_BYTES`, `QR_CODE_LENGTH`).
- **`verifyCode`** est prêt pour ESIGN-07 :
  - elle teste la longueur **en octets** avant `timingSafeEqual`, donc aucune exception possible, même avec un caractère accentué (T19) ;
  - elle compare toujours les deux fenêtres ;
  - elle renvoie `false` dans tous les cas de refus et ne vérifie pas le statut de la séance, comme le prévoit le plan (T20).
- **Concurrence** : le `forUpdate` sur la séance, avec `lockSeance` réutilisée depuis ESIGN-05 plutôt que recopiée, sert de garde-fou, et `UNIQUE(seance_id)` sert de filet de sécurité. T8 le vérifie avec de vraies transactions.
- **Droits** :
  - `SeancePolicy.act` est appliquée avant le service sur les deux routes, et `created_by` vient de `auth.getUserOrFail()` (T26 ignore le corps) ;
  - le `POST` est protégé par le CSRF (T32, avec un vrai navigateur), et le `GET` n'écrit rien (T13, T22, T35, T36) ;
  - le service refuse une séance clôturée ou expirée, même pour l'admin.
- **Front** :
  - la rotation se cale sur `secondsRemaining` du serveur, et le compteur repart de cette valeur à chaque réponse ;
  - un refus 4xx est définitif, alors qu'une panne réseau ou une erreur 5xx relance après 5 s ;
  - un code périmé est masqué dès qu'une erreur arrive ;
  - les timers sont nettoyés au démontage et au changement d'id (T47 et T48 vérifient `getTimerCount() === 0`) ;
  - le QR encode `origin + scanPath`, sans aucune URL en dur.
- **Lisibilité** : les fichiers sont courts, avec des JSDoc d'une phrase et des commentaires qui expliquent le pourquoi (fenêtre précédente, temps constant, verrou). Les fonctions font toutes moins de 30 lignes, l'imbrication est faible, et il n'y a ni `console.log` ni code commenté. Le contrôleur fait 30 lignes.
- **Périmètre** : uniquement la zone A, plus `api/config/qr.ts` (nouveau) et l'export de `lockSeance`, deux ajouts acceptés. Aucun fichier du socle n'est modifié, et la dépendance `qrcode` est arrivée par la PR dédiée.

## Verdict : 🔁 Changements demandés

Il reste un seul point bloquant : remplacer les quatre couleurs en dur de `seance.css` par les variables du thème, ou par des variables nommées déclarées une seule fois. Il est conseillé de traiter en même temps l'amélioration n° 1 (comptes par séance dans les tests) et l'amélioration n° 3 (promesses sans gestion d'erreur), qui sont rapides.
