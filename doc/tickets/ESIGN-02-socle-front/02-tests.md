# Tests — ESIGN-02 socle front et Docker

Source : `01-plan.md` (validé). Le ticket ne crée aucune route d'API : il n'y a donc **pas de test fonctionnel Japa**. Les niveaux sont :
- **Unitaire** (Vitest, sans rendu React) : `api/client.ts`, `api/auth.ts`, `utils/redirect.ts`, `auth/roleHome.ts`, `utils/dates.ts`.
- **Front** (Vitest + jsdom + Testing Library, `createMemoryRouter`) : `AuthContext`, `RequireRole`, routage de `App.tsx`, layouts, `LoginPage`.
- **Manuel** : qualité (lint, build, engines), Docker et environnement, démo de bout en bout après ESIGN-01.

## Conventions pour test-developer

- `fetch` simulé par `vi.stubGlobal('fetch', vi.fn(...))`, qui renvoie de vrais `Response` (`new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })`, `new Response(null, { status: 204 })`). Erreur réseau : `mockRejectedValue(new TypeError('Failed to fetch'))`. Helper `mockFetch` dans `src/test/fixtures.ts`, avec un `User` par rôle (`adminUser`, `trainerUser`, `studentUser`) conforme au contrat.
- `window.location.assign` n'est pas implémenté par jsdom : le remplacer par un `vi.fn()` (ex. `vi.stubGlobal('location', { ...window.location, assign: vi.fn(), pathname, search })` ou `Object.defineProperty`), et fixer le chemin courant par `window.history.pushState({}, '', '/formateur/seances/3?onglet=appel')` quand c'est possible.
- Cookies : écrire `document.cookie = 'XSRF-TOKEN=...'` ; dans `afterEach`, expirer le cookie, `vi.unstubAllGlobals()`, `vi.restoreAllMocks()`, et vider `localStorage` / `sessionStorage`.
- Fuseau : `src/test/setup.ts` fixe `process.env.TZ = 'America/New_York'` (loin de Paris) avant les tests, pour prouver que les dates ne dépendent pas du fuseau de la machine.
- Routage : `App.tsx` doit **exporter son tableau `routes`** (le `createBrowserRouter` est fait dans `main.tsx` ou à partir de ce tableau), pour que les tests montent l'application réelle avec `createMemoryRouter(routes, { initialEntries: [...] })` dans un `AuthProvider`.
- Pour vérifier une navigation, afficher l'emplacement courant (petit composant de test qui rend `useLocation().pathname + search`) ou contrôler `router.state.location`.
- Un test = un comportement. `it.each` pour les variantes d'une même règle (rôles, statuts, URL dangereuses).
- Les numéros F6, F14 et F23 ne sont pas utilisés (fusionnés pendant la rédaction) ; ne pas renuméroter, pour garder les références de ce fichier.

## Couverture des critères

| Critère d'acceptation | Tests |
|---|---|
| Client : `credentials: 'include'`, `Accept: application/json`, URL relative `/api/...` | T1 |
| Client : `X-XSRF-TOKEN` décodé sur écritures, absent sur GET | T1, T2, T3 |
| Client : `GET /api/health` préalable sans cookie XSRF | T4 |
| Client : corps JSON avec `Content-Type`, 204 → `undefined` | T2, T5 |
| Client : 401 → `/login?redirect=…`, exceptions (désactivé, déjà sur `/login`), `ApiError` levée | T6, T7, T8, T14, T15 |
| Client : `ApiError { status, message, fieldErrors }`, message de repli français | T9, T10, T11, T12 |
| Client : erreur réseau → statut 0 et message réseau | T13 |
| `AuthProvider` : `/me` 200, 401 sans redirection, erreur réseau + « Réessayer » | F1, F2, F3, F4 |
| Login : `POST /api/auth/login`, bouton désactivé, double clic = 1 requête | F30, F31, F37 |
| Login : messages 401 (API ou repli), compte désactivé, 429, réseau | F32, F33, F34, F35, F36 |
| Redirection après connexion : `redirect` sûr, sinon accueil du rôle | T17, T19, F25, F26 |
| `redirect` externe ou douteux ignoré | T18, F27 |
| Utilisateur connecté qui ouvre `/login` redirigé | F28, F29 |
| Déconnexion depuis chaque layout | F5, F22 |
| Pas de lien « Mot de passe oublié », mention « contactez l'administration » | F24 |
| Visiteur non connecté → `/login?redirect=…`, retour au `/scan` après connexion | F8, F26 |
| Mauvais rôle → « Accès refusé. » + lien vers son espace ; l'admin accède à `/formateur` | F9, F10, F11, F12, F13 |
| Pas de rendu ni de redirection pendant le chargement de `/me` | F7 |
| `/` → accueil du rôle ou `/login` ; URL inconnue → « Page introuvable. » | F15, F16, F17 |
| Ajouter une route dans un fichier de zone suffit (bon layout, bonne protection) | F18, F19, F20 |
| Layout par espace (nom de l'appli, prénom, nom, rôle, « Déconnexion », navigation) et « Bientôt disponible » | F21 |
| Dates : hiver, été, indépendance du fuseau de la machine | T20, T21, T22, T23, T24 |
| `npm run lint`, `build`, `test` ; lint bloque `dangerouslySetInnerHTML` | M1, M2 |
| `engines.node >=24`, `.nvmrc` = `24` | M3 |
| `docker compose config` dev et prod valides, chemins résolus | M4, M5 |
| `up --build --no-deps db frontend` + rechargement à chaud | M6 |
| `up --build` complet après ESIGN-01 + démo par rôle | M13 |
| Proxy Vite `/api` et `/__transmit`, `xfwd: true` | M7, M14 |
| Dockerfiles en `node:24-alpine` | M8 |
| `.dockerignore` créés / supprimés, `node_modules` hors contexte | M9 |
| `.env.example` (session) transmis au `backend` | M4 |
| `.env.dev` et `.env.prod` non versionnés, modèles `.env.example` et `.env.prod.example` sans secret, `APP_KEY` vide | M10 |
| `.gitignore` racine | M11 |
| `docker/README.md` | M12 |

## Tests unitaires

### `api/client.ts`

- [x] T1 — Un GET part avec les cookies, `Accept: application/json`, sur une URL relative, sans en-tête CSRF
  - Préparer : cookie `XSRF-TOKEN=abc` présent ; `fetch` répond `200 { ok: true }`.
  - Agir : `apiGet('/me')`.
  - Vérifier : un seul appel à `fetch`, URL exactement `/api/me` (commence par `/api/`, aucun `http`) ; options `method: 'GET'`, `credentials: 'include'`, en-tête `Accept: application/json` ; **pas** d'en-tête `X-XSRF-TOKEN` ni de corps ; la promesse renvoie `{ ok: true }`.

- [x] T2 — Un POST envoie le jeton CSRF décodé et un corps JSON
  - Préparer : cookie `XSRF-TOKEN=abc%3D%3D` (valeur encodée, comme Shield) ; `fetch` répond `200 { id: 1 }`.
  - Agir : `apiPost('/seances', { title: 'Cours' })`.
  - Vérifier : un seul appel (pas de `/api/health`) ; en-tête `X-XSRF-TOKEN: abc==` (décodé) ; `Content-Type: application/json` ; `body === JSON.stringify({ title: 'Cours' })` ; `credentials: 'include'`.

- [x] T3 — PUT, PATCH et DELETE portent aussi le jeton CSRF (`it.each`)
  - Préparer : cookie `XSRF-TOKEN=tok` ; `fetch` répond `204`.
  - Agir : `apiPut`, `apiPatch`, `apiDelete` sur `/x/1`.
  - Vérifier : la méthode attendue et l'en-tête `X-XSRF-TOKEN: tok` à chaque fois.

- [x] T4 — Sans cookie XSRF, une écriture récupère d'abord le jeton par `GET /api/health`
  - Préparer : aucun cookie ; `fetch` simulé : sur `/api/health`, écrit `document.cookie = 'XSRF-TOKEN=neuf'` puis répond `200 { ok: true }` ; sinon `200 {}`.
  - Agir : `apiPost('/auth/logout')`.
  - Vérifier : deux appels, dans l'ordre `GET /api/health` puis `POST /api/auth/logout` ; le second porte `X-XSRF-TOKEN: neuf`. Un GET sans cookie (`apiGet('/me')`) ne déclenche **pas** `/api/health`.

- [x] T5 — Une réponse 204 renvoie `undefined`
  - Préparer : `fetch` répond `new Response(null, { status: 204 })`.
  - Agir : `apiDelete('/x/1')`.
  - Vérifier : résultat `undefined`, aucune exception (pas de `JSON.parse` sur un corps vide).

- [x] T6 — Un 401 redirige vers la connexion avec le chemin et la query courants, et lève une `ApiError`
  - Préparer : chemin courant `/formateur/seances/3?onglet=appel` ; `location.assign` espionné ; `fetch` répond `401 { message: 'Session expirée.' }`.
  - Agir : `apiGet('/seances/3')`.
  - Vérifier : `location.assign` appelé une fois avec `/login?redirect=%2Fformateur%2Fseances%2F3%3Fonglet%3Dappel` ; la promesse est rejetée par une `ApiError` de statut 401.

- [x] T7 — Pas de redirection sur 401 quand l'appel l'a désactivée
  - Préparer : `fetch` répond `401 {}` ; `location.assign` espionné.
  - Agir : `apiRequest('GET', '/me', { redirectOnUnauthorized: false })`.
  - Vérifier : `location.assign` jamais appelé ; `ApiError` 401 levée.

- [x] T8 — Pas de redirection sur 401 quand on est déjà sur `/login` (anti-boucle)
  - Préparer : chemin courant `/login?redirect=%2Fadmin` ; `fetch` répond `401 {}`.
  - Agir : `apiGet('/seances')` (redirection non désactivée).
  - Vérifier : `location.assign` jamais appelé ; `ApiError` 401 levée.

- [x] T9 — Le message de l'API est repris tel quel dans l'`ApiError` (403 jamais contourné)
  - Préparer : `fetch` répond `403 { message: 'Action réservée au formateur de la séance.' }`.
  - Agir : `apiPost('/x')`.
  - Vérifier : rejet par une instance de `ApiError` (et de `Error`) avec `status: 403`, `message` identique à celui de l'API, `fieldErrors` vide ; aucune redirection.

- [x] T10 — Sans `message` dans la réponse, un message français de repli dépend du statut (`it.each` : 401 avec redirection désactivée, 403, 404, 429, 500, 503)
  - Préparer : `fetch` répond le statut avec un corps vide, puis (variante) avec le corps par défaut d'Adonis `{ errors: [{ message: 'Unauthorized access' }] }`.
  - Agir : `apiRequest('GET', '/x', { redirectOnUnauthorized: false })`.
  - Vérifier : `message` non vide, en français, jamais `Unauthorized access` ; 401, 403, 404, 429 et 5xx donnent chacun un message distinct ; 500 et 503 donnent le même message « 5xx ».

- [x] T11 — Une réponse non JSON (page HTML d'un proxy en 502) donne une `ApiError` propre
  - Préparer : `fetch` répond `502` avec `<html>Bad Gateway</html>` et `Content-Type: text/html`.
  - Agir : `apiGet('/me')`.
  - Vérifier : `ApiError` `status: 502` avec le message de repli 5xx ; pas de `SyntaxError` qui s'échappe.

- [x] T12 — Les erreurs de validation 422 alimentent `fieldErrors`
  - Préparer : `fetch` répond `422 { errors: [{ field: 'email', message: "L'email est invalide." }, { field: 'password', message: 'Le mot de passe est requis.' }, { message: 'Erreur sans champ.' }] }`.
  - Agir : `apiPost('/auth/login', {...})`.
  - Vérifier : `status: 422`, `fieldErrors` = `{ email: "L'email est invalide.", password: 'Le mot de passe est requis.' }` (l'erreur sans `field` est ignorée) ; `message` non vide.

- [x] T13 — Une erreur réseau lève une `ApiError` de statut 0 avec le message réseau
  - Préparer : `fetch` rejeté par `TypeError('Failed to fetch')`.
  - Agir : `apiGet('/me')`, puis `apiPost('/x')` avec cookie présent.
  - Vérifier : `ApiError` `status: 0`, `message` exactement « Connexion impossible. Vérifiez votre réseau et réessayez. » ; aucune redirection.

### `api/auth.ts`

- [x] T14 — `login` envoie seulement l'email et le mot de passe, renvoie l'utilisateur, et ne redirige pas sur 401
  - Préparer : cookie XSRF présent ; `fetch` répond d'abord `200 { user: studentUser }`, puis (second cas) `401 { message: 'Identifiants incorrects.' }`.
  - Agir : `login('a@b.fr', 'secret')` deux fois.
  - Vérifier : `POST /api/auth/login`, corps exactement `{ email: 'a@b.fr', password: 'secret' }` (aucun identifiant d'utilisateur) ; le premier appel renvoie `studentUser` ; le second rejette une `ApiError` 401 **sans** `location.assign`.

- [x] T15 — `getCurrentUser` appelle `GET /api/me` sans redirection sur 401
  - Préparer : `fetch` répond `200 { user: trainerUser }`, puis `401 {}`.
  - Agir : `getCurrentUser()` deux fois.
  - Vérifier : URL `/api/me` ; renvoie `trainerUser` ; le 401 ne déclenche pas `location.assign` (le résultat exact, `null` ou `ApiError` 401, suit l'implémentation documentée).

- [x] T16 — `logout` envoie `POST /api/auth/logout` sans corps
  - Préparer : cookie XSRF présent ; `fetch` répond `204`.
  - Agir : `logout()`.
  - Vérifier : méthode `POST`, URL `/api/auth/logout`, pas de corps, en-tête `X-XSRF-TOKEN` présent ; résultat `undefined`.

### `utils/redirect.ts` — `getSafeRedirect`

- [x] T17 — Les chemins internes sont acceptés tels quels (`it.each`)
  - Valeurs : `/scan?seance=1&code=abc`, `/formateur/seances/3?onglet=appel`, `/admin`, `/apprenant/historique`.
  - Vérifier : la valeur est renvoyée inchangée (query comprise).

- [x] T18 — Les valeurs externes, vides ou douteuses sont refusées (`it.each`)
  - Valeurs : `null`, `undefined`, `''`, `https://evil.com`, `http://evil.com/admin`, `//evil.com`, `/\evil.com`, `\\evil.com`, `javascript:alert(1)`, `JavaScript:alert(1)`, `evil.com`, `admin` (sans `/`), ` //evil.com` (espace devant), `/\t/evil.com` (tabulation, que le navigateur supprime).
  - Vérifier : `null` à chaque fois (l'appelant se rabat sur l'accueil du rôle).

### `auth/roleHome.ts` — `getHomePathForRole`

- [x] T19 — Chaque rôle a son accueil (`it.each`)
  - Vérifier : `ADMIN` → `/admin`, `FORMATEUR` → `/formateur`, `APPRENANT` → `/apprenant`.

### `utils/dates.ts`

Tous exécutés avec `TZ=America/New_York` (setup).

- [x] T20 — Heure d'hiver : `formatDate('2026-12-17T08:30:00Z')` donne `jeudi 17 décembre 2026` et `formatTime(...)` donne `09:30`.
- [x] T21 — Heure d'été : `formatTime('2026-07-01T08:30:00Z')` donne `10:30`.
- [x] T22 — Le jour est celui de Paris, pas celui de la machine : `formatDate('2026-12-16T23:30:00Z')` donne `jeudi 17 décembre 2026` et `formatTime` `00:30` (à New York, on est encore le 16 à 18:30).
- [x] T23 — Changement d'heure : `formatTime('2026-03-29T00:30:00Z')` donne `01:30` et `formatTime('2026-03-29T01:30:00Z')` donne `03:30`.
- [x] T24 — `formatDateTime` et `formatTimeRange`
  - Agir : `formatDateTime('2026-12-17T08:30:00Z')` ; `formatTimeRange('2026-12-17T08:30:00Z', '2026-12-17T10:00:00Z')`.
  - Vérifier : le premier contient `jeudi 17 décembre 2026` et `09:30` ; le second contient `09:30` puis `11:00`, dans cet ordre (séparateur selon la constante de l'implémentation).

## Tests front

### `auth/AuthContext.tsx`

Composant de test qui affiche `isLoading`, `user?.firstName` et `loadError`.

- [x] F1 — Au montage, `GET /api/me` en 200 donne l'utilisateur connecté
  - Préparer : `fetch` répond `200 { user: adminUser }`.
  - Agir : rendre `<AuthProvider>` avec le composant de test.
  - Vérifier : un seul appel à `/api/me` ; `isLoading` vrai au premier rendu, puis faux ; le prénom de l'admin s'affiche.

- [x] F2 — `/api/me` en 401 donne `user = null`, sans redirection ni erreur affichée
  - Préparer : `fetch` répond `401 {}` ; `location.assign` espionné.
  - Vérifier : `isLoading` passe à faux, `user` nul, pas de `loadError`, `location.assign` jamais appelé.

- [x] F3 — Une erreur réseau au démarrage affiche le message réseau et un bouton « Réessayer » qui relance `/api/me`
  - Préparer : `fetch` rejeté une première fois, puis `200 { user: studentUser }`.
  - Agir : rendre ; cliquer sur « Réessayer ».
  - Vérifier : « Connexion impossible. Vérifiez votre réseau et réessayez. » et le bouton s'affichent ; après le clic, deuxième appel à `/api/me`, le message disparaît et le prénom de l'apprenant s'affiche.

- [x] F4 — `login()` met à jour l'utilisateur à partir de la réponse
  - Préparer : `/api/me` en 401 ; `POST /api/auth/login` en `200 { user: trainerUser }` ; cookie XSRF présent.
  - Agir : appeler `login('f1@x.fr', 'password')` via le contexte.
  - Vérifier : le prénom du formateur s'affiche ; `localStorage` et `sessionStorage` restent vides.

- [x] F5 — `logout()` appelle l'API puis vide l'utilisateur
  - Préparer : `/api/me` en `200 { user: adminUser }` ; `POST /api/auth/logout` en 204.
  - Agir : appeler `logout()`.
  - Vérifier : `POST /api/auth/logout` envoyé ; `user` devient nul.

### `auth/RequireRole.tsx`

Router mémoire minimal : une route `/login` qui affiche l'emplacement courant, un groupe `RequireRole roles={[...]}` avec une page « Contenu protégé ».

- [x] F7 — Pendant le chargement de `/api/me`, ni contenu ni redirection
  - Préparer : `fetch` renvoie une promesse non résolue, résolue plus tard dans le test.
  - Agir : ouvrir `/admin`.
  - Vérifier : un indicateur de chargement s'affiche ; « Contenu protégé », « Accès refusé. » et la page de connexion sont absents ; l'emplacement reste `/admin`. Après résolution en `200 { user: adminUser }`, le contenu s'affiche.

- [x] F8 — Un visiteur non connecté est envoyé vers `/login` avec l'URL demandée encodée
  - Préparer : `/api/me` en 401.
  - Agir : ouvrir `/scan?seance=1&code=abc` (groupe `APPRENANT`).
  - Vérifier : emplacement `/login?redirect=%2Fscan%3Fseance%3D1%26code%3Dabc` (redirection `replace`) ; contenu protégé absent.

- [x] F9 — L'apprenant qui ouvre `/admin` voit « Accès refusé. » et un lien vers `/apprenant`
  - Vérifier : texte « Accès refusé. » ; lien dont `href` est `/apprenant` ; contenu protégé absent ; aucune redirection vers `/login`.

- [x] F10 — Le formateur qui ouvre `/admin` voit « Accès refusé. » et un lien vers `/formateur`.

- [x] F11 — Le bon rôle voit le contenu : `FORMATEUR` sur le groupe `['FORMATEUR','ADMIN']`.

- [x] F12 — L'admin est accepté sur le groupe formateur (`['FORMATEUR','ADMIN']`).

- [x] F13 — L'admin et le formateur sont refusés sur le groupe apprenant (`/scan`) : « Accès refusé. » avec le lien vers leur propre accueil (`it.each`).

### Routage de `App.tsx` et layouts

Application réelle : `createMemoryRouter(routes, { initialEntries })` dans `AuthProvider`.

- [x] F15 — `/` sans session redirige vers `/login` (formulaire de connexion affiché).
- [x] F16 — `/` avec session redirige vers l'accueil du rôle (`it.each` : admin → `/admin`, formateur → `/formateur`, apprenant → `/apprenant`).
- [x] F17 — Une URL inconnue (`/nimporte/quoi`) affiche « Page introuvable. », connecté ou non.

- [x] F18 — Une route ajoutée dans un fichier de zone est servie sous le bon layout, sans toucher `App.tsx`
  - Préparer : `vi.mock('../routes/planning', ...)` qui ajoute `{ path: '/formateur/test-zone', element: <p>Page de zone</p> }` aux routes d'origine ; `/api/me` en `200 { user: trainerUser }`.
  - Agir : ouvrir `/formateur/test-zone`.
  - Vérifier : « Page de zone » s'affiche avec l'en-tête du layout formateur (bouton « Déconnexion »).

- [x] F19 — La même route de zone garde la protection du groupe
  - Préparer : même mock ; `/api/me` en `200 { user: studentUser }`, puis (variante) en 401.
  - Vérifier : l'apprenant voit « Accès refusé. » ; le visiteur est envoyé vers `/login?redirect=%2Fformateur%2Ftest-zone`.

- [x] F20 — Les routes de la zone A arrivent dans les bons groupes
  - Préparer : `vi.mock('../routes/seanceLive', ...)` avec `/scan` dans `seanceLiveStudentRoutes` et `/formateur/seances/:id/qr` dans `seanceLiveFullscreenRoutes`.
  - Vérifier : l'apprenant voit la page `/scan?seance=1&code=abc` sous le layout apprenant ; le formateur voit `/formateur/seances/1/qr` **sans** en-tête (pas de « Déconnexion ») ; l'apprenant qui ouvre `/formateur/seances/1/qr` voit « Accès refusé. ».

- [x] F21 — Chaque espace a son layout et son accueil provisoire (`it.each` sur les trois rôles)
  - Agir : ouvrir l'accueil du rôle connecté.
  - Vérifier : nom de l'application, prénom, nom, libellé du rôle, bouton « Déconnexion », au moins un lien de navigation du rôle, et « Bientôt disponible ».

- [x] F22 — « Déconnexion » dans le layout renvoie vers `/login`
  - Préparer : connecté en formateur ; `POST /api/auth/logout` en 204 ; cookie XSRF présent.
  - Agir : cliquer sur « Déconnexion ».
  - Vérifier : `POST /api/auth/logout` envoyé ; le formulaire de connexion s'affiche à `/login` ; rouvrir `/formateur` mène à `/login?redirect=%2Fformateur` (l'utilisateur est bien vidé).

### `pages/LoginPage.tsx`

Monté via l'application réelle (pour vérifier les redirections), `/api/me` en 401 sauf mention contraire, cookie XSRF présent.

- [x] F24 — Le formulaire est complet et sans lien « Mot de passe oublié »
  - Vérifier : champs email (`autocomplete="email"` ou `username`) et mot de passe (`autocomplete="current-password"`, `type="password"`) avec un libellé ; bouton de connexion ; texte « Mot de passe oublié : contactez l'administration » ; aucun **lien** dont le nom contient « Mot de passe oublié ».

- [x] F25 — Une connexion réussie mène à l'accueil du rôle (`it.each` sur les trois rôles)
  - Agir : remplir, soumettre ; `POST /api/auth/login` en `200 { user }`.
  - Vérifier : `POST /api/auth/login` avec `{ email, password }` ; emplacement final `/admin`, `/formateur` ou `/apprenant`, avec l'accueil « Bientôt disponible » du rôle.

- [x] F26 — Retour au scan après connexion (parcours apprenant 8, de bout en bout)
  - Préparer : `vi.mock` de `seanceLive` avec une page `/scan` qui affiche « Page de scan » ; `/api/me` en 401.
  - Agir : ouvrir `/scan?seance=1&code=abc` ; vérifier l'arrivée sur `/login?redirect=...` ; se connecter en apprenant.
  - Vérifier : emplacement final `/scan?seance=1&code=abc` (query intacte) et « Page de scan » affichée.

- [x] F27 — Un `redirect` dangereux est ignoré (`it.each` : `//evil.com`, `https://evil.com`, `/\evil.com`, `javascript:alert(1)`)
  - Agir : ouvrir `/login?redirect=<valeur encodée>`, se connecter en formateur.
  - Vérifier : emplacement final `/formateur` ; `location.assign` jamais appelé.

- [x] F28 — Un utilisateur déjà connecté qui ouvre `/login` va vers l'accueil de son rôle
  - Préparer : `/api/me` en `200 { user: adminUser }`.
  - Vérifier : emplacement final `/admin`, sans `POST /api/auth/login`.

- [x] F29 — Un utilisateur déjà connecté qui ouvre `/login?redirect=%2Fapprenant%2Fhistorique` va vers ce chemin
  - Préparer : `/api/me` en `200 { user: studentUser }`.
  - Vérifier : emplacement final `/apprenant/historique` (la page elle-même n'existe pas encore : seul l'emplacement compte).

- [x] F30 — Le bouton est désactivé pendant l'envoi
  - Préparer : `POST /api/auth/login` renvoie une promesse en attente.
  - Agir : soumettre.
  - Vérifier : bouton `disabled` pendant l'attente ; après une réponse en erreur, il redevient actif.

- [x] F31 — Un double clic n'envoie qu'une requête de connexion
  - Préparer : `POST /api/auth/login` lent (promesse résolue après les clics).
  - Agir : deux `fireEvent.submit` immédiats sur le formulaire (un clic sur un bouton désactivé ne prouverait rien).
  - Vérifier : un seul appel à `fetch` vers `/api/auth/login` (le `GET /api/health` éventuel n'est pas compté).

- [x] F32 — 401 avec message : le message de l'API s'affiche, sans redirection
  - Préparer : `401 { message: 'Identifiants incorrects.' }`.
  - Vérifier : « Identifiants incorrects. » visible (dans une zone `role="alert"`) ; on reste sur `/login` ; `location.assign` jamais appelé ; le champ email garde sa valeur.

- [x] F33 — 401 sans message : repli sur « Identifiants incorrects. »
  - Préparer : `401` avec corps vide.

- [x] F34 — Compte désactivé : le message de l'API s'affiche tel quel
  - Préparer : `401 { message: "Ce compte est désactivé. Contactez l'administration." }`.
  - Vérifier : ce texte exact est affiché.

- [x] F35 — 429 : « Trop de tentatives. Réessayez dans quelques minutes. »
  - Préparer : `429 {}`.

- [x] F36 — Erreur réseau : « Connexion impossible. Vérifiez votre réseau et réessayez. »
  - Préparer : `fetch` rejeté pour `/api/auth/login`.

- [x] F37 — Une nouvelle tentative après une erreur efface l'ancien message et peut réussir
  - Préparer : première réponse `401 { message: 'Identifiants incorrects.' }`, seconde `200 { user: trainerUser }`.
  - Vérifier : après la seconde soumission, le message d'erreur a disparu et l'emplacement est `/formateur`.

## Tests manuels

À cocher dans `05-qa.md`. Commandes lancées depuis la racine du worktree, avec Node 24.

- [ ] M1 — `cd front && npm run lint && npm run build && npm run test` : les trois passent, sans avertissement bloquant.
- [ ] M2 — Ajouter temporairement `<div dangerouslySetInnerHTML={{ __html: 'x' }} />` dans un composant : `npm run lint` échoue avec la règle oxlint `react/no-danger`. Retirer la ligne.
- [ ] M3 — `front/package.json` contient `"engines": { "node": ">=24" }` ; `.nvmrc` à la racine contient `24` ; `nvm use` sélectionne Node 24. `package.json` n'a en `dependencies` que `react`, `react-dom` et `react-router`.
- [ ] M4 — `docker compose -f docker/2img/docker-compose.dev.yml --env-file docker/2img/.env.dev config` réussit. Dans la sortie : contextes `<racine>/api` et `<racine>/front`, `dockerfile` `../docker/2img/back/dockerfile` et `../docker/2img/front/dockerfile`, volumes `<racine>/api:/app` et `<racine>/front:/app`, services `db`, `backend`, `frontend`, `VITE_PROXY_TARGET=http://backend:3333`, et le `backend` reçoit `SESSION_DRIVER=database` et `SESSION_COOKIE_SECURE=false`. Refaire depuis `docker/2img/` avec `-f docker-compose.dev.yml --env-file .env.dev` : même résultat.
- [ ] M5 — `docker compose -f docker/2img/docker-compose.prod.yml --env-file docker/2img/.env.prod.example config` réussit, avec les mêmes contextes et Dockerfiles, et `SESSION_COOKIE_SECURE=true`.
- [ ] M6 — `docker compose -f docker/2img/docker-compose.dev.yml --env-file docker/2img/.env.dev up --build --no-deps db frontend` : `http://localhost:5173` affiche la page de connexion (sans API, l'erreur réseau ou le formulaire s'affiche, sans écran blanc). Modifier un texte dans `front/src` : la page se met à jour sans relancer le conteneur. `docker compose ... down` arrête tout.
- [ ] M7 — `front/vite.config.ts` : proxy sur `/api` **et** `/__transmit`, cible `process.env.VITE_PROXY_TARGET ?? 'http://localhost:3333'`, `xfwd: true` sur les deux ; blocs `server` (`host: true`, port 5173, `usePolling`) et `preview` présents. `grep -rn "import.meta.env\|http://\|https://" front/src` ne trouve ni `VITE_PROXY_TARGET` ni hôte d'API en dur.
- [ ] M8 — `docker/2img/back/dockerfile` et `docker/2img/front/dockerfile` commencent par `node:24-alpine`.
- [ ] M9 — `api/.dockerignore` et `front/.dockerignore` existent et listent `node_modules` ; `docker/2img/back/.dockerignore`, `docker/2img/front/.dockerignore` et `docker/2img/front/vite.config.ts` n'existent plus. Avec un `front/node_modules` local présent, le log du build (`transferring context`) reste de quelques centaines de ko, pas de centaines de Mo.
- [ ] M10 — `git ls-files docker/2img/` liste `.env.example` et `.env.prod.example`, ni `.env.dev` ni `.env.prod` (convention 4.2). Les deux modèles ne contiennent aucune valeur réelle (pas l'ancien `cle_prod_differente_et_secrete`), ont `APP_KEY=` vide et `SESSION_DRIVER=database` ; `SESSION_COOKIE_SECURE` vaut `false` dans `.env.example` et `true` dans `.env.prod.example`. Après `cp docker/2img/.env.example docker/2img/.env.dev` et une clé renseignée, M4 et M6 passent avec `--env-file docker/2img/.env.dev`.
- [ ] M11 — `git check-ignore -v .env docker/2img/.env.dev docker/2img/.env.prod front/node_modules front/dist .DS_Store` : tous ignorés (`.env`, `.env.*`, `.DS_Store` par le `.gitignore` racine). `git check-ignore docker/2img/.env.example docker/2img/.env.prod.example` : aucun des deux ignoré.
- [ ] M12 — Relecture de `docker/README.md` : structure réelle (`api/`, `front/`, `docker/2img/`), commandes depuis la racine et depuis `docker/2img/`, seed, arrêt, explication des chemins relatifs, dépannage du cookie `Secure` en HTTP, prod renvoyée à ESIGN-18 (nginx, HTTPS, HSTS).
- [ ] M13 — **Après la fusion d'ESIGN-01** : `up --build` démarre `db`, `backend`, `frontend` ; `exec backend node ace migration:fresh --seed`. Connexion admin → `/admin`, F1 → `/formateur`, un apprenant → `/apprenant` ; l'apprenant tape `/admin` → « Accès refusé. » ; le compte désactivé voit son message. Déconnexion puis reconnexion **sans recharger** : pas d'erreur CSRF. Dans les outils du navigateur : `localStorage` vide, cookie de session `HttpOnly`, cookie `XSRF-TOKEN` lisible. Se connecter depuis un téléphone sur `http://<ip>:5173` fonctionne.
- [ ] M14 — **Après la fusion d'ESIGN-01** : une requête `/api/...` passée par le proxy de Vite arrive à l'API avec l'en-tête `X-Forwarded-For` (log de l'API ou route de debug temporaire), et `/__transmit` est relayé.

## Hors périmètre

- **Tests fonctionnels HTTP (Japa)** : le ticket ne crée aucune route d'API ; le contrat est vérifié côté API par ESIGN-01, et côté front par les réponses simulées conformes à plan.md 4.
- **Droits réels** : `RequireRole` n'est qu'un confort d'affichage ; les droits sont testés côté serveur dans ESIGN-01 et les tickets de zone (403). Côté front, on vérifie seulement que le 403 est relayé tel quel (T9).
- **Concurrence des écritures sans cookie XSRF** : deux écritures simultanées peuvent déclencher deux `GET /api/health` ; sans effet sur la sécurité, non testé.
- **Comportement de `logout` si l'API échoue** (401 car session déjà expirée, ou réseau) : non précisé par le plan ; à trancher par feature-developer (recommandation : vider l'utilisateur et aller sur `/login` quand même, sans boucle de redirection).
- **Rendu fidèle aux maquettes, thème, cibles tactiles de 44 px, contraste** : vérification visuelle en QA, pas de test automatisé.
- **`docker-compose.prod.yml` au-delà de `config`** : la prod relève d'ESIGN-18.
- **PWA et service worker** : ticket bonus de B.

## Contrôle final

- **Critères d'acceptation** : chacun est couvert par au moins un test (tableau ci-dessus). Deux critères ne sont vérifiables qu'**après la fusion d'ESIGN-01** : le démarrage complet avec la démo par rôle (M13) et la présence effective de `X-Forwarded-For` côté API (M14). Avant la fusion, seule la configuration est vérifiée (M7).
- **Droits par rôle** : pas de nouvelle route d'API. Pour les espaces du front, chaque rôle et le visiteur ont au moins un test : visiteur (F8, F15, F19), apprenant (F9, F19, F20), formateur (F10, F11, F13, F20), admin (F12, F13, F28).
- **Cas d'erreur par règle** : CSRF (T4, cookie absent), redirection ouverte (T18, F27), boucle de redirection (T7, T8, F2, F32), 403 relayé (T9), erreurs de connexion (F32 à F36), erreur réseau (T13, F3, F36), `user_id` jamais envoyé (T14, T16), aucun stockage local (F4), dates hors fuseau Paris (T22, T23), `dangerouslySetInnerHTML` (M2).

**Nombre de tests :** 24 unitaires (T1 à T24), 34 front (F1 à F5, F7 à F13, F15 à F22, F24 à F37), 14 manuels (M1 à M14). Total : 72.
