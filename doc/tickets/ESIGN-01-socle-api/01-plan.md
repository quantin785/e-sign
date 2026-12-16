# ESIGN-01-socle-api — Socle API : schéma complet, modèles, seed, connexion, policies

Branche : `feat/ESIGN-01-socle-api` · Dev A (zone A, socle) · en parallèle de ESIGN-02 (socle front et Docker, Dev B).

## Besoin

Créer `api/` en AdonisJS v7 (API JSON seule) branchée sur PostgreSQL, avec une authentification par session dans un cookie `httpOnly` et la protection CSRF de Shield. Le ticket pose **une fois pour toutes** le schéma de base de données (plus aucune migration ensuite), les modèles, un seed de démo qui contient tous les états dont les deux zones ont besoin, les 4 routes du socle (`login`, `logout`, `me`, `health`) conformes au contrat de `plan.md` section 4, les policies de base par rôle et les fichiers de routes vides de chaque zone.

## Type

Feature (socle technique).

## Questions ouvertes

Aucune : toutes les questions ont été tranchées par l'équipe (voir « Décisions prises »).

## Décisions prises

- **D1 à D6 de `plan.md`** : validées par l'équipe et appliquées (D1 : table `emargement_corrections` ; D2 : `OPEN` au premier enregistrement de l'appel ; D3 : ticket de signature en session ; D4 : commande + vérification à la lecture ; D5 : PNG en data URL ≤ 100 Ko, donc colonne `text` ; D6 : découpage 3.1).
- **Node 24 partout** : `api/.nvmrc` contient `24`, `api/package.json` déclare `"engines": { "node": ">=24" }`. En local, passer en Node 24 (nvm) avant le scaffolding. L'image Docker passe en `node:24-alpine` (B, ESIGN-02).
- **Emplacement des applis** : on garde `docker/2img/`, avec `api/` et `front/` à la racine comme dans AGENTS.md. Le compose pointe vers `../../api` et `../../front` ; c'est B qui le corrige dans ESIGN-02. Les services gardent leurs noms : `backend`, `frontend`, `db`.
- **Stockage des sessions** : store `database` (table `sessions`), pour que la session soit détruite côté serveur à la déconnexion ; store `memory` pour les tests (exigé par `loginAs`). Configurable par `SESSION_DRIVER`.
- **Durée de session** : comportement natif d'Adonis, `age: '1d'` glissant (prolongée à chaque requête). Pas de durée absolue.
- **Store du Limiter** (connexion maintenant, scan dans ESIGN-07) : `memory` (une seule instance de l'API, aucune migration). Limite assumée : compteurs perdus au redémarrage et non partagés entre plusieurs instances (on passerait alors à `database` ou `redis`).
- **`QR_EXTEND_MINUTES`** : ignorée par le socle ; déclarée optionnelle dans `start/env.ts`, non utilisée.
- **Contrainte de chevauchement des séances d'un formateur** : posée en base par une contrainte d'exclusion PostgreSQL (`btree_gist`, inclus dans l'image officielle `postgres:16-alpine`). Le service de B (ESIGN-11) garde sa vérification pour afficher un message clair ; la base reste le filet de sécurité en cas de requêtes simultanées.
- **Horodatages** : `created_at` / `updated_at` sur toutes les tables (AGENTS.md ne les listait que sur `User` et `Classroom`) ; `emargement_corrections` n'a que `created_at` (ligne jamais modifiée).
- **Seed** : limité à l'environnement `development` (mots de passe connus) ; la démo tourne avec le compose de dev.
- **Test fonctionnel du 403 par rôle** : routes de test déclarées **uniquement dans `tests/bootstrap.ts`** (avant le démarrage du serveur HTTP de test), qui appellent les abilities de base. Repli si Adonis ne le permet pas : tests unitaires des abilities, et test fonctionnel avec la première route admin (ESIGN-12).
- **Fichiers hors `api/`** : `.gitignore` racine, `docker/2img/.env.*`, `api/.dockerignore`, compose et Dockerfiles sont gérés par B (ESIGN-02). A crée `api/.env.example` et `api/.gitignore`.

## Règles métier concernées

- Le `user_id` d'une action vient **toujours** de `auth.user` : `GET /api/me` renvoie l'utilisateur de la session, rien n'est lu dans la requête.
- R13 formateur / R7 apprenant : un compte désactivé (`is_active = false`) ne peut **ni se connecter, ni agir**, même avec une session encore ouverte.
- R1 admin : seuls les comptes `ADMIN` ont les droits admin ; un rôle ne s'attribue jamais depuis la requête (aucune route du socle n'écrit le rôle).
- R6 formateur, R2 apprenant : droits vérifiés côté serveur par Bouncer (`403`), jamais seulement dans le front.
- R1, R2, R12 formateur : un formateur n'agit que sur **ses** séances et seulement sur la **séance en cours** (`Seance.isCurrent(now)`, de `starts_at - 15 min` à `ends_at`), jamais après clôture.
- Unicité : `UNIQUE(user_id, classroom_id)` sur `enrollments`, `UNIQUE(seance_id, user_id)` sur `emargements`, `UNIQUE(seance_id)` sur `qr_codes` (un seul QR par séance), `UNIQUE(email)` sur `users`.
- Un formateur ne peut pas avoir deux séances qui se chevauchent (contrainte en base).
- Statut final à la clôture (tableau de `doc/formateur/regle/regles-metier.md`) : `final_status` est une colonne distincte de `status` ; le seed de S3 couvre les 6 lignes.
- Corrections tracées (qui, quand, avant/après, motif) : table `emargement_corrections` (D1).
- Sessions : cookie `httpOnly`, `Secure`, `SameSite=Lax`, durée 1 jour, identifiant régénéré à la connexion, session détruite à la déconnexion ; CSRF Shield sur toute requête d'écriture (y compris `POST /api/auth/login`) ; aucune écriture en `GET`.
- Heure du serveur, dates en `timestamptz`.

## Critères d'acceptation

Connexion et session
- [ ] `POST /api/auth/login` avec `{ email, password }` valides (CSRF fourni) → `200 { user: { id, email, firstName, lastName, role } }`, sans aucun autre champ (pas de `passwordHash`, `isActive`, dates).
- [ ] L'e-mail est comparé sans tenir compte de la casse ni des espaces autour.
- [ ] Mauvais mot de passe ou e-mail inconnu → `401 { message: "E-mail ou mot de passe incorrect." }` (même message dans les deux cas).
- [ ] Compte désactivé avec le bon mot de passe → `401 { message: "Ce compte est désactivé. Contactez l'administration." }`, aucune session ouverte. (Le mot de passe est vérifié avant `is_active` : on ne révèle pas qu'un compte existe à qui ne connaît pas son mot de passe.)
- [ ] Compte sans mot de passe (`password_hash` nul, prévu pour le lien magique) → `401` « E-mail ou mot de passe incorrect. », sans erreur 500.
- [ ] Corps invalide (e-mail absent ou mal formé, mot de passe absent) → `422 { errors: [{ field, message }] }`, messages en français.
- [ ] Après 5 échecs en 1 minute pour le même couple e-mail + IP → `429 { message }` avec l'en-tête `Retry-After`, y compris avec le bon mot de passe, pendant 5 minutes. Une connexion réussie remet le compteur à zéro.
- [ ] L'identifiant de session (cookie de session) est **différent** avant et après la connexion (protection contre la fixation de session).
- [ ] Le cookie de session est `HttpOnly`, `SameSite=Lax`, avec une durée d'un jour ; `Secure` quand `SESSION_COOKIE_SECURE` est vrai (défaut : vrai en production, faux sinon).
- [ ] `GET /api/me` connecté → `200 { user }` (même format) ; sans session → `401 { message: "Vous devez être connecté." }`.
- [ ] Un utilisateur connecté puis désactivé en base → sa requête suivante sur une route protégée renvoie `401 { message: "Ce compte est désactivé. Contactez l'administration." }` et sa session est fermée.
- [ ] `POST /api/auth/logout` → `204`, puis `GET /api/me` avec le même cookie → `401`. Appelé sans session → `204` aussi (déconnexion idempotente).
- [ ] `GET /api/health` → `200 { ok: true }`, sans authentification.

CSRF
- [ ] Toute réponse pose le cookie `XSRF-TOKEN` (lisible par le JavaScript du front).
- [ ] `POST /api/auth/login` ou `/api/auth/logout` sans en-tête `X-XSRF-TOKEN` valide → `403 { message: "Jeton de sécurité invalide. Rechargez la page." }`.

Erreurs
- [ ] Toutes les erreurs sont en JSON au format `{ message }` (401, 403, 404, 429, 500) ou `{ errors: [{ field, message }] }` (422), même si le client n'envoie pas `Accept: application/json`. En production, une erreur 500 ne renvoie pas la pile d'appels.

Droits
- [ ] Abilities de base : `isAdmin`, `isTrainer`, `isStudent` ne sont vraies que pour le rôle correspondant.
- [ ] `SeancePolicy.view` : vrai pour l'admin et pour le formateur de la séance ; faux pour un autre formateur et pour un apprenant.
- [ ] `SeancePolicy.act` : vrai pour l'admin ; vrai pour le formateur de la séance seulement si `isCurrent(now)` et `status !== 'CLOSED'` ; faux sinon (autre formateur, apprenant, séance passée, à venir ou clôturée).
- [ ] Une route protégée par `isAdmin` appelée par un apprenant ou un formateur connecté (`loginAs`) → `403 { message: "Accès refusé." }`.

Modèle et schéma
- [ ] `Seance.isCurrent(now)` : faux à `starts_at - 15 min - 1 s`, vrai à `starts_at - 15 min`, vrai pendant la séance, vrai à `ends_at`, faux à `ends_at + 1 s`. Ne dépend que des horaires (pas du statut).
- [ ] Insérer deux fois le même `(user_id, classroom_id)` dans `enrollments`, le même `(seance_id, user_id)` dans `emargements`, deux QR pour une même séance, ou deux utilisateurs avec le même e-mail → erreur de contrainte de la base.
- [ ] Insérer une séance avec `ends_at <= starts_at`, ou une séance qui chevauche une autre séance du même formateur → erreur de contrainte ; deux séances simultanées de formateurs différents → acceptées ; deux séances qui se touchent (fin de l'une = début de l'autre) → acceptées.
- [ ] Une valeur hors énumération (`role`, `status`, `method`, `field`…) → erreur de contrainte.

Seed et structure
- [ ] `node ace migration:fresh --seed` aboutit et produit exactement les données de la section « Seed » ci-dessous ; à toute heure, S1 et S2 sont « en cours » (`isCurrent` vrai) juste après le seed.
- [ ] Les fichiers `start/routes/seance_live.ts`, `scan.ts`, `planning.ts`, `admin.ts`, `student.ts` existent, sont importés par `start/routes.ts`, et ne déclarent aucune route.
- [ ] `api/.nvmrc` vaut `24` et `api/package.json` déclare `engines.node` à `>=24`.
- [ ] `node ace test`, `npm run lint` et `npm run typecheck` passent.

## Fichiers impactés

Tous dans `api/` (créé par le starter kit, puis adapté). Rien dans `docker/`, `front/` ni à la racine du dépôt.

| Fichier | Action | Rôle |
|---|---|---|
| `api/` (starter kit AdonisJS v7 « API », guard session, PostgreSQL) | créer | squelette du projet |
| `api/.nvmrc` (`24`), `api/package.json` (`"engines": { "node": ">=24" }`) | créer / modifier | version de Node alignée |
| `api/.gitignore` | créer | ignore `node_modules`, `build`, `tmp`, `.env` (garde `.env.example`) |
| `api/.env.example`, `api/.env.test` | créer | variables documentées ; base de test séparée, `SESSION_DRIVER=memory` |
| `api/start/env.ts` | modifier | validation de toutes les variables (voir « Variables d'environnement ») |
| `api/config/app.ts` | modifier | `trustProxy` (adresses privées de Docker) pour avoir la vraie IP derrière le proxy |
| `api/config/session.ts` | modifier | store `database`, `age: '1d'`, `clearWithBrowser: false`, cookie `httpOnly`, `sameSite: 'lax'`, `secure` selon `SESSION_COOKIE_SECURE` |
| `api/config/shield.ts` | modifier | CSRF activé pour `POST/PUT/PATCH/DELETE`, `enableXsrfCookie: true`, `nosniff`, `frameGuard: deny` |
| `api/config/cors.ts` | modifier | désactivé : front et API ont la même origine |
| `api/config/auth.ts` | modifier | guard `web` (session) sur le modèle `User` |
| `api/config/limiter.ts` | créer | store `memory` |
| `api/config/database.ts` | modifier | connexion `pg` depuis `DB_*` |
| `api/config/transmit.ts` | créer | installation seule de `@adonisjs/transmit` (aucun canal, aucune route : ESIGN-08) pour figer `package.json` |
| `api/start/kernel.ts` | modifier | middlewares : réponse JSON forcée, session, shield, auth, bouncer ; middleware nommé `auth` |
| `api/start/limiter.ts` | créer | limiteur `loginThrottle` (5 essais / 1 min, blocage 5 min) |
| `api/start/validator.ts` | créer | messages VineJS en français |
| `api/start/routes.ts` | créer | 4 routes du socle sous `/api`, import des 5 fichiers de zone ; **figé ensuite** |
| `api/start/routes/seance_live.ts`, `scan.ts` (A) ; `planning.ts`, `admin.ts`, `student.ts` (B) | créer | vides, avec un commentaire qui indique la zone et le préfixe à utiliser |
| `api/app/exceptions/handler.ts` | modifier | toutes les erreurs au format `{ message }` / `{ errors: [{ field, message }] }`, messages en français |
| `api/app/middleware/auth_middleware.ts` | modifier | après authentification : si `is_active` est faux, déconnexion puis `401` |
| `api/app/middleware/force_json_response_middleware.ts` | garder (starter kit) | erreurs toujours en JSON |
| `api/app/controllers/auth_controller.ts` | créer | `login`, `logout`, `me` (courts) |
| `api/app/controllers/health_controller.ts` | créer | `{ ok: true }` |
| `api/app/services/auth_service.ts` | créer | `attemptLogin(email, password)` : limiteur, vérification du mot de passe, refus du compte désactivé |
| `api/app/validators/auth.ts` | créer | `loginValidator` (e-mail en minuscules, sans espaces) |
| `api/app/abilities/main.ts` | créer | `isAdmin`, `isTrainer`, `isStudent` |
| `api/app/policies/seance_policy.ts` | créer | `view`, `act` (partagée par les deux zones) |
| `api/app/policies/main.ts` | modifier | enregistre `SeancePolicy` |
| `api/app/models/user.ts`, `classroom.ts`, `enrollment.ts`, `seance.ts`, `qr_code.ts`, `emargement.ts`, `emargement_correction.ts` | créer | modèles Lucid, relations, énumérations exportées, `User.toApiJson()`, `Seance.isCurrent(now)` |
| `api/database/migrations/*` (8 fichiers, voir « Modèle de données ») | créer | schéma complet, **figé ensuite** |
| `api/database/factories/*` (un par modèle) | créer | données des tests des deux zones |
| `api/database/seeders/main_seeder.ts` | créer | seed de démo, découpé en petites fonctions |
| `api/tests/bootstrap.ts` | modifier | plugins `apiClient`, `sessionApiClient`, `authApiClient`, `shieldApiClient` ; migrations + transaction globale par test ; remise à zéro du limiteur ; routes de test du 403 |
| `api/tests/unit/socle/*`, `api/tests/functional/socle/*` | créer | tests du socle (le dossier `socle/` évite tout conflit avec les dossiers des zones) |
| `api/README.md` | créer | installation, commandes, comptes de démo (mot de passe `password`) |

`api/.dockerignore` n'est **pas** dans ce ticket : B le crée dans ESIGN-02.

## Modèle de données

Toutes les dates en `timestamptz`, toutes les clés étrangères en `ON DELETE RESTRICT` (rien n'est supprimé en cascade : on garde l'historique des présences). Énumérations en `text` + contrainte `CHECK` (`table.enum(..., { useNative: false })`), plus simple à faire évoluer qu'un type natif. Lucid sérialise en camelCase.

Ordre des migrations :

1. **`users`** : `id`, `email` (text, `UNIQUE`, stocké en minuscules), `first_name`, `last_name`, `role` (`ADMIN|FORMATEUR|APPRENANT`), `password_hash` (nullable), `is_active` (bool, défaut `true`), `created_at`, `updated_at`.
2. **`sessions`** : table attendue par le store `database` de `@adonisjs/session`.
3. **`classrooms`** : `id`, `name`, `start_date` (date), `end_date` (date), `is_archived` (bool, défaut `false`), timestamps ; `CHECK (end_date >= start_date)`.
4. **`enrollments`** : `id`, `user_id → users`, `classroom_id → classrooms`, `status` (`ACTIVE|LEFT|DONE`, défaut `ACTIVE`), `enrolled_at` (défaut `now()`), `left_at` (nullable), timestamps ; `UNIQUE(user_id, classroom_id)`.
5. **`seances`** : `id`, `classroom_id → classrooms`, `trainer_id → users`, `title`, `starts_at`, `ends_at`, `location`, `status` (`PLANNED|OPEN|CLOSED`, défaut `PLANNED`), `roll_call_validated_at` (nullable), `closed_at` (nullable), timestamps ; `CHECK (ends_at > starts_at)` ; index `(trainer_id, starts_at)` et `(classroom_id, starts_at)` ; `CREATE EXTENSION IF NOT EXISTS btree_gist` puis `EXCLUDE USING gist (trainer_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)` (intervalle semi-ouvert : deux séances qui se suivent ne se chevauchent pas).
6. **`qr_codes`** (modèle `QrCode`) : `id`, `seance_id → seances` (`UNIQUE`), `secret` (text, jamais sérialisé), `expires_at`, `created_by → users`, timestamps.
7. **`emargements`** : `id`, `seance_id → seances`, `user_id → users`, `status` (`PRESENT|LATE|ABSENT|EXCUSED`, non nul, fixé par l'appel), **`final_status`** (même énumération, nullable, calculé à la clôture), `signed_at` (nullable), `signature` (text nullable, data URL PNG, D5), `method` (`QR|MANUAL`, nullable), `entered_by → users` (nullable), `manual_reason` (text nullable), `ip_address` (nullable), `user_agent` (text nullable), timestamps ; `UNIQUE(seance_id, user_id)`.
8. **`emargement_corrections`** (D1) : `id`, `emargement_id → emargements`, `field` (`status|final_status`), `old_value` (nullable : `final_status` peut être vide avant correction), `new_value` (non nul), `reason` (text, non nul), `changed_by → users`, `created_at` (défaut `now()`) ; index `(emargement_id)`. Les valeurs `old_value`/`new_value` utilisent l'énumération des statuts.

Relations des modèles :
- `User` : `hasMany` `enrollments`, `emargements` ; `hasMany` `trainedSeances` (clé `trainer_id`). Mixin `withAuthFinder` avec `passwordColumnName: 'passwordHash'`. `passwordHash` jamais sérialisé. `toApiJson()` renvoie **exactement** `{ id, email, firstName, lastName, role }`.
- `Classroom` : `hasMany` `enrollments`, `seances`.
- `Enrollment` : `belongsTo` `user`, `classroom`.
- `Seance` : `belongsTo` `classroom`, `trainer` (User, `trainer_id`) ; `hasOne` `qrCode` ; `hasMany` `emargements`. Méthode `isCurrent(now = DateTime.now())` avec la constante `CURRENT_SEANCE_MARGIN_MINUTES = 15`, bornes incluses.
- `QrCode` : `belongsTo` `seance`, `creator` (`created_by`).
- `Emargement` : `belongsTo` `seance`, `student` (User, `user_id`), `enteredByUser` (`entered_by`) ; `hasMany` `corrections`.
- `EmargementCorrection` : `belongsTo` `emargement`, `changedByUser` (`changed_by`).

Les énumérations sont exportées par le modèle concerné (ex. `export const USER_ROLES = ['ADMIN', 'FORMATEUR', 'APPRENANT'] as const` dans `user.ts`, `ATTENDANCE_STATUSES` dans `emargement.ts`) et réutilisées par les migrations, les validateurs et les tests.

## Seed (section 3.2 de `plan.md`)

Un seul seeder `database/seeders/main_seeder.ts`, environnement `development`, découpé en fonctions (`createUsers`, `createClassrooms`, `createSeances`, `createClosedSeanceAttendance`). Toutes les heures sont calculées à partir de `const now = DateTime.now()` au moment du seed. Mot de passe de tous les comptes : `password`.

| Donnée | Détail |
|---|---|
| Admin | `admin@esign.test` |
| Formateurs | F1 `formateur1@esign.test`, F2 `formateur2@esign.test` |
| Apprenants | `apprenant1@esign.test` à `apprenant7@esign.test` ; `apprenant7` a `is_active = false` |
| C1 | apprenants 1 à 6 en `ACTIVE` ; apprenant 7 en `LEFT` (`left_at` renseigné : il a quitté la formation, compte désactivé) |
| C2 | classe active sans inscrit (suffit pour S2 et pour le refus « non inscrit » d'un apprenant de C1 dans ESIGN-07) |
| C3 | classe archivée (`is_archived = true`, dates passées) |
| S1 | F1, C1, `starts_at = now - 10 min`, `ends_at = now + 1 h 50`, `PLANNED`, appel non fait, aucun émargement |
| S2 | F2, C2, mêmes horaires que S1, `PLANNED` |
| S3 | F1, C1, `starts_at = now - 1 jour - 10 min`, durée 2 h, `CLOSED`, `roll_call_validated_at = starts_at + 5 min`, `closed_at = ends_at` |
| S4 | F1, C1, `now + 1 jour`, durée 2 h, `PLANNED` |
| S5 | F1, C1, `now + 7 jours`, durée 2 h, `PLANNED` |

**Émargements de S3** : les 6 inscrits actifs de C1 couvrent chacun une ligne du tableau du statut final ; la présence manuelle et la correction tracée sont portées par deux de ces lignes.

| Apprenant | `status` (appel) | Signature | `final_status` | Couvre |
|---|---|---|---|---|
| apprenant1 | PRESENT | `method = MANUAL`, `manual_reason = "Téléphone déchargé"`, `entered_by = F1`, `signed_at = starts_at + 10 min`, pas de tracé | PRESENT | Présent / oui **+ présence manuelle** |
| apprenant2 | PRESENT | non | ABSENT | Présent / non |
| apprenant3 | LATE | `method = QR`, `signed_at = starts_at + 25 min`, tracé PNG minimal, IP `192.0.2.10`, user agent de téléphone | LATE | Retard / oui **+ correction tracée** |
| apprenant4 | LATE | non | ABSENT | Retard / non |
| apprenant5 | ABSENT | — | ABSENT | Absent / — |
| apprenant6 | EXCUSED | — | EXCUSED | Excusé / — |

Correction tracée (illustre R8 formateur : arrivé après l'appel, repassé en Retard, puis a signé) : une ligne `emargement_corrections` sur l'émargement d'apprenant3, `field = status`, `old_value = ABSENT`, `new_value = LATE`, `reason = "Arrivé après l'appel"`, `changed_by = F1`, `created_at = starts_at + 20 min`.

apprenant7 (`LEFT`) n'a pas d'émargement : l'appel ne porte que sur les inscriptions `ACTIVE`. Les autres séances n'ont aucun émargement ni QR ; S3 n'a pas de QR (inutile pour la consultation).

## Variables d'environnement (`start/env.ts`)

| Variable | Validation | Source |
|---|---|---|
| `NODE_ENV` | `development`, `production` ou `test` | compose |
| `HOST`, `PORT` | requis | compose |
| `APP_KEY` | requis, ≥ 32 caractères | compose |
| `LOG_LEVEL` | requis | compose |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_DATABASE` | requis | compose |
| `SESSION_DRIVER` | optionnel, `database`, `memory` ou `cookie` ; défaut `database` | **à ajouter au compose par B** |
| `SESSION_COOKIE_SECURE` | optionnel, booléen ; défaut `true` si `NODE_ENV=production`, sinon `false` | **à ajouter au compose par B** (`false` en dev) |
| `QR_ROTATION_SECONDS` | optionnel, nombre, défaut 30 (utilisé par ESIGN-06) | compose |
| `QR_EXTEND_MINUTES` | optionnel, nombre, ignoré par le socle | compose |

Les variables absentes du compose sont optionnelles avec un défaut sûr : l'API démarre avec le compose actuel sans attendre B. Toutes figurent dans `api/.env.example`.

## Étapes

Chaque étape se termine par `npm run typecheck` et les tests concernés au vert.

1. **Scaffolding** (Node 24 en local) : `npm init adonisjs@latest api` avec le kit API, guard `session`, base `postgres` (vérifier les options exactes de la v7). Créer `api/.nvmrc` (`24`), déclarer `"engines": { "node": ">=24" }`, compléter `api/.gitignore`. Supprimer le code d'exemple non utilisé. Ajouter `@adonisjs/bouncer`, `@adonisjs/limiter`, `@adonisjs/transmit` (`node ace add …`). Vérifier `npm run lint`, `npm run typecheck`, `node ace test`.
2. **Configuration** : `start/env.ts`, `config/session.ts`, `config/shield.ts`, `config/cors.ts`, `config/app.ts` (`trustProxy`), `config/limiter.ts`, `api/.env.example`, `api/.env.test` (base `emargement_test`, `SESSION_DRIVER=memory`). Tests : bootstrap avec migrations et transaction globale.
3. **Migrations** dans l'ordre du « Modèle de données ». Vérifier `node ace migration:fresh` puis `migration:rollback` jusqu'au bout.
4. **Modèles + factories** avec relations, énumérations exportées, `User.toApiJson()`, `Seance.isCurrent(now)`. Tests unitaires : `isCurrent` (bornes), contraintes `UNIQUE`, `CHECK`, exclusion de chevauchement, énumérations.
5. **Gestion des erreurs** : `app/exceptions/handler.ts` (401, 403 Bouncer, 403 CSRF, 404, 422 VineJS, 429 Limiter, 500 sans pile en production), `start/validator.ts` (messages français).
6. **Authentification** : `loginValidator`, `start/limiter.ts`, `AuthService.attemptLogin` (limiteur `penalize` autour de `User.verifyCredentials`, puis refus si `!isActive`), `AuthController` (`login` → `auth.use('web').login(user)`, qui régénère l'identifiant de session ; `logout` → `logout()` puis `session.clear()` ; `me`), `auth_middleware` (refus du compte désactivé). Routes du socle dans `start/routes.ts`. Tests unitaires du service et tests fonctionnels des 4 routes, du CSRF, du 429, de la régénération de session.
7. **Droits** : `app/abilities/main.ts`, `app/policies/seance_policy.ts`. Tests unitaires des abilities et de `SeancePolicy` (formateur propriétaire / autre formateur / apprenant / admin × séance en cours / passée / à venir / clôturée) ; test fonctionnel du 403 via les routes de test de `tests/bootstrap.ts`.
8. **Fichiers de routes de zone** : créer les 5 fichiers vides, les importer depuis `start/routes.ts`. Chaque fichier commence par un commentaire : zone propriétaire, préfixe `/api`, middleware `auth` et policies à utiliser.
9. **Seed** : `main_seeder.ts` selon la section « Seed ». Vérifier `node ace migration:fresh --seed`, puis que S1 et S2 sont en cours et que S3 a bien 6 émargements et 1 correction.
10. **README de l'API** et démo : `curl` sur `/api/health`, récupération du `XSRF-TOKEN`, `POST /api/auth/login`, `GET /api/me`, `POST /api/auth/logout`.

## Tests attendus (pour `test-designer`)

- **Unitaires** (`tests/unit/socle/`) : `Seance.isCurrent` (5 bornes) ; `User.toApiJson` (champs exacts) ; `AuthService` (bon mot de passe, mauvais, e-mail inconnu, compte désactivé, mot de passe nul, e-mail en majuscules) ; abilities ; `SeancePolicy.view` et `act` ; contraintes de la base (UNIQUE ×4, CHECK horaires, exclusion de chevauchement, séances contiguës acceptées, énumérations).
- **Fonctionnels** (`tests/functional/socle/`, `loginAs` et `withCsrfToken`) : login 200 / 401 / 401 désactivé / 422 / 429 avec `Retry-After` ; régénération du cookie de session au login ; attributs du cookie ; `me` 200 / 401 / 401 après désactivation ; logout 204 puis `me` 401 ; CSRF absent → 403 ; `health` 200 ; format `{ message }` d'une route inconnue (404) ; 403 « Accès refusé. » sur une route réservée à l'admin.
- Le limiteur en mémoire garde ses compteurs entre deux tests : le vider dans le `setup` de chaque groupe concerné.

## Points à coordonner avec ESIGN-02 (Docker et front, propriété de B)

L'API **n'attend aucune modification de `docker/` pour démarrer en local** ; voici ce dont elle a besoin pour tourner dans Docker et en démo. Tout ce qui suit est réalisé par B.

1. **Contexte de build** : le compose de `docker/2img/` pointe vers `../../api` et `../../front` (volumes de dev compris : `../../api:/app`). Services : `backend`, `frontend`, `db`. Le README de `docker/` décrit encore `backend/`, `frontend/`, nginx et le port 80, à aligner.
2. **Node 24** : images `node:24-alpine` (l'API déclare `engines.node >= 24`).
3. **Variables à ajouter au compose** (service `backend`) : `SESSION_DRIVER=database` (dev et prod) et `SESSION_COOKIE_SECURE=false` en dev (HTTP). En prod, `SESSION_COOKIE_SECURE=true` dès qu'il y a HTTPS. `QR_EXTEND_MINUTES` peut rester, l'API l'ignore.
4. **Cookie `Secure` et démo sur téléphone** : un navigateur accepte un cookie `Secure` sur `http://localhost`, mais **pas** sur `http://192.168.x.x`. Une démo où le téléphone se connecte en HTTP par l'IP du réseau local échouera à la connexion (boucle vers `/login`) si `SESSION_COOKIE_SECURE=true`. Il faut soit HTTPS (ESIGN-18 ou un tunnel), soit `SESSION_COOKIE_SECURE=false` le temps de la démo, assumé et documenté.
5. **Proxy Vite** : ajout de `/__transmit` et de `xfwd: true` (transmet `X-Forwarded-For`, sinon l'API voit l'IP du conteneur front pour toutes les requêtes : limiteur et `ip_address` des signatures faussés). L'API fait confiance aux adresses privées (`trustProxy`).
6. **Migrations au démarrage** : le Dockerfile de prod lance `node ace.js migration:run --force` ; c'est compatible (le build Adonis contient `ace.js`, à revérifier en v7). Le seed n'est **pas** lancé automatiquement : `docker compose exec backend node ace db:seed` en dev.
7. **Base de test** : `node ace test` utilise une base `emargement_test` sur le même serveur PostgreSQL. Proposition : un script d'initialisation (`/docker-entrypoint-initdb.d`) qui la crée ; à défaut, `createdb` manuel documenté dans `api/README.md`. Le port 5432 exposé par le compose de dev suffit pour lancer les tests en local.
8. **`api/.dockerignore`** : créé par B dans ESIGN-02 (celui de `docker/2img/back/` n'est pas lu, il doit être à la racine du contexte de build). A n'y touche pas.
9. **Healthcheck** du service `backend` : `GET /api/health` (200 `{ ok: true }`).
10. **Front et CSRF** : le front doit avoir reçu le cookie `XSRF-TOKEN` avant son premier `POST`. L'appel `GET /api/me` au chargement (AuthContext) suffit, même s'il répond 401. Un `403` sur un `POST` signifie un jeton absent ou expiré : le front peut refaire `GET /api/me` puis réessayer une fois.
11. **Secrets et `.gitignore`** : le `.gitignore` racine et `docker/2img/.env.*` sont gérés par B. Rappel : `.env.prod` (mot de passe de base, `APP_KEY`) est commité ; le renommer en `.env.prod.example` et ignorer les vrais `.env`. Son `APP_KEY` (30 caractères) ne passe pas la règle « ≥ 32 caractères » de `start/env.ts`. Côté API, A crée `api/.gitignore` et `api/.env.example`.
12. **Paquets npm** : `api/package.json` appartient à A ; si B a besoin d'une dépendance (ex. PDF pour ESIGN-15), il prévient pour éviter un conflit sur `package-lock.json`. C'est pour cela que le socle installe déjà Bouncer, Limiter et Transmit.

## Risques et points d'attention

- **Le schéma est figé après ce ticket** : relire les migrations avec B avant la fusion (noms de colonnes, `final_status`, `emargement_corrections`, contrainte de chevauchement).
- **Fixation de session** : s'appuyer sur `auth.use('web').login()`, qui régénère l'identifiant ; le test fonctionnel le garantit si une mise à jour change ce comportement.
- **Session encore ouverte après désactivation** : le contrôle se fait dans `auth_middleware`, donc toutes les routes protégées des deux zones en profitent, à condition d'utiliser `middleware.auth()` (rappelé en tête de chaque fichier de routes).
- **Énumération des comptes** : même message pour e-mail inconnu et mauvais mot de passe ; le message « compte désactivé » n'apparaît qu'avec le bon mot de passe ; `verifyCredentials` évite l'écart de temps de réponse.
- **Limiteur** : clé `e-mail + IP` ; derrière un proxy sans `X-Forwarded-For`, toutes les requêtes ont la même IP (point 5 de la coordination). Store mémoire : compteurs remis à zéro au redémarrage.
- **CSRF sur la connexion** : volontaire (empêche une connexion forcée sur le compte d'un attaquant) ; le front doit d'abord obtenir le cookie `XSRF-TOKEN`.
- **Données sensibles dans les réponses** : ne jamais renvoyer un modèle `User` brut ; toujours `toApiJson()`. `QrCode.secret` et `User.passwordHash` sont marqués non sérialisables.
- **Store de session `database`** : vérifier au scaffolding que la version installée de `@adonisjs/session` le propose ; sinon repli sur `file` (session toujours côté serveur), à noter dans le journal de Dev A.
- **Seed** : heures relatives à `now`, donc S1 et S2 ne sont plus « en cours » environ 2 h après le seed ; relancer `node ace migration:fresh --seed` avant la démo. Le seed ne tourne pas en production (mots de passe connus).
- **Fuseau horaire** : tout est stocké en `timestamptz` (UTC) ; l'affichage Europe/Paris est fait par le front. Les tests de `isCurrent` passent `now` explicitement pour être déterministes.
- **Contrainte d'exclusion** : nécessite l'extension `btree_gist` (droits de création d'extension : OK avec l'utilisateur propriétaire de la base dans l'image officielle).
- **Délai** : deadline demain ; si le temps manque, le repli du test fonctionnel du 403 vers ESIGN-12 est acceptable, à noter dans le journal de Dev A.
