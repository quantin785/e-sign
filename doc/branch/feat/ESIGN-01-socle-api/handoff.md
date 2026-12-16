# Handoff : `feat/ESIGN-01-socle-api`

| | |
|---|---|
| Ticket | ESIGN-01 : socle API |
| Zone | A (socle) |
| État | poussée (commit `4fd3de8`), PR vers `develop` à ouvrir ou en relecture |
| Workflow | 6 étapes passées : QA ✅, review ✅ (après 1 boucle de correction) |
| Comptes rendus | [`doc/tickets/ESIGN-01-socle-api/`](../../../tickets/ESIGN-01-socle-api/) (plan, énoncé des tests, QA, review) |

## Ce que la branche apporte

Le dossier `api/` : une API **AdonisJS v7** en JSON seul, sur **PostgreSQL**, en **Node 24**.

- **Authentification par session** dans un cookie `httpOnly`, `SameSite=Lax`, durée 1 jour, stockée **en base** (table `sessions`) pour pouvoir la détruire côté serveur. `Secure` suit la variable `SESSION_COOKIE_SECURE` (vrai par défaut en production).
- **CSRF** (Shield) sur toutes les écritures, connexion comprise. Le cookie `XSRF-TOKEN` suit la même règle `Secure` et dure 1 jour.
- **Routes du socle** : `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/me`, `GET /api/health`, au format exact du contrat (`plan.md` section 4).
- **Limiteur** : 5 échecs de connexion par minute pour un couple e-mail + IP, puis 429 avec `Retry-After` (blocage de 5 min).
- **Compte désactivé** : 401 « Ce compte est désactivé. Contactez l'administration. », à la connexion (seulement si le mot de passe est bon) et en pleine session.
- **Erreurs** : toujours `{ message }` en français, ou `{ errors: [{ field, message }] }` pour un 422. Une erreur 500 n'expose jamais de pile.
- **Droits** : abilities `isAdmin`, `isTrainer`, `isStudent` et `SeancePolicy` (`view`, `act`), communes aux deux zones.
- **Routes par zone** : `start/routes/{seance_live,scan,planning,admin,student}.ts`, vides et déjà importés par `start/routes.ts`. Chaque zone remplit les siens sans toucher au fichier commun.

## Schéma de la base (figé)

8 migrations, **plus aucune migration ensuite** (`plan.md` section 1) :

| Table | Points notables |
|---|---|
| `users` | e-mail unique, en minuscules et sans espaces (CHECK) ; `password_hash` nullable ; `is_active` |
| `sessions` | store de session `database` |
| `classrooms` | `is_archived` |
| `enrollments` | UNIQUE(user, classroom), statut `ACTIVE`/`LEFT`/`DONE`, index sur `classroom_id` |
| `seances` | `roll_call_validated_by` et `closed_by` (nul = clôture automatique) ; CHECK fin > début ; **exclusion de chevauchement** des séances d'un même formateur (`btree_gist`) |
| `qr_codes` | un seul par séance |
| `emargements` | `status` (appel) et `final_status` (calculé à la clôture) ; CHECK : présence MANUAL ⇒ motif et `entered_by` ; `method` et `signed_at` remplis ensemble ; index sur `user_id` |
| `emargement_corrections` | historique des corrections (décision D1) : qui, quand, champ, avant, après, motif non vide |

## Données de démo (seed)

`node ace migration:fresh --seed`, environnement `development` uniquement. Les comptes sont listés dans le [`README.md`](../../../../README.md) racine, mot de passe `password`.
Les séances sont calculées par rapport à l'heure du seed : S1 et S2 restent « en cours » environ 2 h, **relancer le seed avant chaque démo**. S3 (clôturée) couvre les 6 lignes du tableau du statut final, avec une présence manuelle et une correction tracée.

## Vérifications

- `node ace test` : **56 tests verts** (33 unitaires, 23 fonctionnels) ; `npm run lint` et `npm run typecheck` OK.
- La QA a branché le **vrai front d'ESIGN-02** sur cette API (navigateur sans fenêtre) : connexion des 3 rôles, « Accès refusé. », déconnexion puis reconnexion sans recharger, compte désactivé : 23/23 OK.

## Décisions et écarts à connaître

- **Déconnexion** : `logout()`, puis la session est vidée sauf le secret CSRF, puis son identifiant est régénéré. L'ancien cookie ne vaut plus rien, et on peut se reconnecter juste après sans erreur CSRF. Cela dépend de la clé interne `csrf-secret` de Shield : le test **F23** cassera si une mise à jour la renomme.
- **`.adonisjs/`** est généré et **jamais commité** ; `npm run typecheck` lance d'abord `node ace codegen`. Sur un clone neuf, il faut un `api/.env` (copié de `.env.example`, avec une `APP_KEY`).
- **`SeancePolicy.act`** couvre l'appel et le QR de la séance en cours, jusqu'à `ends_at`. ESIGN-09 (corrections) et ESIGN-10 (clôture) définiront leur propre fenêtre, jusqu'à la clôture automatique.
- **`Emargement.toApiJson()`** renvoie le format du contrat, sans signature, IP ni user agent. Il exige `preload('student')`.
- **Seed** limité à `development` (test U29).
- **`.env.test`** n'est pas versionné (convention 4.2) : à recréer depuis `.env.example`.

## Limites connues (à reprendre plus tard)

- `trustProxy` fait confiance à toute IP privée : un `X-Forwarded-For` forgé depuis le réseau local contourne le limiteur. À régler avec un reverse proxy de confiance (ESIGN-18). Documenté dans `api/README.md`.
- Les refus de scan ne sont pas historisés en base (ESIGN-07/08 : événement temps réel seulement).
- ESIGN-17 (lien magique) n'a pas de table pour ses jetons.
- Aucun test automatique ne couvre encore les corrections de la boucle 1 (contraintes CHECK, 400 en français, options du cookie, `toApiJson`) : vérifiées à la main, tests à ajouter dans ESIGN-04 ou ESIGN-05.
- Chaque requête anonyme crée une ligne de session.

## Pour reprendre

1. Faire relire et fusionner la PR (aucun fichier en commun avec ESIGN-02).
2. Tests en local : PostgreSQL sur le port 5433 (ex. `docker run -d --name esign-pg -e POSTGRES_USER=emargement -e POSTGRES_PASSWORD=dev_password -e POSTGRES_DB=emargement_test -p 5433:5432 postgres:16-alpine`), `api/.env.test` créé depuis `.env.example`, puis `node ace test`.
3. Après fusion : supprimer le dossier orphelin `../e-sign-ESIGN-01` puis `git worktree prune`.
4. Tickets suivants de la zone A : ESIGN-05 (appel), puis 06, 07, 08, 09, 10 (`plan.md` section 6).
