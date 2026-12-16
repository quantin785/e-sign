# Handoff : `feat/ESIGN-02-socle-front`

| | |
|---|---|
| Ticket | ESIGN-02 : socle front et Docker |
| Zone | B (socle) |
| État | développé dans le dossier de travail `../e-sign-ESIGN-02`, **à commiter et pousser** |
| Workflow | 6 étapes passées : QA ✅, review ✅ (après 1 boucle de correction) |
| Comptes rendus | [`doc/tickets/ESIGN-02-socle-front/`](../../../tickets/ESIGN-02-socle-front/) (plan, énoncé des tests, QA, review) |

## Ce que la branche apporte

### Front (`front/`)

React + Vite + React Router 7, TypeScript strict, Node 24.

- **`src/api/client.ts`** : seul endroit qui appelle l'API. `credentials: 'include'`, en-tête `X-XSRF-TOKEN` sur les écritures (avec un `GET /api/health` d'abord si le cookie manque), erreur typée `ApiError` (`status`, `message`, `fieldErrors`), redirection vers `/login?redirect=<page>` sur 401. Constantes `HTTP_STATUS` et `TOO_MANY_ATTEMPTS_MESSAGE`.
- **`src/api/auth.ts`** : `login`, `logout`, `getCurrentUser` (renvoie `null` sur 401, sans rediriger).
- **`src/api/types.ts`** : types communs du contrat (`plan.md` section 4). Les types propres à une zone vont dans le fichier de cette zone.
- **`src/auth/`** : `AuthContext` (`GET /api/me`), `RequireRole` (« Accès refusé. »), `getHomePathForRole`, `HomeRedirect`.
- **`src/utils/`** : `getSafeRedirect` (refuse les redirections vers un autre site), dates en français, fuseau `Europe/Paris` forcé.
- **Pages** : connexion (messages 401, 429, compte désactivé, réseau ; un double clic n'envoie qu'une requête), accès refusé, page introuvable, page « bientôt disponible ».
- **Layouts par rôle** (admin, formateur, apprenant) et thème repris des maquettes (`index.css`).
- **Routes par zone** : `src/routes/{seanceLive,planning,admin,student}.tsx`, déjà importés par `App.tsx`, qui est **figé**. Chaque zone ajoute ses pages dans son fichier.
- **`vite.config.ts`** : proxy `/api` et `/__transmit` vers l'API, avec `xfwd: true`.
- **Lint** : oxlint, règle `react/no-danger` en erreur (bloque `dangerouslySetInnerHTML`).

### Docker et dépôt

- On garde `docker/2img/` (décision D7). Les deux compose pointent vers `../../api` et `../../front` ; les images passent en `node:24-alpine`.
- **`.env`** : `.env.dev` et `.env.prod` sont retirés de git (convention 4.2). À la place : `docker/2img/.env.example` et `.env.prod.example`, sans secret, avec `APP_KEY` vide pour que l'API refuse de démarrer sans clé générée.
- `.gitignore` racine (`.env`, `.env.*`, sauf les `*.example`), `.nvmrc` (24), `api/.dockerignore`, `front/.dockerignore`. `.DS_Store` retiré de git.
- `docker/README.md` réécrit : première installation, variables, commandes.

## Vérifications

- `npm run test` : **113 tests verts** (Vitest) ; `npm run lint` et `npm run build` OK.
- QA en navigateur sans fenêtre avec une API simulée, puis avec la **vraie API d'ESIGN-01** : connexion des 3 rôles, retour sur `/scan?...` après connexion, « Accès refusé. », 429, 8 redirections piégées refusées, session expirée, déconnexion puis reconnexion.
- Docker : `compose config` valide en dev et en prod ; front lancé dans Docker en suivant le README depuis zéro, rechargement à chaud OK.

## Décisions et écarts à connaître

- oxlint au lieu d'ESLint ; `tsconfig.test.json` séparé pour garder les types Node hors du code du navigateur.
- `ApiError.hasApiMessage` distingue un message de l'API d'un message de repli.
- Libellés de rôle au masculin (l'API ne fournit pas de genre).
- La navigation des layouts ne pointe que vers des pages qui existent ; les tickets de la zone B ajouteront les autres.
- Une déconnexion qui échoue (réseau) vide quand même l'utilisateur côté front.

## Limites connues

- Si la déconnexion échoue côté réseau, la session reste active sur le serveur (suggestion QA S2).
- L'admin n'a pas de lien de retour vers `/admin` depuis l'espace formateur (S3, à faire dans ESIGN-04 ou ESIGN-11).
- Le projet Compose s'appelle `2img` : deux copies du dépôt partagent le même volume de base (S4).
- Le message « Ce compte est désactivé » ne s'affiche pas quand le compte est désactivé **pendant** la session (retour sur `/login` sans message).
- La production du front (nginx, HTTPS, HSTS) relève d'ESIGN-18.

## Pour reprendre

1. Commiter et pousser depuis `../e-sign-ESIGN-02` (commandes dans la conversation, format `feat(ESIGN-02): ...`), puis ouvrir la PR vers `develop`.
2. Prévenir le coéquipier : `docker/2img/.env.dev` n'est plus suivi. Après la fusion : `cp docker/2img/.env.example docker/2img/.env.dev`, puis générer l'`APP_KEY` (`openssl rand -base64 32`).
3. Démo complète après la fusion des deux socles : libérer le port 5173, puis `docker compose -f docker/2img/docker-compose.dev.yml --env-file docker/2img/.env.dev up --build` et `... exec backend node ace migration:fresh --seed`.
4. Tickets suivants de la zone B : ESIGN-04 (emploi du temps), puis 11, 12, 13, 14 (`plan.md` section 6).
