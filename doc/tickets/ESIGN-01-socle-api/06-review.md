```text
Ticket : ESIGN-01
Zone : A
Agent : code-reviewer
Outil : Claude Code
Date : 2026-12-16
Verdict : 🔁
```

# Review — ESIGN-01-socle-api

## Verdict : 🔁 Changements demandés

Aucun point bloquant. **3 points importants** : l'un crée des conflits entre les zones, un autre est un manque dans le schéma, qu'on ne pourra plus compléter sans migration une fois ce ticket fusionné. Le code est propre, lisible, bien testé et conforme au contrat. Les corrections demandées sont courtes (quelques lignes chacune).

Périmètre relu : worktree `e-sign-ESIGN-01`, branche `feat/ESIGN-01-socle-api`, rien de commité. Diff relu : `git diff` (`README.md` racine) et tous les fichiers non suivis de `api/` (hors `node_modules`) et de `doc/tickets/ESIGN-01-socle-api/`. Grilles appliquées : skill `code-simple-documente`, convention `doc/convention/convention-ia-1.md` (nommage 3.3, glossaire 3.4, format 5), `AGENTS.md`, `plan.md` (1, 3.1, 3.2, 4, 5, 6), règles métier des trois rôles.

## Commandes lancées

Dans `api/`, Node v24.24.0 (`nvm use 24`), conteneur `esign-pg` (port 5433) déjà démarré :

| Commande | Résultat |
|---|---|
| `node ace test` | `Tests 55 passed (55)`, 510 ms ; « Reverted 8 migrations » en fin de run ; `database/schema.ts` intact (191 lignes) |
| `npm run lint` | code de sortie 0, aucune erreur |
| `npm run typecheck` | code de sortie 0, aucune erreur |
| `node ace codegen` (pour vérifier la correction n° 1) | régénère `.adonisjs/` à l'identique (empreintes `shasum` inchangées) |

Contrôles complémentaires : les 55 identifiants de `02-tests.md` (U1 à U33, F1 à F22) ont chacun leur test ; aucun `test.skip`, `fixme`, `eslint-disable`, `@ts-ignore` ni `console.log` ; deux `any` seulement, dans des aides de test (`tests/unit/socle/schema_helpers.ts:29`, `tests/functional/socle/test_browser.ts:19`).

## Points bloquants

Aucun.

## Corrections attendues (liste numérotée)

### Importants

1. `api/README.md:29` et `api/.gitignore` (dossier `api/.adonisjs/`, 11 fichiers) · **important** · Le dossier `.adonisjs/` est **généré** puis versionné : `server/controllers.ts`, `server/policies.ts`, `server/routes.json`, `server/routes.d.ts` et `client/registry/*` listent **tous** les contrôleurs, toutes les policies et toutes les routes des deux zones. Le README demande de « committer `.adonisjs/` avec le code » : chaque PR de A et de B qui ajoute une route ou un contrôleur réécrira donc les mêmes fichiers, d'où des conflits de fusion systématiques. C'est contraire à `plan.md` 1.4 (« chaque fichier a un seul propriétaire », la fusion « ne doit rien donner à résoudre »). La raison avancée (le typecheck en a besoin) a une solution prévue par le framework : l'aide de `node ace codegen` recommande elle-même `node ace codegen && npm run typecheck` en CI, « without committing them to git ». · **Correction** : ajouter `.adonisjs` à `api/.gitignore`, passer le script à `"typecheck": "node ace codegen && tsc --noEmit"` (`api/package.json:18`), et mettre à jour `api/README.md:29`. Vérifié : `node ace codegen` fonctionne sans base et régénère des fichiers identiques. `database/schema.ts`, lui, peut rester versionné : le schéma est figé.

2. `api/database/migrations/1781600000005_create_seances_table.ts:35-36` · **important** (schéma figé) · On ne peut pas savoir **qui** a validé l'appel ni **qui** a clôturé la séance. Or R1 admin dit que « toute action de l'admin est enregistrée à son nom (`auth.user`) », R4 admin demande de consulter les « actions des formateurs (appels, corrections, présences manuelles) », et le parcours 7a exige de « tracer l'auteur de la clôture ». Comme l'admin peut faire l'appel et clôturer à la place du formateur (R1 admin), on ne peut pas déduire l'auteur de `trainer_id`, et la clôture automatique (D4) ne se distingue pas d'une clôture manuelle. `qr_codes.created_by` et `emargements.entered_by` montrent que le besoin est déjà reconnu ailleurs. Après la fusion, il faudrait une migration pour l'ajouter. · **Correction** : ajouter deux colonnes nullables à `seances`, `roll_call_validated_by` et `closed_by` (`integer` → `users.id`, `ON DELETE RESTRICT`), `closed_by` nul = clôture automatique, avec les relations `rollCallValidatedByUser` et `closedByUser` dans `Seance`, et les renseigner pour S3 dans le seed (F1). Coût : 2 lignes de migration, 2 relations, 2 champs de seed.

3. `api/app/policies/seance_policy.ts:18-27` · **important** · `act` est documentée comme couvrant « appel, QR, corrections, clôture », mais elle refuse le formateur dès `ends_at + 1 s` (`isCurrent`). Or la clôture automatique n'a lieu qu'à `ends_at + 30 min` (R10 formateur, ESIGN-10) et les corrections sont permises « avant la clôture » (R9). Telle quelle, la policy partagée empêche le formateur de clôturer sa séance à la fin du cours (cas normal de la démo J2) et de corriger un statut entre `ends_at` et la clôture automatique, alors que les apprenants peuvent encore signer (la séance est toujours `OPEN`). · **Correction** (au choix, à écrire dans le plan) : (a) ajouter à `Seance` une constante `AUTO_CLOSE_DELAY_MINUTES = 30` et une méthode `isClosable(now)` (de `starts_at - 15 min` à `ends_at + 30 min`), puis une méthode `SeancePolicy.close` (et `correct`) qui l'utilise, `act` restant réservée à l'appel et au QR ; ou (b) retirer « corrections, clôture » du JSDoc de `act` et noter dans `plan.md` (journal de Dev A) qu'ESIGN-09 et ESIGN-10 définiront leur propre fenêtre. L'option (a) est recommandée : la règle reste au même endroit pour les deux zones (`plan.md` 3.1).

### Mineurs à corriger maintenant (schéma figé ou une ligne de config)

4. `api/database/migrations/1781600000001_create_users_table.ts:20` · **mineur** (QA n° 3, confirmé) · L'unicité de l'e-mail dépend de la casse ; seul le hook `beforeSave` met l'e-mail en minuscules. Une écriture qui contourne le hook (`User.query().update`, import SQL) crée un compte qui ne peut jamais se connecter (`verifyCredentials` cherche l'e-mail exact). · **Correction** : `table.check("email = lower(btrim(email))", [], 'users_email_normalized_check')`. Avec l'`UNIQUE` existant, cela garantit aussi l'unicité sans tenir compte de la casse.

5. `api/database/migrations/1781600000007_create_emargements_table.ts:27-32` et `1781600000008_create_emargement_corrections_table.ts:31` · **mineur** (schéma figé) · La base ne protège pas la règle du « motif obligatoire » : une présence `MANUAL` sans `manual_reason` ni `entered_by`, ou une correction avec un motif vide (`''`), sont acceptées. Le validateur suffira si tout le monde passe par lui, mais le socle a choisi la base comme « filet de sécurité » (chevauchement) : il faut rester cohérent. · **Correction** : `CHECK (method <> 'MANUAL' OR (manual_reason IS NOT NULL AND btrim(manual_reason) <> '' AND entered_by IS NOT NULL))`, `CHECK ((method IS NULL) = (signed_at IS NULL))` sur `emargements`, et `CHECK (btrim(reason) <> '')` sur `emargement_corrections`. Le seed les respecte déjà.

6. `api/config/shield.ts:45` (et `api/config/app.ts:100,110`) · **mineur** (QA n° 2 et n° 5, confirmés) · Le cookie `XSRF-TOKEN` prend ses options dans `http.cookie` : `Secure` selon `inProduction` et non selon `SESSION_COOKIE_SECURE`, et `Max-Age` de 2 h au lieu d'1 jour. Une démo en `NODE_ENV=production` sur HTTP (téléphone sur l'IP du réseau local, point 4 de la coordination) renverrait 403 sur toutes les écritures, connexion comprise. J'ai vérifié dans `node_modules/@adonisjs/shield` (v9.0.1) : le CSRF fusionne `csrf.cookieOptions`. · **Correction** : dans `config/shield.ts`, `csrf.cookieOptions: { secure: env.get('SESSION_COOKIE_SECURE', app.inProduction), maxAge: '1d' }`. Les deux cookies suivent alors le même réglage.

7. `api/app/exceptions/handler.ts:43` · **mineur** (QA n° 1, confirmé) · Toute erreur du framework < 500 qui n'est pas traduite renvoie son message d'origine, en anglais (ex. `400 "Unexpected end of JSON input"`, et demain 413 ou 405). La règle « messages en français » n'est pas respectée et un détail technique peut sortir. · **Correction** : ne renvoyer `error.message` que pour les exceptions de l'application (`error instanceof Exception` déclarée dans `app/exceptions`, ou une liste de codes connus), sinon un message français générique par statut, par exemple `400 « Requête invalide. »`.

8. `api/app/controllers/auth_controller.ts:29-31` · **mineur** · `session.regenerate()` change l'identifiant, mais **recopie toutes les données** de la session dans la nouvelle. Pour l'instant, seul le secret CSRF y reste. Mais le ticket de signature d'ESIGN-07 (D3) survivra à la déconnexion sur un téléphone partagé. Le plan en attente le reporte sur ESIGN-07 (lier le `signTicket` à l'utilisateur) : la parade est valable, mais c'est au socle de faire respecter « session détruite à la déconnexion » (AGENTS.md). · **Correction** (3 lignes) : garder seulement le secret CSRF : `const csrfSecret = session.get('csrf-secret'); session.clear(); session.put('csrf-secret', csrfSecret); session.regenerate()`. Ajouter à F15 un test « une donnée de session posée avant la déconnexion n'existe plus après ».

9. `api/config/app.ts:16-22,62` · **mineur** (QA n° 4, confirmé) · `trustProxy` fait confiance à tout `10/8`, `172.16/12` et `192.168/16`. Un client du Wi-Fi du centre qui atteint l'API sans passer par le proxy (port 3333 publié en dev) peut choisir son `X-Forwarded-For` : il contourne le limiteur de connexion (et demain celui du scan, R9 apprenant), et fausse l'`ip_address` des signatures. En production, derrière le reverse proxy et sans port publié, le risque est nul. · **Correction** : limiter à la boucle locale et au sous-réseau du compose (variable `TRUSTED_PROXIES` lue dans `start/env.ts`, défaut `127.0.0.1/8,::1`), ou au minimum documenter la limite dans `api/README.md` et dans le plan d'ESIGN-18 (« ne jamais publier le port de l'API »).

### Mineurs (améliorations conseillées, non exigées)

10. `README.md` racine (modifié) · **mineur** (zone) · Ce fichier n'est attribué à personne dans `plan.md` 3.1, et le plan du ticket annonce « rien […] à la racine du dépôt ». Pas de conflit aujourd'hui (ESIGN-02 n'y touche pas). · **Correction** : soit mettre les comptes de démo dans `api/README.md` (déjà lié), soit le signaler dans le journal de Dev A pour que B ne le modifie pas en parallèle.

11. `api/app/validators/auth.ts` · **mineur** (convention 3.3) · Les fichiers de validateurs doivent s'appeler `xxx_validator.ts`. · **Correction** : renommer en `auth_validator.ts` (import dans `auth_controller.ts` et `tests/unit/socle/auth_validator.spec.ts`). Ce fichier sert de modèle aux deux zones : autant qu'il soit conforme.

12. `api/providers/api_provider.ts` et `api/adonisrc.ts:57` · **mineur** (code mort du starter kit) · `ctx.serialize` enveloppe les réponses dans `{ data }`, ce qui contredit le format du contrat (`{ user }`, `{ message }`). C'est un piège pour les tickets suivants, et l'étape 1 du plan demandait de supprimer le code d'exemple. · **Correction** : supprimer le provider et sa ligne dans `adonisrc.ts`.

13. `api/config/bodyparser.ts:54,69` · **mineur** (sécurité) · `multipart.autoProcess: true` avec une limite de 20 Mo : le corps est lu **avant** Shield (`start/kernel.ts:33-35`), donc un client anonyme peut faire écrire 20 Mo de fichiers temporaires par requête, alors que l'API ne reçoit aucun fichier (la signature est une data URL en JSON, D5). · **Correction** : `autoProcess: false` et `limit: '1mb'` (ou retirer `multipart/form-data` des types).

14. `api/config/logger.ts:21` · **mineur** · `env.get('APP_NAME')` lit une variable qui n'est ni validée dans `start/env.ts` ni listée dans `.env.example` (valeur `undefined`). · **Correction** : `name: 'e-sign-api'`, ou déclarer `APP_NAME` (optionnelle) dans `start/env.ts`.

15. `api/app/exceptions/handler.ts:65-70` · **mineur** (simplicité) · `report` ne fait qu'appeler `super.report` : c'est du code mort. · **Correction** : la supprimer.

16. `api/database/seeders/main_seeder.ts:93-94` · **mineur** (lisibilité, suggestion de la QA confirmée) · Le double `reverse()` est difficile à suivre pour un débutant. · **Correction** : `const activeStudents = users.students.slice(0, 6)` et `const leftStudent = users.students[6]`, avec un commentaire d'une ligne.

17. `api/database/migrations/1781600000004_create_enrollments_table.ts:28` et `1781600000007_create_emargements_table.ts:39` · **mineur** (croissance, schéma figé) · PostgreSQL n'indexe pas automatiquement les clés étrangères. `enrollments(classroom_id)` (liste des inscrits, appel) et `emargements(user_id)` (historique de l'apprenant ESIGN-14, fiche admin) ne sont couverts par aucun index : l'`UNIQUE` commence par l'autre colonne. · **Correction** : `table.index(['classroom_id'])` et `table.index(['user_id'])`.

18. `api/app/models/emargement.ts` · **mineur** (fuite de données, suggestion de la QA confirmée) · `serialize()` renvoie `signature`, `ipAddress` et `userAgent`. Rien n'est exposé aujourd'hui, mais un `return emargement` dans un contrôleur des zones A ou B les ferait sortir (RGPD, R11 formateur). · **Correction** : écrire un `Emargement.toApiJson()` au format du contrat `Emargement` (`plan.md` 4), comme `User.toApiJson()`, et le citer dans les commentaires de `start/routes/*.ts`.

19. Schéma, décisions à écrire (pas de code) · **mineur** · (a) ESIGN-07 demande que chaque refus de scan soit « enregistré pour être signalé au formateur », et ESIGN-08 recharge l'état complet à la reconnexion : sans table, les refus ne sont que des événements Transmit et se perdent au rechargement de la page de suivi. (b) ESIGN-17 (bonus) a besoin de jetons à usage unique, sans table pour les stocker. · **Correction** : noter dans le journal de Dev A que les refus sont seulement envoyés en direct et écrits dans les logs (pas d'historique), et que le lien magique demandera, s'il est fait, une migration par A (exception prévue par `plan.md` 1.2).

Points examinés et **non retenus** :
- QA n° 6 (« décision D9 » citée dans `start/env.ts:55` et `.env.example:30`) : D9 existe dans la mise à jour de `plan.md` en attente de PR docs. Pas une anomalie.
- Une ligne `sessions` est créée par chaque requête anonyme (le secret CSRF est en session). C'est un coût connu du choix « CSRF + store database ». À surveiller : healthcheck Docker espacé (B), ou nettoyage périodique des sessions expirées dans la commande `seances:auto-close` (A, ESIGN-10).
- Limiteur par e-mail + IP seulement (password spraying) : un second limiteur par IP seule serait un plus, mais le plan a fait ce choix explicitement. À reconsidérer avec le n° 9.
- Écarts annoncés par le développeur et acceptés : énumérations écrites en clair dans les migrations (justifié en tête de `create_users_table.ts`, et les tests de contraintes vérifient que les valeurs correspondent aux modèles) ; pas de `app/policies/main.ts` (index généré par v7 : `#generated/policies`) ; message 429 générique ; `RoutesRegistry` retiré de `tests/bootstrap.ts`. Seed limité à `development` : la convention 4.4 prévoit aussi le seed en `test`, mais les tests utilisent les factories et `main_seeder.spec.ts` appelle `run()` directement. Acceptable, à noter dans le journal.

## Zone (contrôle zone-guard intégré)

`git status` : ` M README.md`, `?? api/`, `?? doc/tickets/`.

| Fichiers | Propriétaire (`plan.md` 3.1) | Verdict |
|---|---|---|
| `api/database/migrations/*`, `api/app/models/*`, `api/database/seeders/*`, `api/database/factories/*`, `api/database/schema*.ts` | A (socle) | ✅ |
| `api/start/routes.ts`, `api/start/kernel.ts`, `api/start/*.ts`, `api/config/*` | A (socle) | ✅ |
| `api/app/policies/seance_policy.ts`, `api/app/abilities/main.ts`, `api/app/controllers/auth_controller.ts`, `health_controller.ts`, `api/app/services/auth_service.ts`, `api/app/validators/auth.ts`, `api/app/exceptions/*`, `api/app/middleware/*` | A (socle) | ✅ |
| `api/start/routes/{seance_live,scan,planning,admin,student}.ts` | créés vides par le socle (prévu en 3.1) | ✅ (aucune route, `export {}` + commentaire) |
| `api/tests/{unit,functional}/socle/*`, `api/tests/bootstrap.ts` | A (socle) ; dossier `socle/` distinct des zones | ✅ |
| reste du squelette `api/` (`package.json`, `adonisrc.ts`, `bin/`, `.nvmrc`, `.gitignore`, `.env.example`, `README.md`, `tsconfig.json`…) | A (socle) | ✅ |
| `api/.adonisjs/*` | généré, commun aux deux zones | ❌ voir n° 1 |
| `api/.dockerignore` | B (ESIGN-02, D7) | ✅ absent du diff |
| `docker/`, `front/`, `.gitignore` racine | B | ✅ non touchés |
| `README.md` racine | non attribué | ⚠️ voir n° 10 |
| `doc/tickets/ESIGN-01-socle-api/*` | propriétaire du ticket | ✅ |
| `AGENTS.md`, `plan.md`, `doc/` (hors tickets) | les deux, PR dédiée | ✅ non touchés dans ce worktree |

Aucune migration hors `api/database/migrations/`, aucune dépendance non annoncée (Bouncer, Limiter et Transmit sont annoncés dans le plan, point 12 de la coordination).

## Sécurité (contrôle security-reviewer intégré)

| Sujet | Constat |
|---|---|
| Session | ✅ cookie `httpOnly`, `SameSite=Lax`, `Secure` selon `SESSION_COOKIE_SECURE` (`config/session.ts:30-40`), 1 jour glissant, store `database` (ligne supprimée à la déconnexion, vérifié par la QA). Identifiant régénéré à la connexion (`auth.login`) et testé (F10, attributs du cookie : F11). ⚠️ Les données de session survivent à la déconnexion (n° 8). |
| Compte désactivé | ✅ refusé à la connexion (après le mot de passe) et à chaque requête protégée (`auth_middleware.ts:21-24`, R13 formateur, R7 apprenant). Les fichiers de routes de zone rappellent que `middleware.auth()` est obligatoire. |
| CSRF | ✅ Shield sur `POST/PUT/PATCH/DELETE`, connexion comprise, aucune exception, `allowMethodSpoofing: false`, aucune écriture en GET (F16 : `GET /api/auth/logout` → 404). ⚠️ Options du cookie `XSRF-TOKEN` (n° 6). |
| Limiteur | ✅ `penalize` (seuls les échecs comptent), 5 / 1 min, blocage 5 min, `Retry-After`. ⚠️ Clé IP falsifiable depuis un réseau privé (n° 9) ; store mémoire assumé. |
| `trustProxy` | ⚠️ n° 9. |
| Énumération de comptes | ✅ même message et même chemin pour un e-mail inconnu, un mauvais mot de passe ou un compte sans mot de passe (`User.verifyPassword` hache quand même) ; « compte désactivé » seulement avec le bon mot de passe ; le 429 ne dépend pas de l'existence du compte. |
| Fuites de données | ✅ `User.toApiJson()` (champs exacts, testé) ; `password_hash` et `qr_codes.secret` en `serializeAs: null` (`schema_rules.ts:29-33`) ; 500 sans pile ni message interne (F21). ⚠️ Messages anglais < 500 (n° 7), sérialisation d'`Emargement` (n° 18). |
| Secrets | ✅ `api/.env` et `api/.env.test` existent et sont ignorés (`git check-ignore`) ; `api/.env.dev` et `api/.env.prod` seraient ignorés aussi ; `api/.env.example` ne contient aucune valeur secrète (`APP_KEY=` et `DB_PASSWORD=` vides) ; `APP_KEY` est validée (≥ 32 caractères, masquée dans les logs). Seul `.env.example` a été lu. Hors ticket : `docker/2img/.env.dev` et `docker/2img/.env.prod` sont **déjà versionnés sur `develop`** et aucun `.gitignore` racine n'ignore `.env.*` à la racine. Les fichiers n'ont pas été lus. C'est à B de le traiter dans ESIGN-02 (D7, point 11 de la coordination), et c'est à vérifier avant la fusion d'ESIGN-02. |
| SQL | ✅ aucune requête construite avec des entrées ; les seuls `schema.raw` sont des constantes (extension, contrainte d'exclusion). |
| Divers | ✅ CORS désactivé (même origine), `X-Frame-Options: DENY`, `nosniff`, HSTS. ⚠️ multipart 20 Mo traité avant le CSRF (n° 13). |

## Schéma : couvre-t-il les tickets suivants ?

| Ticket | Besoin | Schéma |
|---|---|---|
| ESIGN-05 appel | lignes `emargements.status`, `roll_call_validated_at`, `OPEN` (D2) | ✅ ; ⚠️ auteur de la validation (n° 2) |
| ESIGN-06 QR | `qr_codes` unique par séance, `secret`, `expires_at`, `created_by` | ✅ |
| ESIGN-07 scan et signature | `signed_at`, `signature` (text, D5), `method`, `ip_address`, `user_agent`, `UNIQUE(seance_id, user_id)`, ticket en session (store `database`) | ✅ ; refus non historisés (n° 19a) |
| ESIGN-08 suivi | Transmit installé, aucune table nécessaire | ✅ |
| ESIGN-09 corrections, présence manuelle | `emargement_corrections` (`field = status`), `method = MANUAL`, `manual_reason`, `entered_by` | ✅ ; motif non garanti en base (n° 5) ; fenêtre de la policy (n° 3) |
| ESIGN-10 clôture | `status CLOSED`, `closed_at`, `final_status` | ✅ ; ⚠️ auteur de la clôture / clôture automatique (n° 2) ; policy (n° 3) |
| ESIGN-11 séances admin | contrainte d'exclusion `seances_trainer_no_overlap` (intervalle `[)`), `CHECK ends_at > starts_at`, `RESTRICT` (suppression impossible dès qu'il y a des émargements) | ✅ |
| ESIGN-12 comptes, classes | `is_active`, `is_archived`, `UNIQUE(user_id, classroom_id)`, `left_at` | ✅ ; e-mail (n° 4) |
| ESIGN-13 consultation, correction après clôture | `final_status`, `emargement_corrections` (`field = final_status`, `old_value` nullable) | ✅ |
| ESIGN-14 historique | `emargements.user_id`, `final_status`, `signed_at` | ✅ ; index (n° 17) |
| ESIGN-15/16/18 | aucun besoin de schéma | ✅ |
| ESIGN-17 lien magique | `password_hash` nullable ✅ ; jetons à usage unique ❌ | n° 19b |

## Lisibilité, structure, documentation, tests

- Contrôleurs courts (3 lignes utiles par action), logique dans `AuthService`, validation VineJS, droits par abilities et policy : la répartition de la skill est respectée.
- JSDoc court partout, commentaires qui expliquent le pourquoi (vérification du mot de passe avant `is_active`, intervalle `[)`, `RESTRICT`, énumérations en clair). Pas de code commenté ni de `console.log`. Seule exception : les commentaires en anglais du starter kit (`container_bindings_middleware.ts`, `initialize_bouncer_middleware.ts`, `config/*`), acceptables.
- Pas de valeur magique : `LOGIN_MAX_FAILURES`, `CURRENT_SEANCE_MARGIN_MINUTES`, `APP_KEY_MIN_LENGTH`, constantes du seed et des tests.
- Nommage conforme à 3.3 et 3.4 (`Seance`, `Emargement`, `student`, `trainer`, `trainedSeances`, `classroom`, `enrollment`, `finalStatus`, `EmargementCorrection`, `SeancePolicy.view/act`, `AuthService.attemptLogin`), sauf le nom de fichier du validateur (n° 11). `AuthController.me` n'est ni une méthode REST ni un verbe (3.3), mais c'est le nom de la route du contrat : toléré.
- Tests lisibles (titres en français qui citent la règle ou l'identifiant, structure Préparer / Agir / Vérifier). Ils testent le comportement : vrai cookie, vraie session, contraintes réelles de la base. Aucun test affaibli. `TestBrowser` (132 lignes) est justifié par son commentaire : le client Japa ne garde pas une vraie session d'une requête à l'autre.

## Points positifs

- Contrainte d'exclusion `btree_gist` pour les chevauchements, avec intervalle semi-ouvert et tests des cas limites (séances contiguës, autre formateur) : un vrai filet contre les requêtes simultanées.
- Protection contre l'énumération des comptes particulièrement soignée (même message, même temps de réponse, y compris pour un compte sans mot de passe).
- Compte désactivé refusé dans `auth_middleware`, donc pour toutes les routes des deux zones sans effort de leur part.
- `schema_rules.ts` : types d'énumération et colonnes secrètes déclarés une fois pour toutes, `serializeAs: null` sur le hash et le secret du QR.
- Fichiers de routes de zone vides mais documentés (zone, préfixe, middleware, policy, `auth.user`) : ils guident les tickets suivants.
- Seed complet et commenté : S3 couvre exactement les 6 lignes du tableau du statut final, avec présence manuelle, correction tracée et IP réservée à la documentation (RFC 5737).
- Gestionnaire d'erreurs unique : `{ message }` / `{ errors }` en français, 500 sans détail.
- README de l'API honnête sur les pièges (`migration:rollback` qui vide `schema.ts`, base de test séparée).

## Verdict : 🔁 Changements demandés

À corriger avant la fusion : **n° 1, 2, 3** (importants). Fortement conseillé dans la même boucle, parce que le schéma se fige ou que la correction tient en une ligne : **n° 4, 5, 6, 7, 8, 9, 17**. Les autres (n° 10 à 16, 18, 19) sont des améliorations à faire maintenant ou à noter dans le journal de Dev A.

---

## Boucle 1

```text
Ticket : ESIGN-01
Zone : A
Agent : code-reviewer
Outil : Claude Code
Date : 2026-12-16
Verdict : ✅
```

### Verdict boucle 1 : ✅ Approuvé

Les 3 points importants sont réglés : n° 1 et 2 corrigés, n° 3 requalifié en mineur par le coordinateur et traité par le JSDoc. Les mineurs annoncés comme traités le sont, et je les ai vérifiés en vrai, pas seulement en relisant le code. Il reste 3 mineurs nouveaux, non bloquants (liste plus bas).

### Commandes relancées

Dans `api/`, Node v24.24.0, conteneur `esign-pg` :

| Commande | Résultat |
|---|---|
| `node ace test` | `Tests 55 passed (55)`, « Reverted 8 migrations », `database/schema.ts` = 195 lignes (191 + les 2 colonnes et leurs décorateurs) |
| `npm run lint` | code de sortie 0 |
| `npm run typecheck` (= `node ace codegen && tsc --noEmit`) | « Codegen files generated », code de sortie 0 |
| `git check-ignore -v api/.adonisjs/server/routes.json` | `api/.gitignore:6:.adonisjs` ; `.adonisjs` n'apparaît plus dans `git status -uall` |

Vérifications complémentaires (sans modifier le worktree) :
- **Contraintes** : `NODE_ENV=test node ace migration:run` sur `emargement_test`, puis un script SQL dans une transaction annulée (`docker exec esign-pg psql`), qui vérifie à la fois `pg_constraint` et le comportement réel.
- **HTTP** : API temporaire (`NODE_ENV=test`, port 3399, store `memory`) et `curl`, avec un utilisateur de test inséré puis supprimé. Le serveur a été arrêté par son PID (port libre).
- **Clone neuf** : copie de `api/` sans `.adonisjs` ni aucun `.env*` sauf `.env.example`, dans le scratchpad, supprimée ensuite.

### Vérification point par point

| N° | Correction | Vérification | Statut |
|---|---|---|---|
| 1 | `.adonisjs` ignoré (`api/.gitignore:4-6`, avec le pourquoi en commentaire), `"typecheck": "node ace codegen && tsc --noEmit"` (`package.json:18`), `api/README.md:29` mis à jour | ignoré par git ; le typecheck régénère puis passe ; `node ace build` dans un clone neuf sans `.env` : `build completed` (l'image Docker n'est pas touchée) | ✅ (voir nouveau mineur B1) |
| 2 | `seances.roll_call_validated_by` et `closed_by` (`create_seances_table.ts:36-45`), relations `rollCallValidatedByUser` / `closedByUser` (`seance.ts:31-41`), seed S3 (`main_seeder.ts:148,151`) | `pg_constraint` : `seances_roll_call_validated_by_foreign` et `seances_closed_by_foreign`, `FOREIGN KEY … REFERENCES users(id) ON DELETE RESTRICT` ; `closed_by = 999999` refusé (clé étrangère) ; insertion nominale avec `roll_call_validated_by` acceptée ; `main_seeder.spec` passe avec les nouveaux champs | ✅ |
| 3 | JSDoc de `SeancePolicy.act` (`seance_policy.ts:18-24`) : appel et QR seulement ; corrections et clôture définiront leur fenêtre, jusqu'à la clôture automatique | conforme à la décision du coordinateur. À noter dans le journal de Dev A, avec le n° 19, pour que les plans d'ESIGN-09 et ESIGN-10 le reprennent | ✅ (requalifié mineur) |
| 4 | `users_email_normalized_check` (`create_users_table.ts:30-32`) | `'T@x.test'` et `' z@x.test'` refusés (`violates check constraint "users_email_normalized_check"`) | ✅ |
| 5 | `emargements_manual_presence_check`, `emargements_signature_check` (`create_emargements_table.ts:43-50`), `emargement_corrections_reason_check` (`create_emargement_corrections_table.ts:40-41`) | `MANUAL` sans motif ni auteur, avec un motif `'   '`, ou avec un motif mais sans `entered_by` : refusé ; `QR` sans `signed_at` et `signed_at` sans `method` : refusé ; correction avec motif `'  '` : refusée ; présence manuelle complète et correction avec motif : acceptées ; le seed respecte ces contraintes (`main_seeder.spec` vert) | ✅ |
| 6 | `csrf.cookieOptions` (`config/shield.ts`, `secure: env.get('SESSION_COOKIE_SECURE', app.inProduction)`, `maxAge: '1d'`) | par défaut : `XSRF-TOKEN=…; Max-Age=86400; Path=/; SameSite=Lax` ; avec `SESSION_COOKIE_SECURE=true` : `XSRF-TOKEN=…; Max-Age=86400; Path=/; Secure; SameSite=Lax`, comme `adonis-session` | ✅ |
| 7 | `AppException` (`app/exceptions/app_exception.ts`), dont héritent les deux exceptions ; `handler.ts:49-54` : message propre seulement pour `AppException`, sinon `MESSAGES_BY_STATUS`, cas CSRF à part | JSON mal formé : `400 {"message":"Requête invalide."}` ; 404, 401, 403 CSRF, 422 et route `GET /api/auth/logout` : messages français attendus ; 500 générique (F21 vert). Comme `AppException` hérite d'`Exception` (statut par défaut 500), une exception métier oubliée sans `static status` donne le message générique : c'est sans danger | ✅ |
| 8 | Logout (`auth_controller.ts:35-40`) : `logout()`, lecture de `csrf-secret`, `clear()`, `put`, `regenerate()` | la clé `"csrf-secret"` est bien celle de Shield 9.0.1 (`#secretSessionKey`, `node_modules/@adonisjs/shield/build/frame_guard-yu-WWHZp.js:27`) ; scénario réel : login 200 → logout 204 → ancien cookie `/api/me` 401 → nouveau login avec le **même** `X-XSRF-TOKEN` qu'avant la déconnexion et le nouveau cookie de session → 200, puis `/api/me` 200. `clear()` avant `put()` garantit qu'aucune autre donnée ne survit (lecture du code) | ✅ (voir nouveau mineur B2) |
| 9 | Limite documentée (`config/app.ts`, commentaire de `trustProxy` ; `api/README.md` « Limite connue : IP du client derrière le proxy ») | c'est l'option « documenter » proposée. À reprendre dans le plan d'ESIGN-18 : l'API n'est joignable que par le reverse proxy, sans port publié | ✅ |
| 11 | `app/validators/auth_validator.ts`, imports à jour | plus aucune référence à `#validators/auth'` | ✅ |
| 12 | `providers/api_provider.ts` supprimé, retiré d'`adonisrc.ts` | dossier absent, l'app démarre | ✅ |
| 14 | `config/logger.ts:21` : `name: 'e-sign-api'` | visible dans les logs (`"name":"e-sign-api"`) | ✅ |
| 15 | `report` supprimé, commentaire « hérité » (`handler.ts:60`) | — | ✅ |
| 17 | `enrollments_classroom_id_index`, `emargements_user_id_index` | présents dans `pg_indexes` | ✅ |
| 18 | `Emargement.toApiJson()` et type `ApiEmargement` (`emargement.ts:20-71`) : champs du contrat, sans tracé, IP ni user agent, `signedAt` en ISO | conforme au type `Emargement` de `plan.md` 4 ; la précondition `preload('student')` est écrite dans le JSDoc (voir nouveau mineur B3) | ✅ |

Points écartés volontairement : n° 10, 13, 16, 19. J'en prends acte. Pour le n° 13 (multipart de 20 Mo traité avant le CSRF), le risque reste faible et à revoir dans ESIGN-18 (limite de taille au reverse proxy). Le n° 19 sera écrit dans le journal de Dev A par le coordinateur.

### Nouveaux points (tous mineurs, non bloquants)

1. **B1** · `api/package.json:18` · **mineur** · `node ace codegen` démarre l'application pour générer le registre des routes (tuyau), et exige donc un environnement valide. Sur un clone neuf sans `.env`, `npm run typecheck` échoue (`EnvValidationException: Missing environment variable "NODE_ENV"`, code de sortie 1). Avec des variables factices, il passe. Impact faible : tout développeur a un `.env`, il n'y a pas de CI, et `node ace build` (Dockerfile) fonctionne sans `.env`. · **Correction** : une phrase dans `api/README.md:29` (« `npm run typecheck` nécessite un `.env` rempli à partir de `.env.example` »). Si une CI est ajoutée, lui fournir des variables factices.

2. **B2** · `api/app/controllers/auth_controller.ts:8,37-39` et `api/tests/functional/socle/auth_logout.spec.ts` · **mineur** · La déconnexion dépend de `'csrf-secret'`, une clé **privée** de Shield. Si une mise à jour la renomme, la déconnexion videra le secret CSRF sans erreur, et le login suivant renverra 403 tant que la page n'est pas rechargée. Aucun test ne le détecterait : F15 et F16 ne refont pas de connexion après la déconnexion. · **Correction** : ajouter à `auth_logout.spec.ts` un test avec `TestBrowser` : login → logout → login avec le même `X-XSRF-TOKEN` → 200, et rappeler la dépendance dans le commentaire de `CSRF_SECRET_SESSION_KEY`.

3. **B3** · tests des corrections de la boucle · **mineur** · Seul l'import de `auth_validator.spec.ts` a changé : les nouvelles contraintes (n° 4, 5), les colonnes d'auteur (n° 2), le 400 français (n° 7), les options du cookie `XSRF-TOKEN` (n° 6) et `Emargement.toApiJson()` (n° 18) ne sont couverts par aucun test automatique. Je les ai vérifiés à la main (tableau ci-dessus), et le schéma ne bougera plus. Mais `Emargement.toApiJson()` sera utilisé par les deux zones, et sans `preload('student')` il plante (`TypeError` → 500 générique). · **Correction** (peut aller dans ESIGN-05 ou ESIGN-04, premiers à l'utiliser) : un test unitaire de `Emargement.toApiJson()` (clés exactes, pas de `signature`/`ipAddress`/`userAgent`), sur le modèle de U3 ; des cas dans `schema_constraints.spec.ts` pour les quatre nouveaux `CHECK`, avec les aides existantes (`databaseErrorCode`, `PG_ERRORS.checkViolation`) ; un cas F « JSON mal formé → 400 Requête invalide. » dans `errors.spec.ts`.

### Zone et sécurité (boucle 1)

- **Zone** : `git status` toujours limité à ` M README.md`, `?? api/` et `?? doc/tickets/`. `.adonisjs/` n'est plus versionné, donc plus de fichier commun aux deux zones. Le n° 10 (README racine) a été écarté volontairement.
- **Sécurité** : CSRF, session et énumération des comptes sont inchangés et revérifiés en HTTP (403 CSRF, 401 même message pour mauvais mot de passe et e-mail inconnu, e-mail `" REVIEW@esign.test"` normalisé à la connexion → 200, ancien cookie → 401 après déconnexion). Aucun secret ajouté ; seul `.env.example` a été lu. Le cookie `XSRF-TOKEN` suit désormais `SESSION_COOKIE_SECURE`.

### Verdict final : ✅ Approuvé

Rien de bloquant ni d'important. B1 à B3 sont des améliorations conseillées. B2 (un test de régression de la déconnexion) est le plus utile à faire avant la fusion s'il reste dix minutes.
