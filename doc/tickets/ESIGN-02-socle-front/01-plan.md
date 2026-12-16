# ESIGN-02 — Socle front et Docker (Dev B, zone B)

Branche : `feat/ESIGN-02-socle-front` (depuis `develop`).

## Besoin

Créer la base du front `front/` (React + Vite + React Router, en TypeScript), sur laquelle les deux zones construiront leurs écrans sans jamais toucher aux fichiers partagés. Le socle fournit :
- le client HTTP unique (`api/client.ts`), avec session par cookie, CSRF et redirection vers la connexion sur 401 ;
- les types communs du contrat ;
- la connexion, avec retour à l'URL demandée (dont le retour au scan, parcours apprenant 8) ;
- la protection des espaces par rôle et les layouts ;
- des fichiers de routes par zone, déjà branchés dans `App.tsx`.

Le ticket rend aussi utilisable l'environnement Docker existant (`docker/2img/`), qui pointe aujourd'hui vers des dossiers inexistants. ESIGN-02 en devient propriétaire.

Ce ticket ne code pas l'API : c'est ESIGN-01, planifié en parallèle. Tant qu'ESIGN-01 n'est pas fusionné, le front est testé avec des réponses simulées conformes au contrat (plan.md, section 4).

## Type

Feature (socle technique).

## Décisions prises

Validées par l'utilisateur ; elles remplacent les hypothèses de la première version du plan.

1. **Docker reste dans `docker/2img/`.** Il n'y a pas de compose à la racine et on ne supprime pas `docker/2img/`.
   - **Code :** `api/` et `front/` à la racine (AGENTS.md).
   - **Compose :** les composes `docker-compose.dev.yml` et `docker-compose.prod.yml` restent dans `docker/2img/`. Les contextes de build passent à `../../api` et `../../front`. Le Dockerfile est donné par un chemin relatif au contexte : `dockerfile: ../docker/2img/back/dockerfile` et `dockerfile: ../docker/2img/front/dockerfile`. Les volumes de code deviennent `../../api:/app` et `../../front:/app`.
   - **Noms des services :** on garde `db`, `backend` et `frontend`. `VITE_PROXY_TARGET: http://backend:3333` reste donc inchangé.
   - **Prod :** `docker-compose.prod.yml` reçoit les mêmes corrections de chemins, mais il n'est pas testé (la prod relève d'ESIGN-18).
   - **Dockerfiles :** ils restent dans `docker/2img/back/` et `docker/2img/front/`, passés en `node:24-alpine`.
   - **`.dockerignore` :** Docker le lit à la racine du contexte. B crée donc `api/.dockerignore` (reprise de `docker/2img/back/.dockerignore`) et `front/.dockerignore`. Pour garder une seule source, on supprime les deux copies de `docker/2img/`, qui ne seraient de toute façon pas lues. `api/.dockerignore` appartient à B : le plan d'ESIGN-01 ne le crée plus.
   - **Vite :** `docker/2img/front/vite.config.ts` devient `front/vite.config.ts`, et la copie de `docker/2img/front/` est supprimée.
   - **Lancement :** depuis la racine, `docker compose -f docker/2img/docker-compose.dev.yml --env-file docker/2img/.env.dev up --build`. Depuis `docker/2img/` : `docker compose -f docker-compose.dev.yml --env-file .env.dev up --build`. À documenter dans `docker/README.md`, réécrit.
2. **Fichiers d'environnement**
   - **Révisé après la review (convention 4.2, prioritaire sur ce plan) :** aucun fichier `.env.*` n'est versionné. `docker/2img/.env.dev` est retiré de git (`git rm --cached`, il reste sur le disque de chacun) et remplacé par le modèle versionné `docker/2img/.env.example` : valeurs factices, `APP_KEY=` vide (à générer), `SESSION_DRIVER=database`, `SESSION_COOKIE_SECURE=false`, `QR_ROTATION_SECONDS=30` ; `QR_EXTEND_MINUTES` n'y figure pas (optionnelle). Chacun crée son `.env.dev` avec `cp docker/2img/.env.example docker/2img/.env.dev`. Dev A est à prévenir.
   - `docker/2img/.env.prod` devient `docker/2img/.env.prod.example`, sans aucun vrai secret. Il reçoit les mêmes variables (`SESSION_COOKIE_SECURE=true`), et `APP_KEY` y est **vide** : l'API refuse de démarrer tant qu'aucune clé d'au moins 32 caractères n'est générée.
   - On crée un `.gitignore` à la racine : `.env`, `.env.*`, sauf `!.env.example` et `!.env.*.example`.
   - `QR_EXTEND_MINUTES` est ignorée : c'est une variable optionnelle, que le socle n'utilise pas. Elle reste où elle est, sans être ajoutée ailleurs.
3. **Node 24 partout** : `node:24-alpine` dans les deux Dockerfiles, `.nvmrc` à la racine (`24`) et `"engines": { "node": ">=24" }` dans `front/package.json`. Le poste local est en v22.23.3 : il faut installer Node 24 (`nvm install`).
4. **Décisions D1 à D6 de plan.md** : validées. Aucune ne change le périmètre du front socle. Le type `Emargement` du contrat contient déjà `finalStatus` (D1).
5. **Tests du front** : Vitest + jsdom + @testing-library/react (+ @testing-library/dom), en dépendances de développement, avec le script `npm run test`. Il n'y a ni MSW ni `user-event` : `fetch` est simulé avec `vi.stubGlobal` et les événements avec `fireEvent`. À reporter dans AGENTS.md (section Commandes) par une petite PR dédiée.
6. **Accès par rôle** :
   - `/formateur/*` et le plein écran du QR : `FORMATEUR` et `ADMIN` (l'admin « a accès à tout ») ;
   - `/admin/*` : `ADMIN` ;
   - `/apprenant/*` et `/scan` : `APPRENANT`.
   L'API reste seule juge des droits (403).
7. **Pas de lien « Mot de passe oublié »** (parcours 1b). On affiche la ligne « Mot de passe oublié : contactez l'administration ». Le lien magique est un bonus (ESIGN-17).
8. **Maquettes** : elles sont dans le dépôt, dossier `maquette/` (images PNG). Pour le socle : `0. Connexion desktop · formateur et admin.png`, `1.1 Apprenant · connexion.png` (page de connexion), plus l'en-tête et la navigation visibles sur `2.1 Formateur · emploi du temps.png`, `3.1 Admin · planning des séances.png` et `1.3 Apprenant · confirmation et historique.png` (layouts par rôle).
9. **Documentation** : `docker/README.md` est réécrit sur place (structure réelle, lancement, prod en `vite preview` pour l'instant ; nginx, HTTPS et HSTS dans ESIGN-18). Le `README.md` racine reste à A (comptes du seed).

## Questions ouvertes

Aucune question bloquante. Les points restants concernent l'API et sont listés dans « Points à coordonner avec ESIGN-01 » ; ils sont tranchés ci-dessous à partir du plan d'ESIGN-01.

## Règles métier concernées

Le front n'en implémente **aucune**, il n'en est que le relais. Il doit tout de même respecter :
- **Droits vérifiés côté serveur** : `RequireRole` n'est qu'un confort d'affichage (« Accès refusé »). Une réponse 403 de l'API est toujours affichée, jamais contournée.
- **Aucune action en GET** : toutes les écritures (`POST`/`PUT`/`PATCH`/`DELETE`) passent par `client.ts`, avec l'en-tête `X-XSRF-TOKEN`.
- **Pas de secret côté front** : la session est dans un cookie `httpOnly`, illisible par le JS. Le front ne stocke rien dans `localStorage`.
- **XSS** : pas de `dangerouslySetInnerHTML` (règle oxlint `react/no-danger`), peu de dépendances.
- **Le `user_id` ne vient jamais du front** : aucun appel du socle n'envoie d'identifiant d'utilisateur.
- **Retour après connexion** : l'apprenant non connecté qui scanne revient sur `/scan?...` après la connexion (parcours apprenant 8). Après une session expirée, l'utilisateur revient sur la page où il était (parcours 1c admin et formateur).
- **Accès refusé** (parcours admin 1d) : un compte qui ouvre l'espace d'un autre rôle voit « Accès refusé. ».
- **Messages utilisateur en français**, courts et factuels. Échec de connexion : « Identifiants incorrects. » (parcours 1b). Réseau indisponible : « Connexion impossible. Vérifiez votre réseau et réessayez. » (parcours apprenant 10).
- **Dates et heures** en français, fuseau `Europe/Paris`. L'heure qui fait foi est celle du serveur : le front ne fait que formater.
- **IP réelle de l'apprenant** (champ `ip_address` de l'émargement, limiteur) : le proxy transmet `X-Forwarded-For` (`xfwd: true`).

## Critères d'acceptation

Client HTTP (`front/src/api/client.ts`)
- [ ] Toute requête part avec `credentials: 'include'` et l'en-tête `Accept: application/json`, sur une URL relative `/api/...`, sans hôte en dur.
- [ ] Sur `POST`/`PUT`/`PATCH`/`DELETE`, l'en-tête `X-XSRF-TOKEN` contient la valeur décodée du cookie `XSRF-TOKEN`. Sur `GET`, l'en-tête est absent.
- [ ] Si le cookie `XSRF-TOKEN` est absent avant une écriture, le client fait d'abord un `GET /api/health` pour l'obtenir, puis envoie la requête.
- [ ] Un corps d'objet est envoyé en JSON (`Content-Type: application/json`). Une réponse `204` renvoie `undefined`.
- [ ] Sur `401`, le client redirige vers `/login?redirect=<chemin + query courants encodés>`, sauf si l'appel l'a désactivé (`GET /api/me`, `POST /api/auth/login`) ou si l'on est déjà sur `/login`. Il lève aussi une `ApiError`.
- [ ] Toute réponse non 2xx lève une `ApiError { status, message, fieldErrors }` :
  - `message` vient de `body.message` ; à défaut, c'est un message français selon le statut (401, 403, 404, 429, 5xx) ;
  - `fieldErrors` vient de `body.errors[]` quand ces erreurs ont un `field`.
- [ ] Une erreur réseau (`fetch` rejeté) lève une `ApiError` de statut `0` avec le message « Connexion impossible. Vérifiez votre réseau et réessayez. ».

Authentification
- [ ] Au démarrage, `AuthProvider` appelle `GET /api/me` : `200` donne l'utilisateur connecté, `401` donne `user = null`, sans redirection. Une erreur réseau affiche un message avec un bouton « Réessayer ».
- [ ] La page `/login` envoie `POST /api/auth/login`. Le bouton est désactivé pendant l'envoi : un double clic ne fait qu'une requête. Les messages d'erreur :
  - `401` : le message de l'API, ou à défaut « Identifiants incorrects. » ;
  - `429` : « Trop de tentatives. Réessayez dans quelques minutes. » ;
  - erreur réseau : le message réseau.
- [ ] Après la connexion, l'utilisateur va vers `redirect` si c'est un chemin interne sûr. Sinon, il va vers l'accueil de son rôle : `ADMIN` → `/admin`, `FORMATEUR` → `/formateur`, `APPRENANT` → `/apprenant`.
- [ ] Une valeur `redirect` externe ou douteuse (`https://…`, `//evil.com`, `/\evil.com`, `javascript:…`) est ignorée, et l'utilisateur va vers l'accueil de son rôle.
- [ ] Un utilisateur déjà connecté qui ouvre `/login` est redirigé de la même façon.
- [ ] « Déconnexion » (dans chaque layout) envoie `POST /api/auth/logout`, vide l'utilisateur, puis renvoie vers `/login`.
- [ ] La page de connexion n'a pas de lien « Mot de passe oublié » ; elle affiche « Mot de passe oublié : contactez l'administration ».

Routage et rôles
- [ ] Un visiteur non connecté qui ouvre une page protégée (ex. `/scan?seance=1&code=abc`) est redirigé vers `/login?redirect=%2Fscan%3Fseance%3D1%26code%3Dabc`. Après la connexion d'un apprenant, il arrive sur `/scan?seance=1&code=abc`.
- [ ] Un utilisateur connecté dont le rôle n'est pas autorisé voit « Accès refusé. » et un lien vers son espace. Exemples : l'apprenant qui tape `/admin`, le formateur qui tape `/admin`. En revanche, l'admin accède à `/formateur`.
- [ ] Pendant le chargement de `/api/me`, aucune page protégée ne s'affiche (ni contenu, ni redirection prématurée).
- [ ] `/` redirige vers l'accueil du rôle, ou vers `/login` sans session. Une URL inconnue affiche « Page introuvable. ».
- [ ] `App.tsx` importe les quatre fichiers de routes de zone. Ajouter une route dans l'un d'eux suffit à la rendre accessible, sous le bon layout et la bonne protection, sans modifier `App.tsx`.
- [ ] Chaque espace a son layout : en-tête avec le nom de l'application, prénom, nom, rôle et bouton « Déconnexion », plus la navigation du rôle. Chaque accueil affiche une page provisoire « Bientôt disponible ».

Dates
- [ ] `formatDate('2026-12-17T08:30:00Z')` donne `jeudi 17 décembre 2026` et `formatTime(...)` donne `09:30` (UTC+1 en hiver). En été, `2026-07-01T08:30:00Z` donne `10:30` (UTC+2). Le résultat est le même quel que soit le fuseau de la machine.

Qualité
- [ ] `npm run lint`, `npm run build` et `npm run test` passent dans `front/`. Une utilisation de `dangerouslySetInnerHTML` fait échouer le lint.
- [ ] `front/package.json` déclare `"engines": { "node": ">=24" }`, et `.nvmrc` (racine) contient `24`.

Docker et environnement
- [ ] `docker compose -f docker/2img/docker-compose.dev.yml --env-file docker/2img/.env.dev config` et la même commande sur `docker-compose.prod.yml` (avec `--env-file docker/2img/.env.prod.example`) sont valides depuis la racine. Les contextes résolus sont `<racine>/api` et `<racine>/front`, et les Dockerfiles `docker/2img/back/dockerfile` et `docker/2img/front/dockerfile`.
- [ ] Avant ESIGN-01, la commande de dev avec `up --build --no-deps db frontend` démarre le front sur `http://localhost:5173` ; le rechargement à chaud fonctionne quand on modifie `front/src`.
- [ ] Après la fusion d'ESIGN-01, la commande de dev avec `up --build` démarre `db`, `backend` et `frontend`. Une connexion avec chaque rôle du seed arrive sur l'espace du rôle, et un apprenant qui tape une URL admin voit « Accès refusé. » (démo de plan.md).
- [ ] Le proxy de Vite relaie `/api` et `/__transmit` vers `VITE_PROXY_TARGET` (`http://backend:3333` dans Docker, `http://localhost:3333` sinon), avec `xfwd: true`. Une requête vers l'API porte donc l'en-tête `X-Forwarded-For`.
- [ ] Les deux Dockerfiles utilisent `node:24-alpine`.
- [ ] `api/.dockerignore` et `front/.dockerignore` existent, et `node_modules` n'est pas envoyé dans le contexte de build. `docker/2img/back/.dockerignore`, `docker/2img/front/.dockerignore` et `docker/2img/front/vite.config.ts` sont supprimés.
- [ ] `docker/2img/.env.example` (versionné) contient `SESSION_DRIVER=database` et `SESSION_COOKIE_SECURE=false`, et le service `backend` du compose de dev reçoit ces deux variables.
- [ ] `docker/2img/.env.dev` et `docker/2img/.env.prod` ne sont plus versionnés ; `docker/2img/.env.example` et `docker/2img/.env.prod.example` les remplacent : aucun secret réel, `APP_KEY=` vide, `SESSION_COOKIE_SECURE` à `false` (dev) et `true` (prod).
- [ ] Le `.gitignore` racine ignore `.env`, `.env.*` (donc `docker/2img/.env.dev` et `docker/2img/.env.prod`), `node_modules/`, `dist/` et `.DS_Store`, mais pas les modèles `.env.example` et `*.example`.
- [ ] `docker/README.md` décrit la structure réelle et les commandes de lancement (dev, seed, arrêt), et renvoie la prod (nginx, HTTPS, HSTS) à ESIGN-18.

## Dépendances ajoutées

Seules `react`, `react-dom` et `react-router` partent dans le code du navigateur. Les autres servent au développement uniquement :

| Dépendance (dev) | Justification |
|---|---|
| `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/dom` | tests du front (décision 5) |
| `@testing-library/jest-dom` | assertions lisibles sur le DOM (`toBeInTheDocument`, `toBeDisabled`, `toHaveAttribute`) |
| `@types/node` | types de `process.env` dans `vite.config.ts` (`VITE_PROXY_TARGET`) et dans le setup des tests (`process.env.TZ`) ; limités à `tsconfig.node.json` et `tsconfig.test.json`, jamais au code du navigateur |
| `oxlint` | linter du gabarit Vite actuel (remplace ESLint, plus léger) ; la règle `react/no-danger` en erreur bloque `dangerouslySetInnerHTML` (vérifié, test manuel M2) |

`@testing-library/user-event` (installé par le gabarit) a été retiré : inutilisé.

## Fichiers impactés

| Fichier | Action | Rôle |
|---|---|---|
| `front/package.json`, `package-lock.json`, `tsconfig*.json`, `index.html`, `.gitignore` | créer | init Vite `react-ts` ; scripts `dev`, `build`, `lint`, `test` ; `engines.node >=24` ; dépendances : `react`, `react-dom`, `react-router` (v7) |
| `front/.oxlintrc.json` | créer | config oxlint du gabarit Vite + `react/no-danger` en erreur, qui interdit `dangerouslySetInnerHTML` (remplace `eslint.config.js` et `no-restricted-syntax`, voir « Dépendances ajoutées ») |
| `front/vite.config.ts` | créer (déplacé depuis `docker/2img/front/vite.config.ts`) | plugin React ; proxy `/api` **et** `/__transmit` vers `VITE_PROXY_TARGET`, avec `xfwd: true` ; `server` (`host: true`, port 5173, `usePolling`) et `preview` conservés (le compose de prod les utilise) ; bloc `test` de Vitest (jsdom, fichier de setup) |
| `front/.dockerignore` | créer | `node_modules`, `dist`, `coverage`, `.env*`, `.git` |
| `front/src/main.tsx` | créer | point d'entrée : `<AuthProvider>` + `<RouterProvider>` |
| `front/src/App.tsx` | créer | `createBrowserRouter` : `/login`, `/`, les 4 groupes protégés qui importent les routes de zone, page 404 |
| `front/src/routes/seanceLive.tsx` | créer (quasi vide) | zone A : `seanceLiveTrainerRoutes`, `seanceLiveFullscreenRoutes`, `seanceLiveStudentRoutes` (tableaux vides) |
| `front/src/routes/planning.tsx` | créer | zone B : `planningRoutes`, avec seulement l'accueil provisoire `/formateur` |
| `front/src/routes/admin.tsx` | créer | zone B : `adminRoutes`, avec seulement l'accueil provisoire `/admin` |
| `front/src/routes/student.tsx` | créer | zone B : `studentRoutes`, avec seulement l'accueil provisoire `/apprenant` |
| `front/src/api/client.ts` | créer | `apiRequest` (+ `apiGet`, `apiPost`, `apiPut`, `apiPatch`, `apiDelete`), `ApiError`, en-tête XSRF, redirection sur 401 |
| `front/src/api/auth.ts` | créer | `login(email, password)`, `logout()`, `getCurrentUser()` |
| `front/src/api/types.ts` | créer | types communs du contrat, à l'identique (plan.md 4) + `ApiErrorBody`, `ValidationErrorBody`, `UserResponse` |
| `front/src/auth/AuthContext.tsx` | créer | `AuthProvider`, `useAuth()` : `user`, `isLoading`, `loadError`, `login`, `logout` |
| `front/src/auth/RequireRole.tsx` | créer | chargement, puis redirection vers `/login?redirect=…`, puis « Accès refusé », puis `<Outlet/>` |
| `front/src/auth/roleHome.ts` | créer | `getHomePathForRole(role)` : chemin d'accueil de chaque rôle |
| `front/src/utils/redirect.ts` | créer | `getSafeRedirect(value)` : n'accepte qu'un chemin interne (`/…`, ni `//` ni `/\`) |
| `front/src/utils/dates.ts` | créer | `formatDate`, `formatTime`, `formatDateTime`, `formatTimeRange`, avec `Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris' })`, sans dépendance |
| `front/src/pages/LoginPage.tsx` | créer | formulaire email et mot de passe (`autocomplete`), erreurs, redirection, mention « contactez l'administration » |
| `front/src/pages/AccessDeniedPage.tsx`, `NotFoundPage.tsx`, `ComingSoonPage.tsx` | créer | pages génériques : « Accès refusé. », « Page introuvable. », « Bientôt disponible » |
| `front/src/layouts/AdminLayout.tsx`, `TrainerLayout.tsx`, `StudentLayout.tsx` | créer | en-tête commun et navigation du rôle, d'après les maquettes |
| `front/src/layouts/AppHeader.tsx` | créer | nom de l'appli, utilisateur, bouton « Déconnexion » (partagé par les 3 layouts) |
| `front/src/components/ui/Button.tsx`, `TextField.tsx`, `Alert.tsx` | créer | composants d'interface de base, sans appel à l'API |
| `front/src/index.css` | créer | thème : variables CSS, typographie, cibles tactiles de 44 px minimum |
| `front/src/test/setup.ts`, `front/src/test/fixtures.ts` | créer | setup Vitest ; un `User` par rôle, conforme au contrat ; helper `mockFetch` |
| `front/src/**/*.test.ts(x)` | créer (par test-developer) | voir l'étape 8 |
| `api/.dockerignore` | créer (déplacé depuis `docker/2img/back/.dockerignore`) | propriété de B ; ESIGN-01 ne le crée pas |
| `docker/2img/docker-compose.dev.yml` | modifier | contextes `../../api` et `../../front`, `dockerfile: ../docker/2img/{back,front}/dockerfile`, volumes `../../api:/app` et `../../front:/app`, `SESSION_DRIVER` et `SESSION_COOKIE_SECURE` passés au `backend` (plus les variables de `start/env.ts` fournies par A) |
| `docker/2img/docker-compose.prod.yml` | modifier | mêmes corrections de chemins et de variables ; non testé (ESIGN-18) |
| `docker/2img/back/dockerfile` | modifier | `node:22-alpine` → `node:24-alpine` (étapes inchangées ; commande de dev à aligner avec A) |
| `docker/2img/front/dockerfile` | modifier | `node:22-alpine` → `node:24-alpine` (étapes `dev`, `build`, `prod` inchangées) |
| `docker/2img/front/vite.config.ts`, `docker/2img/front/.dockerignore`, `docker/2img/back/.dockerignore` | supprimer | déplacés dans `front/` et `api/` (Docker ne lit que le `.dockerignore` du contexte) |
| `docker/2img/.env.dev` → `docker/2img/.env.example` | retirer de git (`git rm --cached`) et créer le modèle | valeurs factices, `APP_KEY=` vide, `SESSION_DRIVER=database`, `SESSION_COOKIE_SECURE=false` |
| `docker/2img/.env.prod` → `docker/2img/.env.prod.example` | renommer et modifier | valeurs d'exemple uniquement, `APP_KEY=` vide, `SESSION_DRIVER=database`, `SESSION_COOKIE_SECURE=true` |
| `.gitignore` (racine) | créer | `.env`, `.env.*` sauf `!.env.example` et `!.env.*.example`, `node_modules/`, `dist/`, `coverage/`, `.DS_Store` |
| `.nvmrc` (racine) | créer | `24` |
| `docker/README.md` | modifier (réécrire) | structure réelle, commandes de lancement (depuis la racine et depuis `docker/2img/`), seed, dépannage (cookie `Secure` en HTTP), prod renvoyée à ESIGN-18 |
| `plan.md` (section Dev B uniquement) | modifier | statut d'ESIGN-02, journal de Dev B |

Note pour plan.md 3.1 : `front/src/layouts/*`, `front/src/pages/{LoginPage,AccessDeniedPage,NotFoundPage,ComingSoonPage}.tsx`, `front/src/test/*`, `api/.dockerignore`, `docker/2img/*`, `.gitignore` et `.nvmrc` sont des fichiers du socle (B). La navigation de `AdminLayout` et `TrainerLayout` sera complétée par les tickets de B ; A n'a pas besoin d'y toucher.

## Modèle de données

Aucun changement : pas de migration, le front n'a pas de base. Les types de `front/src/api/types.ts` reprennent **à l'identique** le contrat de plan.md 4 (`Role`, `User`, `SeanceStatus`, `AttendanceStatus`, `Seance`, `Emargement`), plus :
```ts
type ApiErrorBody = { message: string }
type ValidationErrorBody = { errors: { field: string; message: string }[] }
type UserResponse = { user: User }   // POST /auth/login et GET /me
```

## Organisation des routes (pour que personne ne retouche `App.tsx`)

Les groupes protégés sont des **routes sans chemin**, qui enveloppent un layout. Les routes de zone y sont ajoutées avec des **chemins absolus**, ce qui permet à `/scan` (zone A) de vivre dans l'espace apprenant.

| Groupe dans `App.tsx` | Protection | Layout | Routes importées |
|---|---|---|---|
| formateur | `RequireRole roles={['FORMATEUR','ADMIN']}` | `TrainerLayout` | `planningRoutes` (`/formateur`, `/formateur/seances/:id`), `seanceLiveTrainerRoutes` (`/formateur/seances/:id/appel`, `/suivi`) |
| plein écran | `RequireRole roles={['FORMATEUR','ADMIN']}` | aucun (`<Outlet/>`) | `seanceLiveFullscreenRoutes` (`/formateur/seances/:id/qr`, pour le projecteur) |
| admin | `RequireRole roles={['ADMIN']}` | `AdminLayout` | `adminRoutes` (`/admin`, `/admin/*`) |
| apprenant | `RequireRole roles={['APPRENANT']}` | `StudentLayout` | `studentRoutes` (`/apprenant`, `/apprenant/historique`), `seanceLiveStudentRoutes` (`/scan`) |

Chaque fichier de zone exporte des `RouteObject[]` (type de `react-router`). Les pages d'accueil provisoires sont **dans les fichiers de zone de B** (et non dans `App.tsx`), pour que les tickets de B les remplacent sans toucher `App.tsx`. Les tableaux de la zone A sont vides, avec un commentaire JSDoc qui indique les URLs du contrat.

## Étapes

1. **Initialiser `front/`** (avec Node 24 : `nvm install 24`).
   - `npm create vite@latest front -- --template react-ts`, puis supprimer les fichiers de démonstration (logo, compteur, `App.css`).
   - `npm i react-router`, puis `npm i -D vitest jsdom @testing-library/react @testing-library/dom`.
   - Ajouter le script `"test": "vitest run"`, le champ `engines` et la règle oxlint (`react/no-danger`) qui interdit `dangerouslySetInnerHTML`.
   - Créer `.nvmrc` à la racine.
   - Vérifier que `npm run lint` et `npm run build` passent.

2. **Maquettes et thème.**
   - Ouvrir les maquettes du dossier `maquette/` (voir décision 8) et relever : couleur principale, couleurs d'état (présent, retard, absent), typographie, en-tête et navigation de chaque rôle. Les reporter en variables CSS dans `index.css`.
   - Écrire `index.css` (variables CSS) et `components/ui/*` (`Button`, `TextField`, `Alert`).
   - **Thème par défaut** si les maquettes sont inaccessibles :
     - police système, fond clair, texte quasi noir ;
     - couleur principale bleue (`#1d4ed8`), erreur rouge, succès vert ;
     - boutons d'au moins 44 px de haut et champs larges, mise en page mobile d'abord (l'apprenant est sur téléphone) ;
     - contraste conforme WCAG AA.
   - Noter dans le journal de Dev B si les maquettes ont été consultées.

3. **Types et client HTTP.**
   - Écrire `api/types.ts` (contrat à l'identique).
   - Écrire `api/client.ts` :
     - `apiRequest(method, path, { body, redirectOnUnauthorized = true })` ;
     - lecture du cookie avec `document.cookie` et `decodeURIComponent` ;
     - `GET /api/health` préalable si le cookie XSRF manque ;
     - construction de l'`ApiError` (message de l'API, sinon message français selon le statut) ;
     - redirection sur 401 par `window.location.assign('/login?redirect=' + encodeURIComponent(pathname + search))`. Le rechargement complet remet l'état à zéro, ce qui est voulu après une session expirée.
   - Écrire `api/auth.ts`.
   - Constantes nommées (`LOGIN_PATH`, `XSRF_COOKIE_NAME = 'XSRF-TOKEN'`, `XSRF_HEADER_NAME = 'X-XSRF-TOKEN'`) ; JSDoc sur chaque export.

4. **Utilitaires.** Écrire `utils/dates.ts` (`Intl`, fuseau `Europe/Paris` forcé, locale `fr-FR`), `utils/redirect.ts` (`getSafeRedirect`) et `auth/roleHome.ts`.

5. **Authentification.**
   - `AuthContext.tsx` : `GET /api/me` au montage, sans redirection. `login()` met `user` à jour à partir de `{ user }`. `logout()` appelle l'API puis vide `user`. Gérer l'erreur réseau au démarrage (message + « Réessayer »).
   - `LoginPage.tsx` : formulaire contrôlé, bouton désactivé pendant l'envoi, messages d'erreur, mention « Mot de passe oublié : contactez l'administration », `navigate(getSafeRedirect(redirect) ?? getHomePathForRole(user.role), { replace: true })`. Même redirection si l'utilisateur est déjà connecté.

6. **Garde de rôle, layouts et routes.**
   - `RequireRole.tsx` : écran de chargement, puis `<Navigate to={'/login?redirect=…'} replace />`, puis `<AccessDeniedPage/>`, puis `<Outlet/>`.
   - Layouts et `AppHeader` : la déconnexion appelle `useAuth().logout()`, puis `navigate('/login')`.
   - Pages génériques, les 4 fichiers `routes/*.tsx`, puis `App.tsx` organisé comme dans le tableau ci-dessus. `/` redirige vers l'accueil du rôle ou vers `/login`.

7. **Vite, Docker et environnement** (on reste dans `docker/2img/`).
   - **Vite.** Déplacer `docker/2img/front/vite.config.ts` vers `front/vite.config.ts` (fusionné avec celui du gabarit) :
     - ajouter `/__transmit` au proxy ;
     - ajouter `xfwd: true` sur les deux entrées, pour que l'API voie la vraie IP ;
     - garder `VITE_PROXY_TARGET` et le bloc `preview` ;
     - ajouter le bloc `test`.
   - **`.dockerignore`.** Créer `front/.dockerignore`. Déplacer `docker/2img/back/.dockerignore` vers `api/.dockerignore`. Supprimer `docker/2img/front/.dockerignore` (vide).
   - **Dockerfiles.** Passer les deux en `node:24-alpine`.
   - **Composes.** Corriger `docker-compose.dev.yml` et `docker-compose.prod.yml` : contextes, `dockerfile:`, volumes, variables de session.
   - **Environnement.**
     - `git rm --cached .env.dev` et créer le modèle `.env.example` (puis `cp .env.example .env.dev` en local).
     - `git mv .env.prod .env.prod.example`, puis le nettoyer (`APP_KEY=` vide, valeurs d'exemple).
     - Créer le `.gitignore` racine.
     - Si les anciennes valeurs de `.env.prod` ont servi sur un vrai serveur, les changer : elles restent dans l'historique git.
   - **Documentation.** Réécrire `docker/README.md`.
   - **Vérification.**
     - `docker compose -f docker/2img/docker-compose.dev.yml --env-file docker/2img/.env.dev config`, puis la même chose pour la prod avec `.env.prod.example`.
     - Ensuite `... up --build --no-deps db frontend`. Le service `backend` ne se construit qu'une fois `api/` présent : c'est attendu avant la fusion d'ESIGN-01.

8. **Tests (Vitest, `fetch` simulé).**
   - `client.test.ts` :
     - en-tête XSRF présent sur POST, absent sur GET ;
     - `GET /api/health` préalable sans cookie ;
     - 204 ;
     - 401 → `location.assign('/login?redirect=…')` ;
     - pas de redirection quand elle est désactivée, ni sur `/login` ;
     - `ApiError` avec `message` et `fieldErrors` ;
     - erreur réseau → statut 0.
   - `redirect.test.ts` : chemins sûrs et dangereux.
   - `dates.test.ts` : heure d'hiver, heure d'été, plage horaire.
   - `AuthContext.test.tsx` : `/me` en 200 et en 401 ; `logout`.
   - `RequireRole.test.tsx` :
     - non connecté → redirection avec `redirect` ;
     - mauvais rôle → « Accès refusé. » ;
     - bon rôle → contenu ;
     - l'admin est accepté sur le groupe formateur.
   - `LoginPage.test.tsx` :
     - connexion de chaque rôle → accueil du rôle ;
     - `redirect=/scan?seance=1&code=abc` → retour au scan ;
     - `redirect=//evil.com` → accueil ;
     - 401 → « Identifiants incorrects. » ; 429 → message ;
     - double clic → un seul appel.

9. **Démo de bout en bout (après la fusion d'ESIGN-01).**
   - `docker compose -f docker/2img/docker-compose.dev.yml --env-file docker/2img/.env.dev up --build`.
   - `docker compose -f docker/2img/docker-compose.dev.yml --env-file docker/2img/.env.dev exec backend node ace migration:fresh --seed`.
   - Connexion avec admin, F1 et un apprenant ; l'apprenant tape `/admin` ; déconnexion puis reconnexion **sans recharger la page**, pour vérifier le renouvellement du jeton CSRF.
   - Mettre à jour la ligne d'ESIGN-02 et le journal de Dev B dans `plan.md`.

## Points à coordonner avec ESIGN-01

Ce que le front attend de l'API, à valider avec Dev A avant la fusion :

1. **Cookie `XSRF-TOKEN` lisible par le JS** : Shield `csrf.enableXsrfCookie: true`, cookie **non `httpOnly`**, `path=/`. L'API vérifie l'en-tête `X-XSRF-TOKEN` envoyé avec la valeur du cookie décodée (`decodeURIComponent`), comme le fait axios. À vérifier ensemble : connexion par le navigateur, sans exception CSRF dans les routes du socle.
2. **Le cookie XSRF est posé par toute réponse de `/api`**, y compris `GET /api/me` qui répond 401 et `GET /api/health` : le middleware Shield s'exécute avant l'authentification. Après `POST /auth/logout` et après la connexion (l'identifiant de session est régénéré), le jeton reste utilisable, ou bien un nouveau cookie est renvoyé.
3. **Cookie de session `Secure` piloté par `SESSION_COOKIE_SECURE`** (`false` dans `.env.dev`, `true` en prod), lu dans `start/env.ts` et `config/session.ts`. `SESSION_DRIVER=database` (choix d'ESIGN-01 : la session doit pouvoir être détruite côté serveur à la déconnexion). Sinon, la connexion échoue depuis un téléphone en `http://<ip>:5173` (démo du scan), et sur Safari même en `localhost`. Pour la même raison, `SameSite=Lax` sans attribut `domain`.
4. **IP réelle derrière le proxy** : le proxy de Vite envoie `X-Forwarded-For` (`xfwd: true`). L'API doit faire confiance au proxy (`trustProxy` dans `config/app.ts`, au minimum pour les adresses du réseau Docker et de localhost), pour que `request.ip()` donne la vraie IP (`ip_address` de l'émargement, limiteur de connexion et de scan).
5. **Format des erreurs** (contrat de plan.md 4) : `{ message }` en français pour 401, 403, 404, 429 et 5xx, et `{ errors: [{ field, message }] }` pour 422. Les gestionnaires par défaut d'Adonis renvoient `{ errors: [{ message: 'Unauthorized access' }] }` en anglais : à normaliser dans le gestionnaire d'exceptions. Le front se rabat sur un message français selon le statut si `message` manque.
   - `POST /auth/login`, mauvais identifiants : **401** `{ message: 'Identifiants incorrects.' }`.
   - Compte désactivé : **tranché par ESIGN-01** : `401 { message: "Ce compte est désactivé. Contactez l'administration." }`, à la connexion comme en pleine session. Le front affiche le message reçu.
   - Trop d'essais : **429** `{ message }`, avec l'en-tête `Retry-After` si possible.
   - Échec CSRF : **403** `{ message }` (le front l'affiche tel quel).
6. **`GET /api/me`** : `200 { user }` ou **401 sans redirection côté serveur**, jamais une page HTML ni un 302. Toutes les erreurs de `/api` sont du JSON, même avec `Accept: */*`.
7. **Forme de `user`** : `{ id, email, firstName, lastName, role }` en camelCase (sérialisation Lucid), sans `password_hash` ni `is_active`.
8. **Préfixe `/api` porté par les routes d'Adonis** (et non retiré par le proxy) : le proxy de Vite et le futur reverse proxy transmettent le chemin tel quel. Transmit reste sur `/__transmit` (chemin par défaut).
9. **Docker** :
   - le service s'appelle `backend` et écoute sur `HOST=0.0.0.0`, `PORT=3333` ;
   - le Dockerfile de l'API est `docker/2img/back/dockerfile`, propriété de B, en Node 24 ;
   - `api/.dockerignore` est créé par B (ESIGN-01 ne le crée pas) ;
   - commande de dev : **`node ace serve --hmr`** dans Docker (Dockerfile actuel) ; `--watch` reste possible hors Docker ;
   - liste des variables de `start/env.ts` : **celle du tableau « Variables d'environnement » du plan d'ESIGN-01** (`APP_KEY`, `DB_*`, `SESSION_DRIVER`, `SESSION_COOKIE_SECURE`, `TZ`…) pour les composes et les fichiers `.env`. `QR_EXTEND_MINUTES` est ignorée et doit rester optionnelle ;
   - `package-lock.json` doit être présent dans `api/` (`npm ci` dans le Dockerfile) ;
   - A est prévenu de la création du `.gitignore` et du `.nvmrc` racine.
10. **Comptes du seed** documentés par A dans le `README.md` racine : le front ne fait que s'y référer.

## Risques et points d'attention

- **Redirection ouverte** : `redirect` vient de l'URL. Seuls les chemins internes passent (`getSafeRedirect`, testé).
- **Boucle de redirection** : ne jamais rediriger sur 401 pour `/api/me`, `/api/auth/login` ou quand on est déjà sur `/login`.
- **Écran blanc ou clignotement** : `RequireRole` attend la fin du chargement de `/api/me` avant de décider.
- **Chemins Docker relatifs** :
  - `context` et les volumes sont relatifs au **dossier du fichier compose** (`docker/2img/`), même lancé depuis la racine avec `-f` ;
  - `dockerfile` est relatif au **contexte** ;
  - `--env-file` est relatif au **dossier courant**.
  À vérifier avec `docker compose config` et à expliquer dans `docker/README.md`.
- **`.dockerignore`** : sans `api/.dockerignore` ni `front/.dockerignore`, les `node_modules` du Mac seraient copiés dans l'image (build lent, binaires incompatibles avec Alpine).
- **Interdépendance** : avant la fusion d'ESIGN-01, le service `backend` ne peut pas se construire. On valide avec les tests simulés et `up --no-deps db frontend`. La démo de bout en bout a lieu après la fusion. Les écarts au contrat se corrigent dans le fichier du propriétaire, sans modifier le contrat seul.
- **Prod non testée** : `docker-compose.prod.yml` sert le front avec `vite preview`, ce qui ne convient pas à une vraie prod. Seuls ses chemins sont corrigés ; nginx, HTTPS, HSTS et CSP relèvent d'ESIGN-18.
- **Sécurité front** :
  - aucune donnée de session dans `localStorage` ;
  - pas de `dangerouslySetInnerHTML` (lint) ;
  - pas d'URL d'API en dur ;
  - dépendances limitées à `react`, `react-dom` et `react-router` (le reste uniquement en développement).
  - `VITE_PROXY_TARGET` n'est lu que par `vite.config.ts` (Node), jamais par `import.meta.env` dans le code du navigateur.
- **Dates** : forcer `timeZone: 'Europe/Paris'` dans chaque formateur. Sinon le résultat dépend du fuseau du poste ou du conteneur, et les tests deviennent instables. Les images Node officielles incluent l'ICU complet (locale `fr-FR` disponible).
- **Docker sur macOS** : `usePolling` est conservé pour le rechargement à chaud. Les `node_modules` restent dans des volumes anonymes, pour ne pas mélanger les binaires macOS et Alpine.
- **Fichiers figés** : après la fusion, `App.tsx`, `main.tsx`, `api/client.ts`, `api/types.ts`, `auth/*`, `utils/*`, `components/ui/*` et `index.css` ne bougent plus (plan.md 3.1). Il faut donc bien vérifier, avant la PR, que les quatre fichiers de routes couvrent toutes les URLs du contrat, y compris le plein écran du QR.
- **Deadline (demain)** : si le temps manque, garder dans l'ordre :
  1. client, auth, `RequireRole`, routes ;
  2. compose de dev ;
  3. tests ;
  4. finition visuelle des maquettes.
  Le thème par défaut suffit pour la démo J1.
