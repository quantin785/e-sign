# Tests — ESIGN-01-socle-api

Énoncé des tests du socle API. Source : `01-plan.md` (critères d'acceptation, modèle de données, seed), `plan.md` sections 3.2 et 4, `doc/*/regle/regles-metier.md`.

Priorité (deadline demain) : sécurité de la connexion et de la session, droits, contraintes du schéma, `Seance.isCurrent`, seed. Chaque test vérifie un comportement distinct ; les doublons entre niveaux ont été évités, sauf quand le niveau fonctionnel prouve le contrat HTTP (format exact de la réponse).

## Conventions communes (à lire avant d'écrire les tests)

- Emplacements : `api/tests/unit/socle/*.spec.ts` et `api/tests/functional/socle/*.spec.ts` (aucun autre dossier, pour éviter les conflits avec les zones).
- Base de test `emargement_test`, migrations lancées une fois dans `tests/bootstrap.ts`, **transaction globale par test** (`testUtils.db().withGlobalTransaction()` dans le `group.each.setup`).
- **Attention PostgreSQL** : une instruction refusée par une contrainte annule toute la transaction en cours (« current transaction is aborted »). Dans les tests de contraintes, chaque insertion qui doit échouer est faite **dans une transaction imbriquée** (`db.transaction(...)`, donc un savepoint) ou est la **dernière instruction** du test. Sinon un test passe ou échoue pour une mauvaise raison.
- Vérifier une erreur de contrainte par son **code PostgreSQL** (`23505` unique, `23514` check, `23P01` exclusion, `23502` not null, `23503` clé étrangère), pas seulement « une erreur est levée » : une faute de frappe dans le nom d'une colonne lèverait aussi une erreur.
- Données créées par les **factories** (`database/factories/*`), mot de passe connu `password`. Les e-mails des factories sont en minuscules.
- Le limiteur (store `memory`) garde ses compteurs entre deux tests : le **vider** dans le `group.each.setup` de tout groupe qui appelle `POST /api/auth/login` ou `AuthService`.
- Requêtes d'écriture : `.withCsrfToken()` (plugin `shieldApiClient`), sauf dans les tests qui vérifient justement le refus CSRF.
- Le client Japa ne garde pas les cookies d'une requête à l'autre : pour suivre une **vraie** session (login réel, puis `me`, puis `logout`), relire le cookie de session (`adonis-session` par défaut) dans la réponse et le renvoyer explicitement (`.withCookie(...)` ou en-tête `Cookie`). `loginAs` ne suffit pas pour ces tests : il crée une session neuve à chaque requête.
- Les heures sont passées **explicitement** (`now` fixé) dans les tests de `isCurrent` ; les tests de policy construisent les séances relativement à `DateTime.now()` avec des marges larges (au moins 1 h) pour ne pas dépendre de la vitesse d'exécution.

## Couverture des critères

| Critère d'acceptation | Tests qui le couvrent |
|---|---|
| Login valide → `200 { user }` avec exactement `id, email, firstName, lastName, role` | F1, U3 |
| E-mail comparé sans casse ni espaces | U11, F2 |
| Mauvais mot de passe / e-mail inconnu → même `401` | U6, U7, F3 |
| Compte désactivé + bon mot de passe → `401` « désactivé », aucune session ; mot de passe vérifié avant `is_active` | U8, U9, F4 |
| `password_hash` nul → `401`, pas de 500 | U10, F5 |
| Corps invalide → `422 { errors: [{ field, message }] }` en français | F6 |
| 5 échecs / 1 min (e-mail + IP) → `429` + `Retry-After`, même avec le bon mot de passe, 5 min ; succès remet à zéro | F7, F8, F9 |
| Identifiant de session différent avant / après login | F10 |
| Cookie `HttpOnly`, `SameSite=Lax`, 1 jour ; `Secure` selon `SESSION_COOKIE_SECURE` | F11 (Secure : voir « Non couvert ») |
| `GET /api/me` connecté → `200 { user }` ; sans session → `401` | F12, F13 |
| Utilisateur désactivé pendant sa session → `401` « désactivé » et session fermée | F14 |
| Logout → `204`, puis `me` → `401` ; logout sans session → `204` | F15, F16 ; reconnexion après logout : F23 |
| `GET /api/health` → `200 { ok: true }` sans auth | F17 |
| Cookie `XSRF-TOKEN` posé sur toute réponse, lisible en JS | F18 |
| Login / logout sans `X-XSRF-TOKEN` valide → `403` « Jeton de sécurité invalide… » | F19 |
| Erreurs JSON `{ message }` / `{ errors }` même sans `Accept: application/json` ; pas de pile en production | F6, F13, F19, F20, F21, F22, F7 (production : voir « Non couvert ») |
| Abilities `isAdmin`, `isTrainer`, `isStudent` | U12 |
| `SeancePolicy.view` | U13 |
| `SeancePolicy.act` | U14, U15, U16 |
| Route `isAdmin` appelée par apprenant / formateur → `403 « Accès refusé. »` | F22 |
| `Seance.isCurrent(now)` : 5 bornes, indépendant du statut | U1, U2 |
| UNIQUE ×4 | U17, U18, U19, U20 |
| CHECK horaires, exclusion de chevauchement, séances simultanées de formateurs différents et contiguës acceptées | U21, U23, U24, U25 |
| Valeur hors énumération → erreur | U26 |
| Seed : `migration:fresh --seed` produit exactement les données ; S1 et S2 en cours | U29, U30, U31, U32 |
| 5 fichiers de routes de zone importés et vides | U33 (vides) ; import et existence : revue de code |
| `.nvmrc` = 24, `engines.node >= 24` | revue de code (voir « Non couvert ») |
| `node ace test`, `npm run lint`, `npm run typecheck` passent | exécution par `qa-tester` |

## Tests unitaires (`api/tests/unit/socle/`)

### Modèle `Seance` — `seance_model.spec.ts`

- [x] U1 — `isCurrent(now)` respecte ses 5 bornes (marge de 15 min avant le début, bornes incluses)
  - Préparer : une instance `Seance` **non enregistrée** avec `startsAt = 2026-12-17T09:00:00Z`, `endsAt = 2026-12-17T11:00:00Z`.
  - Agir : appeler `isCurrent` avec `08:44:59`, `08:45:00`, `10:00:00`, `11:00:00`, `11:00:01` (UTC).
  - Vérifier : respectivement `false`, `true`, `true`, `true`, `false`. Vérifier aussi que la constante exportée `CURRENT_SEANCE_MARGIN_MINUTES` vaut `15`.

- [x] U2 — `isCurrent` ne dépend que des horaires, pas du statut
  - Préparer : même séance qu'en U1, une fois avec `status = 'CLOSED'`, une fois avec `status = 'OPEN'`.
  - Agir : `isCurrent(10:00:00)` et `isCurrent(11:00:01)`.
  - Vérifier : `true` puis `false` dans les deux cas (c'est la policy, pas `isCurrent`, qui refuse une séance clôturée).

### Modèle `User` et données sensibles — `user_model.spec.ts`

- [x] U3 — `User.toApiJson()` renvoie exactement `{ id, email, firstName, lastName, role }`
  - Préparer : un utilisateur créé par la factory (avec mot de passe, `isActive = true`).
  - Agir : `user.toApiJson()`.
  - Vérifier : `Object.keys(...).sort()` est exactement `['email', 'firstName', 'id', 'lastName', 'role']` et les valeurs sont celles de l'utilisateur.

- [x] U4 — `passwordHash` et `QrCode.secret` ne sont jamais sérialisés
  - Préparer : un utilisateur avec mot de passe ; un `QrCode` sur une séance (factory) avec un `secret` connu.
  - Agir : `user.serialize()` et `qrCode.serialize()` (ainsi que `toJSON()`).
  - Vérifier : aucune clé `passwordHash` / `password_hash` côté utilisateur ; aucune clé `secret` côté QR ; la valeur du secret n'apparaît nulle part dans `JSON.stringify(...)`.

### `AuthService.attemptLogin` — `auth_service.spec.ts`

Groupe : limiteur vidé avant chaque test. Si la signature finale reçoit l'IP (clé du limiteur), utiliser une IP fixe, ex. `127.0.0.1`.

- [x] U5 — bon e-mail et bon mot de passe → renvoie l'utilisateur
  - Préparer : utilisateur actif `a@esign.test` / `password`.
  - Agir : `attemptLogin('a@esign.test', 'password')`.
  - Vérifier : l'utilisateur renvoyé a le même `id`.

- [x] U6 — mauvais mot de passe → erreur « identifiants incorrects »
  - Préparer : utilisateur actif.
  - Agir : `attemptLogin(email, 'mauvais')`.
  - Vérifier : rejet ; l'erreur produit un `401` avec le message « E-mail ou mot de passe incorrect. » (vérifier le statut et le message portés par l'exception, ou son type si l'exception est celle d'Adonis traduite par le handler).

- [x] U7 — e-mail inconnu → exactement la même erreur qu'en U6
  - Préparer : aucun utilisateur avec cet e-mail.
  - Agir : `attemptLogin('inconnu@esign.test', 'password')`.
  - Vérifier : même type d'erreur, même statut, même message qu'en U6 (pas d'énumération des comptes).

- [x] U8 — compte désactivé avec le bon mot de passe → erreur « compte désactivé »
  - Préparer : utilisateur `isActive = false`, mot de passe `password`.
  - Agir : `attemptLogin(email, 'password')`.
  - Vérifier : rejet `401` avec « Ce compte est désactivé. Contactez l'administration. ».

- [x] U9 — compte désactivé avec un **mauvais** mot de passe → erreur « identifiants incorrects » (on ne révèle pas que le compte existe)
  - Préparer : utilisateur `isActive = false`.
  - Agir : `attemptLogin(email, 'mauvais')`.
  - Vérifier : même erreur qu'en U6, **pas** le message « désactivé ».

- [x] U10 — compte sans mot de passe (`password_hash` nul, lien magique) → erreur « identifiants incorrects », sans exception technique
  - Préparer : utilisateur actif avec `passwordHash = null`.
  - Agir : `attemptLogin(email, 'password')` puis `attemptLogin(email, '')`.
  - Vérifier : les deux rejettent avec l'erreur de U6 (pas de `TypeError` ni d'erreur du hasheur).

### `loginValidator` — `auth_validator.spec.ts`

- [x] U11 — l'e-mail est normalisé (espaces retirés, minuscules)
  - Préparer : rien.
  - Agir : `loginValidator.validate({ email: '  Admin@ESIGN.Test ', password: 'x' })`.
  - Vérifier : `email === 'admin@esign.test'` ; le mot de passe n'est **pas** modifié (`'  p '` reste `'  p '`).

### Abilities — `abilities.spec.ts`

- [x] U12 — `isAdmin`, `isTrainer`, `isStudent` ne sont vraies que pour leur rôle
  - Préparer : un utilisateur de chaque rôle (instances suffisent).
  - Agir : appeler chaque ability (via `bouncer.allows` ou directement l'ability) pour chaque utilisateur : 9 combinaisons.
  - Vérifier : vrai uniquement sur la diagonale (ADMIN/isAdmin, FORMATEUR/isTrainer, APPRENANT/isStudent), faux pour les 6 autres.

### `SeancePolicy` — `seance_policy.spec.ts`

Préparer pour tout le groupe : un admin, F1, F2, un apprenant ; des séances de F1 « en cours » (`now - 30 min` → `now + 1 h`), « passée » (`now - 1 jour` → `now - 1 jour + 2 h`), « à venir » (`now + 1 jour`), selon le cas `PLANNED`, `OPEN` ou `CLOSED`.

- [x] U13 — `view` : vrai pour l'admin et le formateur de la séance, faux pour un autre formateur et pour un apprenant
  - Agir : `view` sur la séance en cours de F1 pour admin, F1, F2, apprenant ; puis sur la séance passée `CLOSED` de F1 pour F1.
  - Vérifier : `true`, `true`, `false`, `false` ; F1 peut consulter sa séance passée (lecture seule, R12) : `true`.

- [x] U14 — `act` du formateur propriétaire sur la séance en cours : autorisé si `PLANNED` ou `OPEN`, refusé si `CLOSED`
  - Agir : `act(F1, séance en cours)` pour chacun des trois statuts.
  - Vérifier : `true`, `true`, `false`.

- [x] U15 — `act` du formateur propriétaire refusé hors de la séance en cours
  - Agir : `act(F1, séance passée PLANNED)`, `act(F1, séance à venir PLANNED)`.
  - Vérifier : `false`, `false` (une séance passée non clôturée reste refusée au formateur).

- [x] U16 — `act` : toujours vrai pour l'admin, toujours faux pour un autre formateur et pour un apprenant
  - Agir : admin sur séance en cours `OPEN`, passée `CLOSED`, à venir ; F2 et apprenant sur la séance en cours `OPEN` de F1.
  - Vérifier : admin `true` ×3 ; F2 `false` ; apprenant `false`.

### Contraintes du schéma — `schema_constraints.spec.ts`

Rappel : chaque insertion refusée dans une transaction imbriquée (savepoint) ou en dernière instruction ; vérifier le code PostgreSQL.

- [x] U17 — `users.email` unique
  - Préparer : utilisateur `dup@esign.test`.
  - Agir : en créer un second avec le même e-mail.
  - Vérifier : erreur `23505`.

- [x] U18 — `UNIQUE(user_id, classroom_id)` sur `enrollments`
  - Préparer : un apprenant inscrit dans C (statut `ACTIVE`).
  - Agir : réinscrire le même apprenant dans C (même avec `status = 'LEFT'`).
  - Vérifier : erreur `23505`. Contrôle positif : le même apprenant dans une autre classe est accepté.

- [x] U19 — `UNIQUE(seance_id, user_id)` sur `emargements`
  - Préparer : une séance, un apprenant, un émargement `PRESENT`.
  - Agir : insérer un second émargement pour le même couple.
  - Vérifier : erreur `23505` (filet contre la double signature / le double appel en concurrence).

- [x] U20 — un seul QR par séance (`UNIQUE(seance_id)` sur `qr_codes`)
  - Préparer : une séance avec un QR.
  - Agir : insérer un second QR pour la même séance.
  - Vérifier : erreur `23505`.

- [x] U21 — `CHECK (ends_at > starts_at)` sur `seances`
  - Agir : insérer une séance avec `ends_at = starts_at`, puis une avec `ends_at < starts_at` (chacune dans son savepoint).
  - Vérifier : erreur `23514` dans les deux cas.

- [x] U22 — `CHECK (end_date >= start_date)` sur `classrooms`
  - Agir : classe avec `end_date` la veille de `start_date` ; contrôle positif : `end_date = start_date` accepté.
  - Vérifier : `23514` pour la première, succès pour la seconde.

- [x] U23 — un formateur ne peut pas avoir deux séances qui se chevauchent
  - Préparer : séance de F1 de 09:00 à 11:00.
  - Agir (chacune dans son savepoint) : séance de F1 10:00 → 12:00 (chevauchement partiel), 09:30 → 10:30 (incluse), 08:00 → 12:00 (englobante), et une séance de F1 **dans une autre classe** 10:00 → 12:00.
  - Vérifier : erreur `23P01` dans les 4 cas (la contrainte porte sur le formateur, pas sur la classe).

- [x] U24 — deux formateurs différents peuvent avoir des séances simultanées
  - Préparer : séance de F1 09:00 → 11:00.
  - Agir : séance de F2 09:00 → 11:00.
  - Vérifier : insertion réussie.

- [x] U25 — deux séances contiguës du même formateur sont acceptées
  - Préparer : séance de F1 09:00 → 11:00.
  - Agir : séance de F1 11:00 → 13:00, puis 07:00 → 09:00.
  - Vérifier : les deux insertions réussissent (intervalle `[)`).

- [x] U26 — toute valeur hors énumération est refusée
  - Agir (une insertion par savepoint, via `db.table(...).insert` pour contourner les types TypeScript) : `users.role = 'SUPERADMIN'`, `enrollments.status = 'PAUSED'`, `seances.status = 'DRAFT'`, `emargements.status = 'present'` (casse), `emargements.final_status = 'UNKNOWN'`, `emargements.method = 'NFC'`, `emargement_corrections.field = 'signed_at'`, `emargement_corrections.new_value = 'MAYBE'`.
  - Vérifier : `23514` pour chacune. Contrôle positif : `final_status = null` et `method = null` sont acceptés sur un émargement.

- [x] U27 — les champs obligatoires de traçabilité ne peuvent pas être vides
  - Agir (savepoints) : correction avec `reason = null` ; correction avec `new_value = null` ; émargement avec `status = null`. Contrôle positif : correction avec `old_value = null` acceptée.
  - Vérifier : `23502` pour les trois premières, succès pour la dernière.

- [x] U28 — rien n'est supprimé en cascade (`ON DELETE RESTRICT`)
  - Préparer : un apprenant avec un émargement sur une séance.
  - Agir : supprimer l'apprenant ; puis (autre savepoint) supprimer la séance.
  - Vérifier : erreur `23503` dans les deux cas ; l'émargement existe toujours.

### Seed — `main_seeder.spec.ts`

Préparer pour chaque test : lancer le seeder **dans la transaction du test** (`await new MainSeeder(db).run()`), avec la base vide. L'exécution réussie prouve aussi que le seed respecte toutes les contraintes (dont l'exclusion de chevauchement).

- [x] U29 — le seed ne tourne qu'en développement et crée les 10 comptes attendus
  - Vérifier : `MainSeeder.environment` vaut exactement `['development']` ; 1 `ADMIN` (`admin@esign.test`), 2 `FORMATEUR` (`formateur1@`, `formateur2@`), 7 `APPRENANT` (`apprenant1@` à `apprenant7@esign.test`), 10 comptes au total ; seul `apprenant7` a `isActive = false` ; `User.verifyCredentials(email, 'password')` réussit pour `admin@`, `formateur1@` et `apprenant1@` (un par rôle).

- [x] U30 — classes et inscriptions
  - Vérifier : C1 a 6 inscriptions `ACTIVE` (apprenants 1 à 6) et 1 `LEFT` (apprenant7) avec `left_at` renseigné ; C2 n'est pas archivée et n'a aucune inscription ; C3 est archivée avec `end_date` passée ; 3 classes au total.

- [x] U31 — séances S1, S2, S4, S5 et état « en cours » juste après le seed
  - Vérifier : 5 séances au total ; S1 (F1, C1) et S2 (F2, C2) sont `PLANNED`, `roll_call_validated_at` nul, `isCurrent(DateTime.now())` vrai, et ont commencé il y a environ 10 min (tolérance 1 min) pour une durée de 2 h ; S4 (F1, C1) commence dans environ 1 jour, S5 (F1, C1) dans environ 7 jours, toutes deux `PLANNED` et `isCurrent` faux ; aucune séance n'a de QR ; S1, S2, S4 et S5 n'ont aucun émargement.

- [x] U32 — S3 couvre les 6 lignes du tableau du statut final, avec une présence manuelle et une correction tracée
  - Vérifier : S3 (F1, C1) est `CLOSED`, a commencé il y a environ 1 jour + 10 min, dure 2 h, `roll_call_validated_at = starts_at + 5 min`, `closed_at = ends_at`, `isCurrent` faux ; elle a exactement 6 émargements (aucun pour apprenant7) ; pour chaque apprenant, le couple (`status`, signé ou non, `final_status`) correspond au tableau du plan :
    - apprenant1 : `PRESENT`, `method = MANUAL`, `manual_reason = "Téléphone déchargé"`, `entered_by = F1`, `signed_at = starts_at + 10 min`, `signature` nulle → `final_status = PRESENT` ;
    - apprenant2 : `PRESENT`, `signed_at` nul → `ABSENT` ;
    - apprenant3 : `LATE`, `method = QR`, `signed_at = starts_at + 25 min`, `signature` commence par `data:image/png;base64,`, `ip_address = 192.0.2.10`, `user_agent` renseigné → `LATE` ;
    - apprenant4 : `LATE`, non signé → `ABSENT` ;
    - apprenant5 : `ABSENT`, non signé → `ABSENT` ;
    - apprenant6 : `EXCUSED`, non signé → `EXCUSED`.
  - Vérifier aussi : une seule ligne dans `emargement_corrections`, sur l'émargement d'apprenant3, `field = status`, `old_value = ABSENT`, `new_value = LATE`, `reason = "Arrivé après l'appel"`, `changed_by = F1`, `created_at = starts_at + 20 min`.

### Structure des routes — `routes.spec.ts`

- [x] U33 — l'API ne déclare que les 4 routes du socle (les 5 fichiers de zone sont vides)
  - Préparer : `router.commit()` si nécessaire, puis la liste des routes (`router.toJSON()`).
  - Agir : filtrer les routes dont le motif commence par `/api`.
  - Vérifier : exactement `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/me`, `GET /api/health` (les routes de test de `tests/bootstrap.ts` sont hors de `/api`, ex. `/__test/...`, pour ne pas fausser ce test). Aucune route `GET` d'écriture.

## Tests fonctionnels (`api/tests/functional/socle/`)

### Connexion — `auth_login.spec.ts`

Groupe : limiteur vidé avant chaque test.

- [x] F1 — connexion valide → `200 { user }` au format exact du contrat
  - Préparer : apprenant actif `apprenant@esign.test` / `password`.
  - Agir : `POST /api/auth/login` `{ email, password }` avec `.withCsrfToken()`.
  - Vérifier : `200` ; le corps a pour seule clé `user` ; `user` a exactement les clés `id, email, firstName, lastName, role` avec les bonnes valeurs ; un cookie de session est posé.

- [x] F2 — l'e-mail est accepté quelle que soit la casse et avec des espaces autour
  - Agir : `POST /api/auth/login` `{ email: '  APPRENANT@Esign.Test ', password: 'password' }`.
  - Vérifier : `200`, `user.email = 'apprenant@esign.test'`.

- [x] F3 — mauvais mot de passe et e-mail inconnu → même `401`
  - Agir : login avec le bon e-mail et `mauvais` ; puis avec `inconnu@esign.test` et `password`.
  - Vérifier : `401` et corps **strictement égal** à `{ message: "E-mail ou mot de passe incorrect." }` dans les deux cas ; aucun cookie de session authentifiée (vérifié comme en F4 si besoin).

- [x] F4 — compte désactivé avec le bon mot de passe → `401` « désactivé » et aucune session ouverte
  - Préparer : apprenant `isActive = false`.
  - Agir : login avec le bon mot de passe ; récupérer les cookies de la réponse ; `GET /api/me` avec ces cookies.
  - Vérifier : login `401 { message: "Ce compte est désactivé. Contactez l'administration." }` ; `me` → `401 { message: "Vous devez être connecté." }`.

- [x] F5 — compte sans mot de passe → `401`, pas de `500`
  - Préparer : utilisateur actif avec `passwordHash = null`.
  - Agir : login avec `password`.
  - Vérifier : `401 { message: "E-mail ou mot de passe incorrect." }`.

- [x] F6 — corps invalide → `422 { errors: [{ field, message }] }` en français
  - Agir (sans en-tête `Accept`) : corps vide `{}` ; `{ email: 'pas-un-email', password: 'x' }` ; `{ email: 'a@esign.test' }`.
  - Vérifier : `422` à chaque fois ; `errors` est un tableau d'objets `{ field, message }` ; corps vide → erreurs sur `email` **et** `password` ; deuxième cas → erreur sur `email` seulement ; troisième → sur `password` seulement ; chaque `message` est le message français défini dans `start/validator.ts` (pas le message anglais par défaut de VineJS, ex. ne contient pas « field »).

### Limiteur de connexion — `auth_throttle.spec.ts`

Groupe : limiteur vidé avant chaque test.

- [x] F7 — après 5 échecs, la 6e tentative est refusée en `429` même avec le bon mot de passe
  - Préparer : apprenant actif.
  - Agir : 5 logins avec un mauvais mot de passe ; puis un login avec le **bon** mot de passe.
  - Vérifier : les 5 premiers → `401` ; le 6e → `429`, corps `{ message }` (chaîne non vide, en français) ; en-tête `Retry-After` présent, entier, compris entre 240 et 300 secondes (blocage de 5 min, pas 1 min) ; un 7e essai avec le bon mot de passe → encore `429`.

- [x] F8 — la clé du limiteur est le couple e-mail + IP, e-mail normalisé
  - Agir : 5 échecs sur `apprenant@esign.test` dont certains écrits `APPRENANT@esign.test` ou avec des espaces ; puis login avec le bon mot de passe d'un **autre** compte depuis la même IP.
  - Vérifier : la 6e tentative sur `apprenant@` (quelle que soit sa casse) → `429` (les variantes comptent ensemble) ; l'autre compte → `200` (un attaquant ne bloque pas tout le monde depuis une IP).

- [x] F9 — une connexion réussie remet le compteur à zéro
  - Agir : 4 échecs ; 1 succès ; puis 4 nouveaux échecs ; puis un login correct.
  - Vérifier : les 4 derniers échecs → `401` (pas `429`) ; le login final → `200`.

### Session — `auth_session.spec.ts`

- [x] F10 — l'identifiant de session est régénéré à la connexion (anti-fixation)
  - Préparer : apprenant actif.
  - Agir : `GET /api/me` (anonyme) → relever la valeur du cookie de session posé ; `POST /api/auth/login` en renvoyant ce cookie ; relever le cookie de session de la réponse.
  - Vérifier : les deux valeurs existent et sont **différentes** ; `GET /api/me` avec l'**ancien** cookie → `401` ; avec le nouveau → `200`.

- [x] F11 — attributs du cookie de session
  - Agir : login valide.
  - Vérifier sur le cookie de session (`set-cookie`) : `HttpOnly` présent, `SameSite=Lax`, `Max-Age` = 86400 (ou `Expires` à environ 24 h) ; avec `.env.test` (`SESSION_COOKIE_SECURE` absent, `NODE_ENV=test`) l'attribut `Secure` est **absent**, ce qui vérifie la valeur par défaut hors production.

### Utilisateur courant — `auth_me.spec.ts`

- [x] F12 — `GET /api/me` connecté renvoie l'utilisateur de la session, et lui seul
  - Préparer : un apprenant et un admin.
  - Agir : `GET /api/me?id=<admin.id>&userId=<admin.id>` avec `.loginAs(apprenant)`.
  - Vérifier : `200 { user }` au format exact (mêmes clés qu'en F1) et `user.id = apprenant.id` (les paramètres de la requête sont ignorés).

- [x] F13 — `GET /api/me` sans session → `401`
  - Agir : `GET /api/me` sans cookie et sans en-tête `Accept`.
  - Vérifier : `401`, `content-type` JSON, corps strictement `{ message: "Vous devez être connecté." }`.

- [x] F14 — un compte désactivé pendant sa session est déconnecté à la requête suivante
  - Préparer : formateur actif ; login réel (`POST /api/auth/login`) et récupération du cookie de session ; `GET /api/me` avec ce cookie → `200`.
  - Agir : passer `is_active = false` en base ; `GET /api/me` avec le même cookie ; remettre `is_active = true` en base ; `GET /api/me` avec le même cookie.
  - Vérifier : 2e appel → `401 { message: "Ce compte est désactivé. Contactez l'administration." }` ; 3e appel → `401 { message: "Vous devez être connecté." }` (la session a bien été fermée, pas seulement refusée une fois).

### Déconnexion — `auth_logout.spec.ts`

- [x] F15 — déconnexion puis plus d'accès avec le même cookie
  - Préparer : login réel, cookie de session récupéré.
  - Agir : `POST /api/auth/logout` avec ce cookie et `.withCsrfToken()` ; puis `GET /api/me` avec le **même** cookie.
  - Vérifier : logout → `204` sans corps ; `me` → `401` (la session est détruite côté serveur, pas seulement côté navigateur).

- [x] F16 — déconnexion idempotente et uniquement en `POST`
  - Agir : `POST /api/auth/logout` sans session (avec CSRF) ; `GET /api/auth/logout`.
  - Vérifier : `204` ; le `GET` → `404 { message }` (aucune action en `GET`).

- [x] F23 — après la déconnexion, une nouvelle connexion réussit sans recharger la page (ajouté après la review, point B2 de `06-review.md`)
  - Pourquoi : la déconnexion conserve le secret CSRF de Shield, rangé sous une clé interne (`'csrf-secret'`). Si une mise à jour de Shield renommait cette clé, la déconnexion effacerait le secret sans erreur, et le login suivant renverrait `403` jusqu'au rechargement de la page.
  - Préparer : apprenant actif ; login réel avec `TestBrowser` (`GET /api/me` puis `POST /api/auth/login`), cookies de cette première session gardés de côté.
  - Agir : `POST /api/auth/logout` ; puis, **sans** nouveau `GET`, `POST /api/auth/login` avec le cookie de session et le `X-XSRF-TOKEN` que le navigateur a à ce moment-là ; puis `GET /api/me` ; puis `GET /api/me` avec l'ancien cookie de session.
  - Vérifier : login `200`, logout `204`, second login `200`, `me` → `200` avec `user.id` de l'apprenant, ancien cookie → `401`.

### Santé — `health.spec.ts`

- [x] F17 — `GET /api/health` sans authentification
  - Agir : `GET /api/health` sans cookie.
  - Vérifier : `200`, corps strictement `{ ok: true }`.

### CSRF — `csrf.spec.ts`

- [x] F18 — toute réponse pose le cookie `XSRF-TOKEN`, lisible par le JavaScript
  - Agir : `GET /api/health` ; `GET /api/me` sans session (réponse `401`).
  - Vérifier : dans les deux réponses, un cookie `XSRF-TOKEN` non vide **sans** `HttpOnly` (le front doit pouvoir le lire, y compris quand `me` répond `401` au chargement).

- [x] F19 — écriture sans jeton CSRF valide → `403`
  - Préparer : apprenant actif.
  - Agir (sans `.withCsrfToken()`) : `POST /api/auth/login` avec de **bons** identifiants et sans en-tête ; le même avec `X-XSRF-TOKEN: faux` ; `POST /api/auth/logout` avec `.loginAs(apprenant)` et sans en-tête.
  - Vérifier : `403 { message: "Jeton de sécurité invalide. Rechargez la page." }` dans les trois cas ; aucune session ouverte par le login refusé ; après le logout refusé, l'utilisateur reste connecté (pas d'effet).

### Format des erreurs — `errors.spec.ts`

- [x] F20 — route inconnue → `404 { message }` en JSON, même sans `Accept: application/json`
  - Agir : `GET /api/inexistant` avec `Accept: text/html`.
  - Vérifier : `404`, `content-type` JSON, corps `{ message }` (chaîne non vide), pas de HTML.

- [x] F21 — erreur inattendue → `500 { message }` en JSON
  - Préparer : route de test `GET /__test/boom` déclarée dans `tests/bootstrap.ts`, qui lève une `Error('détail interne')`.
  - Agir : `GET /__test/boom` avec `Accept: text/html`.
  - Vérifier : `500`, `content-type` JSON, corps avec une clé `message` (chaîne). L'absence de pile en production n'est pas vérifiable ici (`NODE_ENV=test`) : voir « Non couvert ».

### Droits — `authorization.spec.ts`

Route de test déclarée dans `tests/bootstrap.ts` : `GET /__test/admin-only`, protégée par `middleware.auth()` puis `bouncer.authorize('isAdmin')`, qui répond `200 { ok: true }`. (Repli prévu par le plan si Adonis ne le permet pas : la tester avec la première route admin dans ESIGN-12, et le noter.)

- [x] F22 — seule l'admin passe sur une route réservée à l'admin
  - Préparer : un admin, un formateur, un apprenant.
  - Agir : `GET /__test/admin-only` avec `.loginAs` de chacun, puis sans session.
  - Vérifier : apprenant → `403 { message: "Accès refusé." }` ; formateur → `403 { message: "Accès refusé." }` ; admin → `200` ; anonyme → `401 { message: "Vous devez être connecté." }`.

## Tests front

Aucun : ce ticket ne touche pas `front/` (ESIGN-02 côté front).

## Hors périmètre

- **Contrats des zones A et B** (appel, QR, scan, planning…) : testés dans leurs tickets ; ici seule la policy partagée `SeancePolicy` est testée.
- **Expiration de la session après 1 jour d'inactivité** : comportement natif d'Adonis ; on vérifie seulement `Max-Age` (F11).
- **Durée exacte du blocage de 5 min** : on n'attend pas 5 min ; F7 vérifie la valeur de `Retry-After`.
- **Limiteur partagé entre plusieurs instances / perte au redémarrage** : limite assumée du store `memory` (décision du plan).
- **IP réelle derrière le proxy (`trustProxy`, `X-Forwarded-For`)** : dépend du proxy Vite / Docker (ESIGN-02) ; vérifiée en QA manuelle.
- **Temps de réponse identique entre e-mail inconnu et mauvais mot de passe** : assuré par `verifyCredentials` ; un test de timing serait instable.
- **Store de session `database`** : les tests utilisent `memory` (exigé par `loginAs`) ; la destruction côté serveur avec le store `database` est vérifiée en QA (démo `curl` du README).
- **Rollback complet des migrations** : vérifié manuellement à l'étape 3 du plan (`migration:fresh` puis `migration:rollback`).

## Non couvert par un test automatisé (à vérifier en revue ou en QA)

- **`Secure` quand `SESSION_COOKIE_SECURE=true` et défaut vrai en production** : la configuration est lue au démarrage, on ne peut pas la changer dans un test sans relancer l'app. À vérifier en revue de `config/session.ts` / `start/env.ts`, et en QA en lançant l'API avec `SESSION_COOKIE_SECURE=true` (`curl -i` sur `/api/auth/login`).
- **Pas de pile d'appels dans une erreur 500 en production** : même raison (`NODE_ENV=test`). Revue du handler (`debug = !app.inProduction`) et QA avec `NODE_ENV=production` sur une route qui lève.
- **Existence et import des 5 fichiers de zone par `start/routes.ts`, commentaire d'en-tête** : revue de code (U33 garantit seulement qu'ils ne déclarent aucune route).
- **`api/.nvmrc` = `24` et `engines.node = ">=24"`** : revue de code.
- **`node ace test`, `npm run lint`, `npm run typecheck`** : exécutés par `qa-tester`.

## Contrôle final

- Chaque critère d'acceptation est couvert par au moins un test, sauf les cinq points listés dans « Non couvert », vérifiables seulement en revue ou en QA (configuration lue au démarrage ou fichiers statiques).
- Droits sur les nouvelles routes, par rôle :
  - `POST /api/auth/login` : public (CSRF exigé) ; apprenant F1, formateur F14, admin U29 (via seed) ; anonyme F19.
  - `GET /api/me` : apprenant F12, formateur F14, anonyme F13 ; admin couvert par F22 (même middleware `auth`).
  - `POST /api/auth/logout` : connecté F15 et F23, anonyme F16, sans CSRF F19.
  - `GET /api/health` : anonyme F17 (public par conception).
  - Route réservée à l'admin : ADMIN, FORMATEUR, APPRENANT et anonyme (F22).
- Au moins un cas d'erreur par règle métier :
  - `user_id` depuis `auth.user` : F12 (paramètres ignorés).
  - Compte désactivé (R13 / R7) : U8, U9, F4, F14.
  - Rôle admin seulement pour `ADMIN` (R1 admin) : U12, F22.
  - Droits côté serveur (R6, R2 apprenant) : F22, U13 à U16.
  - Formateur sur ses séances et la séance en cours, jamais après clôture (R1, R2, R12) : U14, U15, U16, U1.
  - Unicités : U17 à U20.
  - Chevauchement : U23 (et contrôles positifs U24, U25).
  - Statut final distinct de l'appel, 6 lignes : U26 (énumération de `final_status`), U32.
  - Corrections tracées avec motif : U27 (motif non nul), U32.
  - Sessions et CSRF : F10, F11, F15, F18, F19.

**Total : 33 tests unitaires (U1 à U33), 23 tests fonctionnels (F1 à F23, F23 ajouté après la review), 0 test front.**
