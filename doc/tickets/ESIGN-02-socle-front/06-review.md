Ticket : ESIGN-02
Zone : B
Agent : code-reviewer
Outil : Claude Code
Date : 2026-12-16
Verdict : 🔁 Changements demandés

# Review — ESIGN-02 socle front et Docker

## Verdict : 🔁 Changements demandés

Le code du front est propre, bien découpé, documenté et bien testé : aucun point bloquant. Deux points **importants** concernent le dépôt, pas le code : `.env.dev` est encore versionné (convention 4.2), et le diff contient des sections partagées de `plan.md` et les maquettes (zone). Chacun se corrige en quelques minutes ; le reste n'est que mineur.

## Commandes lancées (Node v24.24.0, `front/`)

| Commande | Résultat |
|---|---|
| `npm run test` | ✅ 11 fichiers, **113 tests verts** (1,11 s), code de sortie 0 |
| `npm run lint` (oxlint) | ✅ aucune erreur ni avertissement, code de sortie 0 |
| `npm run build` (`tsc -b && vite build`) | ✅ 44 modules, JS 320,72 ko (101,51 ko gzip), CSS 5,28 ko, code de sortie 0 |

Vérifications complémentaires :
- TypeScript 7.0.2 : `strict` est actif par défaut (fichier sonde compilé hors projet : `TS7006 implicit any` et `TS2322 null` levés), même si `tsconfig.app.json` ne l'écrit pas.
- Tous les identifiants de tests de `02-tests.md` sont présents dans le code (F6, F14 et F23 sont volontairement inutilisés, ligne 17 de `02-tests.md`).
- Branche à jour : `merge-base HEAD origin/develop` = `c37fe97` = `origin/develop`. L'anomalie 2 de la QA (branche en retard) est réglée ; l'anomalie 1 aussi (`.DS_Store` retiré de l'index, `D  .DS_Store`).

## Problèmes

1. `docker/2img/.env.dev` (fichier suivi, modifié par ce ticket) et `.gitignore:8-10` · **important** · La convention 4.2 exige que `.env.dev`, `.env.test` et `.env.prod` ne soient jamais versionnés, et qu'un `.env.example` sans secret le soit. Ici `.env.dev` reste suivi (`git ls-files docker/2img/` le liste, `git check-ignore` ne l'ignore pas), et le commentaire du `.gitignore` l'assume. La décision 2 de `01-plan.md` dit l'inverse, mais le plan du ticket est en dernière position dans l'ordre de priorité (convention, section 1) : la convention l'emporte, sans conflit à remonter dans `blocage.md`. D7 (`docker/2img/`) n'est pas en cause. Contenu de `.env.dev` non lu (convention 4.5).
   Correction la plus simple, compatible avec D7 :
   - `git rm --cached docker/2img/.env.dev` (le fichier reste sur le disque de chacun) ;
   - créer `docker/2img/.env.example`, versionné, avec toutes les variables du dev et des valeurs factices : `APP_KEY=` (vide, à générer), `DB_USER`, `DB_PASSWORD`, `DB_DATABASE=emargement_dev`, `SESSION_DRIVER=database`, `SESSION_COOKIE_SECURE=false`, `QR_ROTATION_SECONDS=30` ; garder `.env.prod.example` pour la prod ;
   - dans le `.gitignore` racine, remplacer les lignes 8 à 10 par :
     ```gitignore
     # Fichiers d'environnement : jamais versionnés (convention 4.2), seuls les modèles *.example le sont
     .env
     .env.*
     !.env.example
     !.env.*.example
     ```
   - `docker/README.md` : ligne 21 (arbre) `.env.example  # modèle à copier en .env.dev (ignoré par git)`, et une étape « Première fois : `cp docker/2img/.env.example docker/2img/.env.dev`, puis `node ace generate:key` pour `APP_KEY` » avant la ligne 29 ; adapter la section « Variables d'environnement » (l. 78-85) ;
   - prévenir Dev A (son `.env.dev` local disparaît de git mais reste sur son disque), et mettre à jour `01-plan.md` (décision 2, critère de la ligne 100) ainsi que les attentes M10 et M11 de `02-tests.md`.

2. `plan.md:36, 109-110, 192-206, 223-240, 345, 363` et `maquette/` (17 PNG non suivis) · **important** · Zone : le diff touche des sections **partagées** de `plan.md` : principes (§1), propriété des fichiers (§3.1), décisions D7 à D9 (§5), tableau des maquettes (§6), définition de « terminé » (§7) et ligne commune du journal. Il ajoute aussi `maquette/`. `plan.md` §3.1 ne donne à chacun que **sa** section (statut de la ligne 62, journal de Dev B ligne 369), et la convention (§2, Git) interdit de mélanger un commit de zone avec autre chose. Le contenu est légitime : il reprend des décisions prises par le développeur humain (D7 à D9). Le problème est seulement de les fusionner via une PR de feature de zone B, qui ne sera pas relue comme une modification du plan commun.
   Correction : sortir ces hunks et `maquette/` dans un commit et une petite PR `docs:` dédiés, annoncés à Dev A (comme pour `AGENTS.md` et `doc/`). Profiter de cette PR pour compléter §3.1 avec les fichiers du socle B que le tableau ne cite pas encore : `.nvmrc`, `front/src/layouts/*`, `front/src/pages/*Page.tsx` génériques, `front/src/test/*`, `docker/README.md`, `docker/2img/.env.example` (voir la note de la ligne 146 de `01-plan.md`). Ne garder dans la PR d'ESIGN-02 que la ligne 62 (statut) et le journal de Dev B (ligne 369).

3. `front/src/api/client.ts:36,64` · mineur · Booléen sans préfixe (convention 3.2 : `is`, `has`, `can`, `should`). `client.ts` est figé après ESIGN-02 : c'est maintenant ou jamais. → `shouldRedirectOnUnauthorized`.

4. `front/src/auth/roleHome.ts:10`, `front/src/pages/LoginPage.tsx:95`, `front/src/api/client.ts:185` · mineur · Fonctions qui ne commencent pas par un verbe (convention 3.2). → `getHomePath(role)`, `getLoginErrorMessage(error)`, `getFallbackMessage(status)`. Le nom `homePathForRole` vient du plan, mais la convention passe avant le plan du ticket.

5. `front/src/api/auth.ts:29` · mineur · Fonction d'appel API : la convention 3.2 impose `list`, `get`, `create`, `update` ou `delete` suivi de la ressource. → `getCurrentUser()`.

6. `front/src/auth/AuthContext.tsx:46,69` · mineur · Gestionnaire passé en prop `onRetry` mais nommé `retryLoading` (convention 3.2 : `handleXxx`). → `handleRetry`.

7. `front/vite.config.ts:8,12` · mineur · Constantes de module en `camelCase` (`target`, `proxy`), alors que la convention 3.2 demande `UPPER_SNAKE_CASE`. → `PROXY_TARGET`, `PROXY_RULES`.

8. `front/src/pages/LoginPage.tsx:13,97-98`, `front/src/api/client.ts:28,79`, `front/src/api/auth.ts:8` · mineur · Les statuts HTTP sont écrits tantôt en clair (`401`, `429`), tantôt en constante locale (`UNAUTHORIZED_STATUS` dans `auth.ts`). Le message 429 est dupliqué : `LoginPage.tsx:13` et `client.ts:28`. → Exporter depuis `client.ts` une constante `HTTP_STATUS = { UNAUTHORIZED: 401, TOO_MANY_REQUESTS: 429 } as const`, ainsi que `TOO_MANY_ATTEMPTS_MESSAGE`, puis les réutiliser dans `auth.ts` et `LoginPage.tsx`.

9. `front/src/api/client.ts:177-178` · mineur · `Array.isArray(unknown)` donne `any[]` : `error?.field` est donc un `any` implicite que `strict` ne détecte pas (convention 3.2 : pas de `any`). → `for (const error of errors as unknown[])`, puis un petit garde `isFieldError(error): error is { field: string; message: string }`.

10. `front/src/auth/AuthContext.tsx:20,73` · mineur · `loadError` est exposé dans le contexte, mais il vaut toujours `null` pour les consommateurs : en cas d'erreur, le fournisseur affiche `LoadErrorScreen` à la place des enfants. C'est un champ mort, qui peut induire en erreur. → Le retirer de `AuthContextValue` (le garder en état local).

11. `front/package.json:20,22` · mineur · `@testing-library/jest-dom` (et `@types/node`) ne figurent pas dans la liste des dépendances de `01-plan.md` (étape 1). La convention (§2, Périmètre) demande de justifier toute dépendance dans le plan. → Ajouter une ligne dans `01-plan.md` : `jest-dom` pour les assertions `toBeInTheDocument` (dev uniquement), `@types/node` pour `vite.config.ts` et `process.env.TZ` dans le setup des tests.

12. `doc/tickets/ESIGN-02-socle-front/01-plan.md:43,108,175` · mineur · Le plan cite encore ESLint, `eslint.config.js` et `no-restricted-syntax`, alors que le code utilise oxlint et `react/no-danger`. → Mettre le plan à jour (écart accepté, voir plus bas).

13. `front/tsconfig.app.json:2-23` · mineur · `strict` est actif grâce au défaut de TypeScript 7, mais il n'est pas écrit. Un débutant, ou un retour à TS 5, ne le verrait pas. → Ajouter `"strict": true` dans `compilerOptions` (aucun effet aujourd'hui, mais l'intention est explicite).

## Zone (contrôle zone-guard)

`git diff --name-only`, `git diff --cached --name-status` et les fichiers non suivis, comparés à `plan.md` §3.1 :

| Fichier | Verdict |
|---|---|
| `front/**` (hors `src/routes/seanceLive.tsx`), `front/.dockerignore`, `front/.oxlintrc.json`, `front/README.md` | ✅ socle B |
| `front/src/routes/seanceLive.tsx` (fichier de la zone A) | ✅ créé **vide** par le socle, comme prévu par §3.1 (« Le socle prépare ces fichiers vides ») |
| `docker/2img/*` (composes, Dockerfiles, `.env.prod` → `.env.prod.example`, suppression des deux `.dockerignore` et de `vite.config.ts`), `api/.dockerignore` (déplacé), `.gitignore` racine | ✅ B, décision D7 |
| `docker/README.md`, `.nvmrc` | ✅ socle B d'après `01-plan.md` (à ajouter au tableau §3.1, problème 2) |
| `.DS_Store` (retiré de l'index) | ✅ hygiène liée au `.gitignore` de B |
| `doc/tickets/ESIGN-02-socle-front/*` | ✅ propriétaire du ticket |
| `plan.md` lignes 62 et 369 | ✅ section de Dev B |
| `plan.md` §1, §3.1, §5, §6, §7 et journal commun ; `maquette/` | ❌ hors zone : problème 2 |
| `docker/2img/.env.dev` | ⚠️ fichier de B, mais il ne doit plus être versionné : problème 1 |

Aucun fichier de `api/` autre que `api/.dockerignore`, aucune migration, aucun changement de route ni de type du contrat (`api/types.ts` reprend §4 à l'identique, avec en plus `ApiErrorBody`, `ValidationErrorBody` et `UserResponse`, prévus par le plan).

Écart avec la convention 4.3 (composes à la racine, services `api` et `front`) : il est assumé par la décision D7 de `plan.md` (`docker/2img/`, services `db`, `backend`, `frontend`), qui passe avant la convention. Ce n'est pas une anomalie.

## Sécurité (contrôle security-reviewer)

- **CSRF** ✅ : `X-XSRF-TOKEN` (valeur décodée du cookie) sur toute méthode autre que `GET`, absent sur `GET` (`client.ts:67-69`). `GET /api/health` est appelé d'abord si le cookie manque. Aucune écriture en `GET`. Testé (T2 à T4), et vérifié par la QA dans un vrai navigateur, déconnexion puis reconnexion sans rechargement.
- **Redirection ouverte** ✅ : `getSafeRedirect` (`utils/redirect.ts`) refuse ce qui ne commence pas par `/`, ainsi que `//`, `\` et les blancs, donc `/\t/evil.com`. Le `redirect` est encodé à l'émission (`client.ts:199`, `RequireRole.tsx:26`). Testé, et contrôlé par la QA avec 8 variantes.
- **XSS** ✅ : aucun `dangerouslySetInnerHTML` ni `innerHTML` (grep), et `react/no-danger` en erreur dans oxlint (QA M2). Les données de l'utilisateur sont affichées en texte par React. La CSP relève d'ESIGN-18.
- **Cookies et stockage** ✅ : rien dans `localStorage` ou `sessionStorage` (testé F4), `credentials: 'include'`, session lue seulement via `GET /api/me`. `SESSION_COOKIE_SECURE` vaut `false` en dev et `true` en prod (convention 4.4).
- **Secrets** ⚠️ : `.env.prod` n'est plus suivi, et `.env.prod.example` ne contient que des valeurs factices. Il reste `.env.dev` versionné (problème 1). Aucune variable `VITE_` ni `import.meta.env` dans `src/` : `VITE_PROXY_TARGET` n'est lu que par `vite.config.ts`, côté Node, donc jamais envoyé au navigateur. Les anciennes valeurs de `.env.prod` restent dans l'historique git : ce n'étaient que des valeurs d'exemple, mais elles ne doivent servir nulle part.
- **Aucune règle métier dans le front** ✅ : `RequireRole` est documenté comme un simple confort d'affichage, et le 403 de l'API est relayé tel quel. Aucun `user_id` n'est envoyé. `dates.ts` ne fait que formater. Le bandeau « Connectez-vous pour signer » (`LoginPage.tsx:58`) ne fait qu'afficher un message.
- **À suivre** (hors ticket, ESIGN-18) : `vite.config.ts:30` `allowedHosts: true` en `preview`, déjà annoté.

## Écarts annoncés par le développeur

| Écart | Avis |
|---|---|
| oxlint + `react/no-danger` au lieu d'ESLint `no-restricted-syntax` | ✅ Accepté. Gabarit Vite actuel, plus léger, et l'intention (lint qui bloque `dangerouslySetInnerHTML`) est respectée et vérifiée (QA M2). Le seul `oxlint-disable` (`AuthContext.tsx:78`) vise un avertissement de Fast Refresh, et il est justifié en commentaire : ce n'est pas un contournement de contrôle. Plan à mettre à jour (problème 12). |
| `tsconfig.test.json` | ✅ Bonne idée : les tests sont vérifiés par `npm run build`, le code de prod reste sans les types de Node. |
| `ApiError.hasApiMessage` | ✅ Accepté : un booléen documenté suffit pour distinguer « 401 sans message » du message de l'API (compte désactivé), sans dupliquer la logique de repli. |
| `auth/HomeRedirect.tsx` | ✅ Accepté : 8 lignes, une responsabilité, et `App.tsx` reste purement déclaratif. |
| Libellés de rôle au masculin | ✅ Accepté : ce sont les noms des rôles du contrat. À revoir seulement si le client le demande. |
| Navigation limitée aux pages existantes | ✅ Accepté : pas de lien mort. Les layouts ne sont pas figés et seront complétés par les tickets de B. |

## Suggestions de la QA

| # | Avis |
|---|---|
| S2 : déconnexion réseau échouée, session serveur toujours active | Mineur, à garder tel quel pour jeudi. Côté front, il est impossible de détruire la session si le réseau est coupé. Afficher un avertissement serait mieux sur un poste partagé, mais `auth/*` sera figé : si l'équipe le veut, le faire **dans ce ticket**. `logout()` relancerait alors l'erreur sauf en 401, et `AppHeader` afficherait « La déconnexion n'a pas pu être confirmée. Réessayez ou fermez le navigateur. ». Sinon, noter la limite dans le journal. |
| S3 : pas de lien vers `/admin` dans l'espace formateur pour l'admin | Mineur, à faire dans ESIGN-04 ou ESIGN-11 (les layouts ne sont pas figés). Un lien « Administration » affiché si `user.role === 'ADMIN'` est un choix d'affichage, pas une règle métier. |
| S4 : nom de projet compose « 2img » partagé | Mineur. Attention : `name: esign` en tête du compose donne un nom lisible, mais **ne sépare pas** un worktree du clone principal (ils partageraient toujours le même nom). Pour faire tourner deux copies en parallèle, il faut `-p esign02` ou `COMPOSE_PROJECT_NAME`. Mettre `name: esign` et documenter `-p` dans `docker/README.md` (ici ou dans ESIGN-18). |
| S5 : `APP_KEY` d'exemple utilisable telle quelle | Mineur, mais valable et peu coûteux. Le texte d'exemple fait 56 caractères, donc il passe la validation. Mieux vaut `APP_KEY=` vide, avec le commentaire de la ligne 2 : `start/env.ts` refusera alors de démarrer tant qu'aucune clé n'est générée. La même règle vaut pour le futur `.env.example` (problème 1). Mettre à jour le critère de la ligne 99 de `01-plan.md`. |

## Nommage (convention 3.2 et glossaire 3.4)

Glossaire respecté : `Seance`, `Emargement`, `trainer` (`TrainerLayout`, `trainerUser`), `student` (`StudentLayout`, `studentUser`), `classroom`, `rollCallValidatedAt`, `finalStatus`. « session » ne désigne que la session de connexion. Les composants sont en `PascalCase`, un par fichier, et les fichiers non composants en `camelCase`. Les types sont sans préfixe ni suffixe, et les unions en `UPPER_SNAKE_CASE` comme le contrat. Les écarts relevés sont mineurs : problèmes 3 à 7.

## Points positifs

- `api/client.ts` est le seul point d'appel à `fetch`, lisible de haut en bas, avec des constantes nommées, des fonctions courtes et un JSDoc qui explique le pourquoi (cookie `httpOnly`, décodage du jeton, rechargement complet sur 401).
- `App.tsx` est déclaratif et les routes de zone sont en chemins absolus : ajouter une page ne touche jamais `App.tsx`. Cette promesse est vérifiée par des tests qui simulent un fichier de zone (`App.zoneRoutes.test.tsx`, `App.seanceLive.test.tsx`).
- `RequireRole` et `HomeRedirect` attendent `/api/me` avant de décider : pas de clignotement ni de fausse redirection.
- Les tests suivent Préparer / Agir / Vérifier, avec des titres en français reliés aux identifiants de `02-tests.md`. Ils vérifient le comportement (URL finale, requêtes envoyées, texte affiché), pas l'implémentation, et `mockFetch` répond 404 à tout appel imprévu.
- Les dates passent par `Intl` avec le fuseau forcé, et les tests tournent en `TZ=America/New_York`.
- Docker : les chemins relatifs sont expliqués dans le compose et dans le README, les `.dockerignore` sont à la racine des contextes, et les variables de session sont passées au `backend`.
- Accessibilité : libellés reliés aux champs, `role="alert"` et `role="status"`, cibles tactiles de 44 px.

## Corrections attendues avant fusion

1. Ne plus versionner `docker/2img/.env.dev`, ajouter `docker/2img/.env.example`, adapter le `.gitignore` et `docker/README.md` (problème 1).
2. Sortir les sections partagées de `plan.md` et `maquette/` dans une PR `docs:` dédiée, annoncée à Dev A (problème 2).

Les problèmes 3 à 13 et S2 à S5 sont mineurs. Les problèmes 3, 8 et 9 portent sur `client.ts`, qui sera figé après la fusion : il vaut mieux les traiter dans la même boucle.

Verdict : 🔁 Changements demandés (0 bloquant, 2 importants, 11 mineurs).

---

## Boucle 1

Date : 2026-12-16 · Outil : Claude Code · Verdict : ✅ Approuvé

### Commandes relancées (Node v24.24.0, `front/`)

| Commande | Résultat |
|---|---|
| `npm run test` | ✅ 11 fichiers, **113 tests verts**, code de sortie 0 |
| `npm run lint` (oxlint) | ✅ aucune erreur ni avertissement, code de sortie 0 |
| `npm run build` | ✅ 44 modules, JS 321,07 ko (101,67 ko gzip), code de sortie 0 |

### Vérification des points

| # | Point | Statut |
|---|---|---|
| 1 | `.env.dev` versionné | ✅ Le retrait de l'index est indexé (`D  docker/2img/.env.dev`), et le fichier est ignoré par `.gitignore:9` (`.env.*`). Le nouveau `docker/2img/.env.example` contient des valeurs factices et `APP_KEY=` vide, et il n'est pas ignoré (`.gitignore:10`). `.env.prod` est ignoré, `.env.prod.example` ne l'est pas. `docker/README.md` est à jour : arbre (l. 21), étape `cp` avant le premier lancement (l. 29-32), section « Variables d'environnement » (l. 87). `01-plan.md` (décision 2 révisée, critères l. 117-119) et `02-tests.md` (M10, M11) sont alignés. Contenu de `.env.dev` non lu (convention 4.5). |
| 2 | `plan.md` hors zone, `maquette/` | ✅ Le diff de `plan.md` ne contient plus que la ligne de statut d'ESIGN-02 et la ligne du journal de Dev B. `maquette/` n'est plus dans le worktree. |
| 3 | `shouldRedirectOnUnauthorized` | ✅ `client.ts:50,78,93,145` et `auth.ts:14,20,29`. Il ne reste aucune occurrence de l'ancien nom. |
| 4 | Fonctions avec verbe | ✅ `getHomePathForRole` (`roleHome.ts:10`), `getLoginErrorMessage` (`LoginPage.tsx:94`), `getFallbackMessage` (`client.ts:205`). |
| 5 | `getCurrentUser` | ✅ `auth.ts:27`, utilisé par `AuthContext.tsx:36`. |
| 6 | `handleRetry` | ✅ `AuthContext.tsx:46,69`. |
| 7 | `PROXY_TARGET`, `PROXY_RULES` | ✅ `vite.config.ts:8,12`. |
| 8 | Statuts HTTP et message 429 | ✅ `HTTP_STATUS` et `TOO_MANY_ATTEMPTS_MESSAGE` sont exportés par `client.ts:16-29`, puis réutilisés par `auth.ts` et `LoginPage.tsx`. La duplication du message est supprimée. |
| 9 | `any` implicite | ✅ `errors as unknown[]` et le garde `isFieldError` (`client.ts:191-202`). |
| 10 | `loadError` dans le contexte | Conservé, ce que j'accepte : la sonde de test de `AuthContext.test.tsx:21,27` (F1 à F3) le lit. Le champ est documenté, sans effet sur la sécurité ni sur la lisibilité. Reste mineur. |
| 11 | Dépendances justifiées | ✅ La table « Dépendances ajoutées » de `01-plan.md` (l. 129-131) justifie `jest-dom` et `oxlint`. |
| 12 | Plan qui citait ESLint | ✅ `01-plan.md:140` cite désormais `.oxlintrc.json` et `react/no-danger`. |
| 13 | `"strict": true` | ✅ Présent dans `tsconfig.app.json:20` et `tsconfig.node.json`. |
| S5 | `APP_KEY` d'exemple utilisable | ✅ `APP_KEY=` vide dans les deux modèles. |
| S2, S3, S4 | Suggestions de la QA | Inchangées, et toujours mineures. S3 est renvoyée à ESIGN-04 ou ESIGN-11, S4 à ESIGN-18 ou à une petite PR. S2 reste une limite connue, à noter dans le journal si l'équipe ne la traite pas. |

### Tests non affaiblis

`front/` n'est pas suivi par git : `git diff` ne peut donc pas comparer les tests. Je les ai comparés à la copie du front faite par la QA avant la boucle (`scratchpad/qa/frontcopy`, 17:15). Seuls trois fichiers de test diffèrent :
- `roleHome.test.ts` : import, titre du `describe` et appel renommés (`homePathForRole` → `getHomePathForRole`) ;
- `auth.test.ts` : import, deux titres T15 et deux appels renommés (`fetchCurrentUser` → `getCurrentUser`) ;
- `client.test.ts` : trois options renommées (`redirectOnUnauthorized` → `shouldRedirectOnUnauthorized`).

Aucun `expect`, aucune donnée et aucun test n'a été modifié ou supprimé. `fixtures.ts`, `renderApp.tsx` et `setup.ts` sont identiques. Le nombre de tests est le même : 113.

### Reste à faire au moment du commit

- `docker/2img/.env.example` n'est pas encore suivi (`??`) : il faut le `git add` avec le reste, sinon la PR supprimerait `.env.dev` sans fournir le modèle.
- Prévenir Dev A : `.env.dev` reste sur son disque, mais il n'est plus versionné.

Verdict : ✅ Approuvé (0 bloquant, 0 important ; restent `loadError` et les suggestions S2 à S4, toutes mineures).
