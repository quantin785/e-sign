# e-sign — Application d'émargement

## Contexte

Projet IPSSI. Le client est un **centre de formation** qui veut un système d'émargement **fiable, robuste et capable de suivre sa croissance**. Les utilisateurs (formateurs et apprenants) ne sont pas des techniciens : l'outil doit être **très simple à prendre en main**.

- **Équipe :** 3 développeurs : [NOM 1], [NOM 2], [NOM 3].
- **Deadline : jeudi 17 décembre 2026.** On privilégie un MVP solide et démontrable plutôt que beaucoup de fonctionnalités inachevées.
- **Évaluation :** c'est la réflexion qui est évaluée (choix d'architecture, règles métier, sécurité, parcours utilisateur), pas une liste de fonctionnalités cochées. Chaque choix doit pouvoir être justifié.

## Rôles

| Rôle | Ce qu'il fait |
|---|---|
| `ADMIN` | Gère les comptes, les classes, les inscriptions et crée les séances (le planning). A accès à tout, y compris l'historique et les exports. |
| `FORMATEUR` | Voit ses séances dans son emploi du temps, fait l'appel sur la séance en cours, affiche le QR, suit les signatures, corrige un statut avec un motif, clôture la séance. N'a pas accès aux fonctions admin. |
| `APPRENANT` | Se connecte, scanne le QR affiché au tableau, signe, consulte son historique. Ne voit que ses propres données. |

## Parcours principal

1. L'admin crée la séance (classe, formateur, horaires, salle).
2. Le formateur ouvre son emploi du temps et sélectionne la **séance en cours** (seule sélectionnable).
3. Il **fait l'appel** : Présent / Retard / Absent pour chaque inscrit.
4. Il **valide l'appel** : le **QR tournant** s'affiche au tableau (le code change toutes les 30 s).
5. L'apprenant scanne avec l'appareil photo de son téléphone et signe. Le serveur vérifie, dans l'ordre :
   1. utilisateur authentifié par une session valide (sinon connexion, puis retour au scan) ;
   2. QR valide et non expiré (code courant ou précédent accepté) ;
   3. séance ouverte et appel validé ;
   4. inscription active dans la classe de la séance ;
   5. **apprenant marqué Présent ou Retard à l'appel** (sinon refus, signalé au formateur) ;
   6. pas encore signé.
6. Le formateur voit les signatures en direct et peut corriger un statut (motif obligatoire, tracé).
7. À la clôture, la séance est verrouillée et le serveur calcule le **statut final** (`final_status`) de chaque ligne : un Présent ou Retard qui a signé garde son statut, un Présent ou Retard qui n'a pas signé passe `ABSENT` ; Absent et Excusé restent tels quels. Le statut de l'appel (`status`) n'est pas modifié.

Maquettes : https://claude.ai/artifact/Gb2M6wXeq6s6dnhLzR8kab

## Stack

Deux applications dans ce dépôt, qui communiquent uniquement en HTTP/JSON :

- **`api/`** : **AdonisJS v7** (Node.js 24) en **API JSON** (pas d'Inertia, pas de vues serveur).
  - Authentification par **session dans un cookie `httpOnly`** (guard `session`), cookie `Secure` et `SameSite=Lax`. Protection **CSRF** par Shield (cookie `XSRF-TOKEN` renvoyé par le front dans l'en-tête `X-XSRF-TOKEN`).
  - **PostgreSQL** via **Lucid** (ORM).
  - **VineJS** (validation), **Bouncer** (droits par rôle), **Transmit** (SSE, signatures en direct), **Mail** (lien magique), **Limiter** (anti-abus sur le scan et la connexion).
  - Tests : **Japa** (`node ace test`).
- **`front/`** : **React + Vite** (SPA), en **PWA** (aucune installation pour l'apprenant), UI basée sur les maquettes. Il ne contient aucune règle métier : il appelle l'API et affiche ses réponses.
- Docker Compose (api + front + Postgres) derrière un **reverse proxy sur un seul domaine** : `/` sert le front, `/api` (et `/__transmit`) redirige vers Adonis. Front et API ont donc la même origine : pas de CORS à ouvrir, et le cookie de session est envoyé automatiquement. Hébergement en Europe (RGPD), en HTTPS uniquement (HSTS).

Pourquoi une session par cookie plutôt que des tokens (choix de l'équipe) :
- le JavaScript de la page ne peut pas lire un cookie `httpOnly` : une faille XSS ou une dépendance npm compromise ne peut pas voler la session pour la réutiliser ailleurs ;
- le flux SSE (Transmit, `EventSource`) envoie le cookie tout seul : l'autorisation des canaux se fait avec la session, sans bricolage ;
- le front n'a aucun secret à stocker ni à ajouter aux requêtes.

Points d'attention liés aux sessions :
- **CSRF** : toute requête qui modifie des données (POST, PUT, PATCH, DELETE) doit passer la vérification CSRF de Shield ; aucune action ne se fait en GET.
- **Durée et déconnexion** : session limitée (ex. une journée), détruite côté serveur à la déconnexion ; vérifier que l'identifiant de session est régénéré à la connexion.
- **XSS** reste à éviter (pendant que la page est ouverte, un script injecté agit au nom de l'utilisateur) : pas de `dangerouslySetInnerHTML`, CSP stricte, peu de dépendances front.
- **PWA** : le service worker ne met jamais en cache les réponses `/api` (données personnelles).
- **En développement** : le serveur Vite redirige `/api` et `/__transmit` vers Adonis (option `server.proxy`), pour garder une seule origine comme en production.

## Modèle de données

```
User        id, email (unique), first_name, last_name, role (ADMIN|FORMATEUR|APPRENANT),
            password_hash (nullable, lien magique), is_active, timestamps
Classroom   id, name, start_date, end_date, is_archived, timestamps
Enrollment  id, user_id → User, classroom_id → Classroom, status (ACTIVE|LEFT|DONE),
            enrolled_at, left_at          UNIQUE(user_id, classroom_id)
Seance      id, classroom_id → Classroom, trainer_id → User, title, starts_at, ends_at,
            location, status (PLANNED|OPEN|CLOSED), roll_call_validated_at, closed_at
QR          id, seance_id → Seance (UNIQUE), secret, expires_at, created_by → User
Emargement  id, seance_id → Seance, user_id → User,
            status (PRESENT|LATE|ABSENT|EXCUSED)   ← fixé par l'appel
            signed_at, signature, method (QR|MANUAL)  ← ajouté par la signature
            final_status (PRESENT|LATE|ABSENT|EXCUSED, nullable)  ← calculé à la clôture
                                                                (fait partie du schéma initial)
            entered_by → User, manual_reason, ip_address, user_agent
            UNIQUE(seance_id, user_id)
```

Relations : User N–N Classroom via Enrollment ; Classroom 1–N Seance ; User(formateur) 1–N Seance ; Seance 1–1 QR ; Seance 1–N Emargement ; User 1–N Emargement.

Dates en `timestamptz` partout ; l'heure de signature est celle du **serveur**.

## Règles métier à ne jamais casser

- Le `user_id` d'une action vient **toujours** de `auth.user` (l'utilisateur de la session), jamais du corps ou des paramètres de la requête.
- Un apprenant ne signe **que sa propre** ligne d'émargement, **une seule fois**, et seulement s'il a été marqué Présent ou Retard.
- Le QR n'est affiché qu'**après validation de l'appel** ; un seul QR par séance ; le code affiché tourne toutes les 30 s.
- Un formateur n'agit que sur **ses** séances, et seulement sur la séance en cours.
- Un formateur ne peut pas avoir deux séances qui se chevauchent.
- Toute correction manuelle exige un **motif** et est tracée (qui, quand, avant/après).
- `status` garde ce qui a été dit à l'appel ; `final_status` est vide tant que la séance est ouverte et n'est rempli qu'à la clôture. Les exports et l'historique utilisent `final_status`.
- Après clôture, plus aucune modification sauf par un admin (qui corrige alors `final_status`, avec motif).
- Les droits sont vérifiés **côté serveur** (policies Bouncer), pas seulement en masquant l'interface.

## Organisation du code

```
api/
  app/controllers/   courts : requête → service → réponse JSON
  app/services/      logique métier (testée en unitaire)
  app/validators/    VineJS
  app/policies/      Bouncer, droits par rôle
  app/models/        Lucid + relations
  start/routes.ts    routes de l'API, préfixées /api
  tests/unit/        services
  tests/functional/  routes HTTP (appels JSON, utilisateur connecté via loginAs)
front/src/
  App.tsx            toutes les routes (React Router), regroupées par rôle
  api/               SEUL endroit qui appelle l'API : client.ts (fetch avec credentials,
                     en-tête X-XSRF-TOKEN, redirection vers /login sur 401) + un fichier par domaine
  api/types.ts       types des réponses de l'API : le contrat entre front et API
  auth/              AuthContext (utilisateur courant via GET /api/me) et RequireRole
  pages/             une page par écran, par rôle : admin/, formateur/, apprenant/
  components/        composants réutilisables, qui n'appellent jamais l'API
  hooks/             useApi (chargement), useRotatingQr, useSeanceLive (Transmit)
  utils/             formatage des dates (français, Europe/Paris)
docs/tickets/        plans, énoncés de tests, QA et reviews de chaque ticket
```

Toute écriture de code suit la skill **`code-simple-documente`** (`.agents/skills/code-simple-documente/SKILL.md`) : code simple, bien réparti, compréhensible par un débutant, documenté sans surcharge. Si ton outil ne charge pas les skills automatiquement, lis ce fichier avant d'écrire du code.

## Commandes

```bash
# API
cd api
npm install
node ace migration:run
node ace db:seed        # données de démo
node ace serve --watch  # dev
node ace test           # tous les tests
npm run lint
npm run typecheck

# Front
cd front
npm install
npm run dev
npm run lint
npm run build
```

## Workflow de dev (assistants IA)

Ce fichier (`AGENTS.md`) est la source unique des instructions pour tous les assistants IA (Claude Code, Codex, Copilot, Cursor, Gemini CLI…). `CLAUDE.md` ne fait que l'importer.

```
.agents/skills/   skills au format standard SKILL.md (code-simple-documente, ticket-workflow)
.agents/roles/    les six rôles du workflow ticket, en markdown neutre
.claude/          adaptateurs Claude Code : skills → lien vers .agents/skills, agents → renvoient vers .agents/roles
```

Pour un ticket, suivre la skill `.agents/skills/ticket-workflow/SKILL.md` (`/ticket-workflow <description>` dans les outils qui l'exposent en commande). Elle enchaîne :
`ticket-planner` → `test-designer` → `test-developer` → `feature-developer` → `qa-tester` → `code-reviewer`
(retour au développeur si la QA ou la review demande des corrections). Les comptes rendus vont dans `docs/tickets/<ticket>/`.

Pour modifier une skill ou un rôle, éditer uniquement `.agents/`. Pour ajouter un rôle, créer `.agents/roles/<role>.md` et, pour Claude Code, son adaptateur `.claude/agents/<role>.md` (même `name` et `description`, plus `tools`).

## Travail à trois

- **Une branche par ticket** : `feat/ESIGN-12-validation-appel`, `fix/ESIGN-15-...`. Pas de commit direct sur `main`.
- **Pull request relue par un autre membre** avant fusion ; les tests doivent passer.
- Messages de commit : `feat(zone): ...`, `fix(zone): ...`, `test(zone): ...`, `docs: ...`.
- Pour limiter les conflits, chacun travaille sur une zone distincte, et les migrations sont créées une par une (prévenir l'équipe avant d'en ajouter une).

## Priorités jusqu'à jeudi

À faire dans cet ordre ; ne passer au niveau suivant que lorsque le précédent est démontrable.

1. **Socle** : migrations, modèles, seeds de démo, authentification, rôles et policies.
2. **Parcours cœur** : emploi du temps formateur → appel → validation → QR tournant → scan + vérifications → signature → suivi en direct → clôture.
3. **Admin minimal** : créer une séance, gérer utilisateurs, classes et inscriptions (le seed peut suffire au début).
4. **Bonus si le temps le permet** : historique apprenant, export PDF de la feuille d'émargement, lien magique (sinon mot de passe ; le lien ouvre une session), PWA installable.

Quand une demande sort de ces priorités, le signaler avant de la commencer.
