# Convention IA : règles communes à tous les agents

Ce fichier s'applique à **tous les outils IA** utilisés sur le projet e-sign (Claude Code, GitHub Copilot, Codex, Cursor, etc.) et à tous les agents (planner, développeurs, reviewers). Il est à placer dans `doc/convention-ia.md`.

Les fichiers propres à chaque outil (`CLAUDE.md`, `.github/copilot-instructions.md`...) ne contiennent **que** un renvoi vers `AGENTS.md` et vers ce fichier. Les règles ne sont écrites qu'à un seul endroit.

---

## 1. Ordre de priorité des sources

En cas de contradiction, la source la plus haute l'emporte.

1. La demande explicite du développeur humain.
2. `AGENTS.md` : modèle de données, sécurité, stack, parcours principal.
3. `plan.md` : zones, propriété des fichiers (section 3.1), contrat d'API (section 4), décisions D1 à D6 (section 5).
4. Ce fichier.
5. Le plan technique du ticket (`docs/tickets/<ticket>/01-plan.md`).

Si deux sources se contredisent, l'agent **ne tranche pas seul** : il écrit le conflit dans `docs/tickets/<ticket>/blocage.md` et le signale au développeur.

---

## 2. Règles absolues (valables pour tous les agents)

### Périmètre

- Un agent travaille pour **un seul ticket** et **une seule zone** (A ou B), indiquées dans la demande.
- Il ne modifie que les fichiers de la zone, selon le tableau de `plan.md` section 3.1.
- Il ne modifie jamais `AGENTS.md`, `doc/` ni `plan.md` (sauf la section du développeur, à sa demande explicite).
- Il n'ajoute **aucune migration** après ESIGN-01. Si c'est indispensable, il s'arrête et le signale.
- Il ne change **jamais** une route, un format de réponse ou un type commun du contrat (`plan.md` section 4). Les formats propres à une zone sont précisés dans le plan du ticket, sans changer les routes de l'autre zone.
- Il n'ajoute pas de dépendance sans l'écrire dans le plan du ticket avec sa justification (le projet doit rester léger).

### Sécurité

- Aucune règle métier dans le front : le front affiche, le back décide.
- `user_id` vient toujours de `auth.user`, **jamais** du corps de la requête.
- Écritures avec CSRF : en-tête `X-XSRF-TOKEN` lu dans le cookie.
- Pas de `dangerouslySetInnerHTML`.
- Le service worker ne met jamais `/api` ni `/__transmit` en cache.
- Aucun secret, mot de passe ou clé dans le code ni dans les commits. Les fichiers `.env.dev`, `.env.test` et `.env.prod` ne sont jamais lus, copiés ni commités (voir section 4.5).
- Les données de test viennent du seed (`plan.md` section 3.2), jamais de vraies données.

### Git

- Une branche par ticket, nommée comme dans `plan.md` (ex. `feat/ESIGN-04-emploi-du-temps`), créée depuis `develop`.
- Interdit à tout agent : `git push --force`, `git reset --hard`, `git rebase` sur une branche partagée, commit direct sur `develop` ou `main`.
- Les agents peuvent committer sur la branche du ticket. Le `push` et l'ouverture de la PR sont faits par le développeur humain.
- Format des commits : `type(ESIGN-XX): description courte à l'impératif`. Types : `feat`, `fix`, `test`, `refactor`, `docs`, `chore`.
  Exemple : `feat(ESIGN-04): add trainer planning page`.
- Un commit = un changement cohérent. Pas de commit « wip » ni de commit mélangeant plusieurs zones.

### Honnêteté

- Un agent ne déclare jamais « terminé », « testé » ou « ça marche » sans avoir exécuté la commande qui le prouve et **cité son résultat**.
- Si une commande ne peut pas être lancée, il l'écrit explicitement au lieu de la supposer réussie.
- Il n'invente ni route, ni fichier, ni champ : en cas de doute, il lit le code ou le contrat.
- Il ne désactive pas un test, une règle de lint ou une vérification de type pour faire passer un contrôle.

---

## 3. Nommage et conventions de code

### 3.1 Principes communs

- **Le nom dit ce que c'est ou ce que ça fait** : `closeSeance`, pas `doIt` ; `startsAt`, pas `d1`.
- **Pas d'abréviation** (sauf `id`, `url`, `qr`, `pdf`, `api`) : `student`, pas `stu` ; `enrollment`, pas `enrl`.
- **Un mot du domaine garde toujours le même nom partout** (voir le glossaire 3.4). Aucun synonyme.
- **Fonctions courtes** : une fonction = une responsabilité, sortie anticipée (`return` tôt) plutôt que des `if` imbriqués.
- **Pas de valeur magique** : `30`, `15`, `5 * 60` deviennent des constantes nommées ou des variables d'environnement (`QR_ROTATION_SECONDS`).
- **Langue** : identifiants en anglais, sauf les mots du domaine fixés par le contrat (`Seance`, `Emargement`). Textes affichés à l'utilisateur, messages d'erreur et commentaires en français.

### 3.2 Front (TypeScript, React, Vite)

| Élément | Règle | Exemple |
|---|---|---|
| Variables, paramètres | `camelCase`, nom (pas de verbe) | `selectedSeance`, `rollCallValidatedAt` |
| Booléens | préfixe `is`, `has`, `can`, `should` | `isCurrent`, `hasSigned`, `canCorrect` |
| Fonctions | `camelCase`, commence par un verbe | `formatDateFr`, `computeFinalStatus` |
| Fonctions d'appel API | verbe + ressource : `list`, `get`, `create`, `update`, `delete` | `listSeances`, `getSeance`, `deleteSeance` |
| Gestionnaires d'événements | `handleXxx` dans le composant, `onXxx` en prop | `handleSubmit`, `onSeanceSelect` |
| Constantes de module | `UPPER_SNAKE_CASE` | `QR_REFRESH_INTERVAL_MS` |
| Types, interfaces | `PascalCase`, sans préfixe `I` ni suffixe `Type` | `Seance`, `AttendanceStatus` |
| Valeurs d'énumération (unions) | `UPPER_SNAKE_CASE` comme dans le contrat | `'PRESENT'`, `'FORMATEUR'` |
| Composants | `PascalCase`, un composant par fichier | `SeanceCard.tsx` |
| Hooks | `useXxx` | `useRotatingQr.ts`, `useSeanceLive.ts` |
| Fichiers non composants | `camelCase.ts` | `client.ts`, `seanceLive.ts`, `formatDate.ts` |
| Fichiers de routes | `camelCase.tsx`, comme dans le plan | `seanceLive.tsx`, `admin.tsx` |
| Dossiers | minuscules, comme dans le plan | `pages/formateur/planning/` |

Règles associées : TypeScript strict (pas de `any`), composants fonctionnels, aucun appel `fetch` dans un composant (toujours via `api/client.ts`), pas d'URL `localhost` en dur (chemin relatif `/api/...`).

### 3.3 Back (AdonisJS, TypeScript)

| Élément | Règle | Exemple |
|---|---|---|
| Fichiers et dossiers | `snake_case`, suffixe selon le rôle | `seance_live/roll_call_controller.ts` |
| Contrôleurs | classe `PascalCase` + `Controller` ; méthodes REST `index`, `show`, `store`, `update`, `destroy`, sinon un verbe | `RollCallController.validate` |
| Services | `PascalCase` + `Service`, méthodes en verbe | `QrService.generateCode` |
| Validators | fichier `xxx_validator.ts`, schémas en `camelCase` + `Validator` | `signValidator` |
| Policies | `PascalCase` + `Policy`, méthodes en verbe | `SeancePolicy.close` |
| Modèles | `PascalCase` au singulier ; propriétés en `camelCase` | `Seance.startsAt` |
| Tables et colonnes (base) | `snake_case`, tables au pluriel | `seances`, `starts_at`, `final_status` |
| Migrations | généré par `node ace make:migration`, nom en `snake_case` | `create_seances_table` |
| Routes HTTP | préfixe `/api`, `kebab-case`, ressources au pluriel, **comme le contrat** (`plan.md` section 4 prime) | `/seances/:id/roll-call` |
| Commandes ace | `domaine:action` en `kebab-case` | `seances:auto-close` |
| Canaux Transmit | comme le contrat | `seances/:id` |
| Constantes | `UPPER_SNAKE_CASE` | `QR_VALIDITY_WINDOWS` |
| Tests | fichier `xxx.spec.ts` ; titre en français qui cite la règle métier | `R2 formateur : refuse l'appel sur la séance d'un autre formateur` |

Règles associées : contrôleur fin (il valide, autorise, appelle le service, répond), logique métier dans les services, validation VineJS, autorisation par policy, `user_id` toujours issu de `auth.user`.

### 3.4 Glossaire du domaine (un seul nom par notion)

| Notion | Nom dans le code | Ne pas utiliser |
|---|---|---|
| Séance de cours | `Seance` / `seance` | session, cours, lesson |
| Émargement (ligne de présence) | `Emargement` / `emargement` | attendance, signature (pour la ligne) |
| Statut d'appel | `status` (`AttendanceStatus`) | presence |
| Statut final après clôture | `finalStatus` / `final_status` | result, outcome |
| Appel | `rollCall` / `roll_call` | appel, attendanceCall |
| Classe | `classroom` | class, group |
| Inscription | `enrollment` | registration |
| Formateur | `trainer` (rôle `FORMATEUR`) | teacher, instructor |
| Apprenant | `student` (rôle `APPRENANT`) | learner, pupil |
| Correction tracée | `EmargementCorrection` | edit, change |
| Ticket de signature | `signTicket` | token, pass |

La **session de connexion** (cookie) s'appelle `session` ; une séance de cours ne s'appelle jamais `session`, pour éviter la confusion.

---

## 4. Environnements de travail

### 4.1 Les trois environnements

| Environnement | Usage | `NODE_ENV` | Fichier d'environnement | Base de données |
|---|---|---|---|---|
| `dev` | poste du développeur, via Docker, hot reload | `development` | `.env.dev` | `emargement_dev` |
| `test` | tests automatiques (`node ace test`, CI) | `test` | `.env.test` | base **séparée**, vidée à chaque exécution |
| `prod` | démo et déploiement | `production` | `.env.prod` | `emargement` |

### 4.2 Variables d'environnement

- Noms en `UPPER_SNAKE_CASE`, regroupés par préfixe : `DB_*`, `QR_*`, `SESSION_*`, `APP_*`.
- Une variable lue **une seule fois**, dans la configuration (`api/config/*`, `front/src/config.ts`), puis passée au code. Pas de `process.env` dispersé.
- Côté front, seules les variables préfixées `VITE_` sont exposées au navigateur : **jamais un secret**.
- `.env.dev`, `.env.test`, `.env.prod` ne sont **jamais versionnés** (dans `.gitignore`). Un fichier `.env.example` sans valeur secrète, lui, est versionné et tient à jour la liste des variables.
- Les secrets de `prod` (`APP_KEY`, mot de passe de la base) sont **différents** de ceux de `dev`.

### 4.3 Docker

| Élément | Règle |
|---|---|
| Fichiers | `docker-compose.dev.yml` et `docker-compose.prod.yml` à la racine |
| Services | `db`, `api`, `front` (comme dans ESIGN-02) |
| Cibles des Dockerfiles | `dev` et `prod` (build multi-étapes) |
| Volumes | `pgdata_dev`, `pgdata_prod` |
| Ports par défaut (dev) | front `5173`, api `3333`, db `5432` |
| Lancement | `docker compose --env-file .env.dev -f docker-compose.dev.yml up --build` |

Dans Docker, les services se joignent par leur nom (`http://api:3333`, hôte de base `db`), jamais par `localhost`.

### 4.4 Ce qui change selon l'environnement

| Sujet | `dev` | `test` | `prod` |
|---|---|---|---|
| Seed (`plan.md` section 3.2) | oui | oui | **jamais** |
| `migration:fresh` | autorisé | autorisé | **interdit** |
| Migrations | à lancer à la main | automatiques avant les tests | automatiques au démarrage de l'API |
| Niveau de logs | `debug` | `warn` | `info` |
| Cookies `Secure` | désactivé (HTTP) | désactivé | activé (HTTPS) |
| Hot reload | oui | non | non |

### 4.5 Interdits pour les agents IA

- Lire, afficher, copier ou committer un fichier `.env.*` (sauf `.env.example`).
- Lancer `migration:fresh`, `db:wipe` ou un seed sans avoir vérifié que `NODE_ENV` vaut `development` ou `test`.
- Se connecter à la base ou au serveur de `prod`, ou lui envoyer une requête.
- Mettre une valeur propre à un environnement (URL, mot de passe, port) en dur dans le code.

---

## 5. Rôles des agents et fichiers échangés

Les agents ne se parlent pas : ils lisent et écrivent des fichiers dans `docs/tickets/<ticket>/` (un dossier par ticket, donc aucun conflit).

| Ordre | Agent | Lit | Écrit | Droit d'écrire du code |
|---|---|---|---|---|
| 1 | `ticket-planner` | ticket, `plan.md`, `AGENTS.md` | `01-plan.md` | non |
| 2 | `test-designer` | `01-plan.md`, règles métier | `02-tests.md` | non |
| 3 | `test-developer` | `02-tests.md` | tests de la zone | tests uniquement |
| 4 | `feature-developer` | `01-plan.md`, tests | code de la zone | oui, dans la zone |
| 5 | `qa-tester` | code, seed | `05-qa.md` | non |
| 6 | `code-reviewer` | `git diff develop` | `06-review.md` | non |
| 6 | `zone-guard` | `git diff --name-only develop` | `07-zone-guard.md` | non |
| 6 | `security-reviewer` | `git diff develop` | `08-security.md` | non |

Les reviewers sont **en lecture seule** : ils signalent, ils ne corrigent pas.

### Format commun des comptes rendus

Chaque fichier commence par ces lignes :

```text
Ticket : ESIGN-XX
Zone : A | B
Agent : <nom de l'agent>
Outil : <Claude Code | Copilot | Codex | ...>
Date : AAAA-MM-JJ
Verdict : ✅ | ❌ | ⚠️ (reviewers et QA uniquement)
```

Pour un verdict ❌ ou ⚠️, une liste numérotée de problèmes, chacun avec :
fichier:ligne · gravité (bloquant / important / mineur) · explication · correction proposée.

---

## 6. Boucle de correction

1. Le `feature-developer` termine, puis `qa-tester` et les reviewers rendent leur verdict.
2. Si un verdict est ❌, le `feature-developer` reprend **uniquement** les problèmes listés, sans refaire le reste.
3. Maximum **2 boucles**. Après la deuxième, l'agent s'arrête, écrit `blocage.md` et rend la main au développeur humain.

---

## 7. Quand s'arrêter et demander

L'agent s'arrête et écrit `docs/tickets/<ticket>/blocage.md` dans ces cas :

- le ticket contredit `AGENTS.md`, `plan.md` ou le contrat d'API ;
- il faudrait modifier un fichier hors de la zone ;
- il faudrait une migration ou un changement de contrat ;
- l'API de l'autre zone n'est pas encore fusionnée et le contrat ne suffit pas à simuler ses réponses ;
- un test échoue pour une raison que l'agent ne comprend pas après deux tentatives.

Le fichier `blocage.md` contient : la situation, ce qui est bloqué, les options possibles et celle que l'agent recommande.

---

## 8. Définition de « terminé »

Identique à `plan.md` section 7. Un agent ne peut l'annoncer que si chaque case est prouvée :

- [ ] les comptes rendus de `docs/tickets/<ticket>/` existent (plan, tests, QA ✅, review ✅, zone-guard ✅) ;
- [ ] `git diff --stat develop` ne montre que des fichiers de la zone ;
- [ ] front : `npm run lint` et `npm run build` passent ; API : `node ace test`, `npm run lint` et `npm run typecheck` passent ;
- [ ] les noms (variables, fonctions, fichiers, routes) respectent la section 3, et aucune valeur propre à un environnement n'est en dur ;
- [ ] la démo de bout en bout du ticket a été déroulée sur le seed ;
- [ ] le message de fin de l'agent cite les commandes lancées et leur résultat.

---

## 9. Fichiers de renvoi par outil

Chaque fichier ci-dessous contient **uniquement** ces lignes :

```markdown
Les règles de ce projet sont dans `AGENTS.md` et `doc/convention-ia.md`.
Lis-les en entier avant toute action. Respecte la zone et le ticket indiqués dans la demande.
```

| Outil | Fichier à créer |
|---|---|
| Claude Code | `CLAUDE.md` (racine) · agents dans `.claude/agents/` |
| GitHub Copilot | `.github/copilot-instructions.md` · agents dans `.github/agents/*.agent.md` |
| Codex et autres outils lisant `AGENTS.md` | rien de plus : `AGENTS.md` est lu directement |
| Cursor | `.cursor/rules/projet.mdc` |

---

## 10. Évolution de cette convention

- Ce fichier est modifié uniquement par une **petite PR dédiée**, annoncée à l'autre développeur.
- Toute règle ajoutée l'est ici, jamais dans un fichier propre à un outil.
