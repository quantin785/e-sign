# Plan de développement e-sign

Plan de travail de l'équipe (2 développeurs) jusqu'à la deadline du **jeudi 17 décembre 2026**.
Ce fichier sert au **suivi** : chacun met à jour **uniquement sa propre section** (tableau et journal), pour ne jamais créer de conflit sur ce fichier.

Sources : [`AGENTS.md`](AGENTS.md), [`convention-ia-1.md`](doc/convention/convention-ia-1.md), règles métier ([admin](doc/admin/regle/regles-metier.md), [formateur](doc/formateur/regle/regles-metier.md), [apprenant](doc/etudiant/regle/regles-metier.md)), parcours ([admin](doc/admin/parcours-utilisateur/parcours.md), [formateur](doc/formateur/parcours-utilisateur/parcours.md), [apprenant](doc/etudiant/parcours-utilisateur/parcours.md)).

> **IMPÉRATIF : passer impérativement par [`doc/convention/convention-ia-1.md`](doc/convention/convention-ia-1.md) avant toute action sur ce plan ou sur le projet.** Ces règles s'appliquent à tous les tickets, modifications, tests, revues et comptes rendus.

---

## 1. Principes

### Deux zones indépendantes

Le travail est coupé en **deux zones qui ne se touchent pas** : chaque développeur avance seul sur la sienne, sans attendre l'autre et sans modifier ses fichiers.

| | Zone | Contenu | Pourquoi ce développeur |
|---|---|---|---|
| **Dev A** : [NOM A], agent le plus puissant | **La séance en direct** | appel → QR tournant → scan et signature → suivi en direct → corrections → clôture | c'est le cœur du projet : sécurité, crypto, temps réel, règles à fort enjeu |
| **Dev B** : [NOM B] | **Consultation et gestion** | emploi du temps formateur, tout l'espace admin, historique apprenant, export, PWA, déploiement | périmètre clair : lectures, CRUD, écrans |

### Ce qui garantit l'indépendance

1. **Un seul point de départ commun : le socle (vague 0).** Les deux tickets du socle sont faits **en parallèle**, sans fichier en commun : A fait l'API, B fait le front. Ils se rejoignent grâce au **contrat fixé à l'avance** (section 4). C'est la seule étape où l'un attend l'autre, et seulement pour la démo de bout en bout de la connexion, pas pour coder.
2. **Le schéma complet est créé une fois pour toutes** dans le socle (ESIGN-01). **Plus aucune migration ensuite.** Si c'est vraiment indispensable : seul le propriétaire de la zone la crée, après avoir prévenu l'autre.
3. **Le seed contient tous les états utiles aux deux zones** (section 3.2). B n'attend pas qu'A ait codé la clôture pour développer la consultation admin : une séance déjà clôturée, avec ses signatures, ses corrections et ses statuts finaux, est dans le seed.
4. **Chaque fichier a un seul propriétaire** (section 3.1). Les fichiers partagés (`start/routes.ts`, `App.tsx`, `api/types.ts`) sont écrits **une fois dans le socle**, puis on n'y touche plus : chaque zone ajoute ses routes et ses types dans **ses propres fichiers**.
5. **Entre les deux zones, seul un lien relie les écrans** : la page de détail de séance (B) a un bouton vers `/formateur/seances/:id/appel` (A). L'URL est fixée dans le contrat. Tant que la page d'A n'existe pas, le lien mène sur une page vide, sans rien casser.

### Workflow et branches

- **Une feature = une tranche verticale** : back (route, service, policy, tests) **et** front (page, appel API) dans le même ticket, testable de bout en bout dès sa fusion. Seul le socle fait exception.
- **Workflow obligatoire** pour chaque ticket : `/ticket-workflow <prompt du ticket>` (skill [`ticket-workflow`](.agents/skills/ticket-workflow/SKILL.md)) :
  `ticket-planner → test-designer → test-developer → feature-developer → qa-tester → code-reviewer`.
  Les comptes rendus vont dans `doc/tickets/<ticket>/` : un dossier par ticket, donc aucun conflit.
- **Une branche par ticket** depuis `develop`, une PR relue par l'autre développeur, tests verts avant fusion. Avant d'ouvrir la PR : `git pull origin develop` sur sa branche. Comme les zones ne se touchent pas, la fusion ne doit rien donner à résoudre.

---

## 2. Suivi

Statuts : ⬜ à faire · 🟡 en cours · 🔵 PR ouverte · ✅ fusionné · ⏸️ reporté

### Dev A : [NOM A] (la séance en direct)

| Ordre | Ticket | Titre | Dépend de (zone A uniquement) | Statut | PR |
|---|---|---|---|---|---|
| 0 | ESIGN-01 | Socle API : schéma complet, modèles, seeds, connexion, policies | — | ✅ | #18 |
| 1 | ESIGN-05 | Appel et validation de l'appel | 01 | 🟡 | |
| 2 | ESIGN-06 | QR tournant (30 s) affiché après l'appel | 05 | 🟡 | |
| 3 | ESIGN-07 | Scan du QR, vérifications et signature | 06 | 🟡 | |
| 4 | ESIGN-08 | Suivi des signatures en direct (Transmit) | 07 | ⬜ | |
| 5 | ESIGN-09 | Corrections de statut et présence manuelle | 05 | ⬜ | |
| 6 | ESIGN-10 | Clôture manuelle et automatique, statut final | 07 | ⬜ | |
| bonus | ESIGN-17 | Connexion par lien magique | 01 | ⬜ | |

### Dev B : [NOM B] (consultation et gestion)

| Ordre | Ticket | Titre | Dépend de (zone B uniquement) | Statut | PR |
|---|---|---|---|---|---|
| 0 | ESIGN-02 | Socle front et Docker : SPA, client API, connexion, layouts | — | 🟡 | |
| 1 | ESIGN-04 | Emploi du temps formateur et détail de séance | 02 | ⬜ | |
| 2 | ESIGN-11 | Admin : créer et modifier les séances (chevauchement) | 02 | ⬜ | |
| 3 | ESIGN-12 | Admin : comptes, classes et inscriptions | 02 | ⬜ | |
| 4 | ESIGN-13 | Admin : consulter les signatures, corriger après clôture | 02 | ⬜ | |
| 5 | ESIGN-14 | Historique de l'apprenant | 02 | ⬜ | |
| bonus | ESIGN-15 | Export PDF de la feuille d'émargement | 13 | ⬜ | |
| bonus | ESIGN-16 | PWA installable (sans cache de `/api`) | 02 | ⬜ | |
| bonus | ESIGN-18 | Déploiement (reverse proxy, HTTPS, HSTS) | 02 | ⬜ | |

> Tous les tickets de B après le socle s'appuient sur l'API du socle (ESIGN-01) **et** sur le front du socle (ESIGN-02). Les deux sont fusionnés à la fin de la vague 0, puis plus aucun ticket ne dépend de l'autre développeur.

### Jalons

| Jalon | Contenu | Démo |
|---|---|---|
| **J1 : socle** | ESIGN-01 + ESIGN-02 | se connecter avec un compte du seed et arriver sur l'espace de son rôle |
| **J2 : MVP démontrable** | A : 05 → 08 et 10 · B : 04, 11 | parcours cœur complet sur la séance du seed : appel → QR → scan → signature → suivi en direct → clôture ; l'admin peut créer une séance |
| **J3 : complet** | A : 09 · B : 12, 13, 14 | corrections tracées, gestion admin, historique |
| **J4 : bonus** | dans l'ordre des tableaux | si le temps le permet |

> ⚠️ La deadline est demain. Si on manque de temps, **J2 est la priorité absolue** : on fige le reste et on soigne la démo et la justification des choix. Les tickets suivants passent en ⏸️ sans hésiter.

---

## 3. Règles anti-conflit

### 3.1 Propriété des fichiers

Chacun ne modifie **que** les fichiers de sa zone. Pour corriger quelque chose dans la zone de l'autre, on le lui demande.

| Fichiers | Propriétaire | Remarque |
|---|---|---|
| `api/database/migrations/*`, `api/app/models/*` | A (socle) | figés après ESIGN-01 |
| `api/database/seeders/*` | A (socle) | figés après ESIGN-01 ; si B a besoin d'une donnée en plus, il crée `api/database/seeders/zone_b_seeder.ts` |
| `api/start/routes.ts`, `api/start/kernel.ts`, `api/config/*` | A (socle) | `routes.ts` importe déjà tous les fichiers de routes ci-dessous ; plus modifié ensuite |
| `api/app/policies/*` de base, `api/app/controllers/auth*`, `api/app/services/auth*` | A (socle) | `Seance.isCurrent(now)` (séance en cours, marge de 15 min) est défini dans le modèle par le socle, pour les deux zones |
| `api/start/routes/seance_live.ts`, `api/start/routes/scan.ts` | **A** | appel, QR, corrections, clôture, scan, signature |
| `api/app/{controllers,services,validators,policies}/seance_live/*`, `.../scan/*` | **A** | |
| `api/start/transmit.ts`, `api/commands/*` | **A** | canaux temps réel, commande de clôture automatique |
| `api/tests/{unit,functional}/seance_live/*`, `.../scan/*` | **A** | |
| `api/start/routes/planning.ts`, `api/start/routes/admin.ts`, `api/start/routes/student.ts` | **B** | emploi du temps, admin, historique |
| `api/app/{controllers,services,validators,policies}/{planning,admin,student}/*` | **B** | |
| `api/tests/{unit,functional}/{planning,admin,student}/*` | **B** | |
| `front/` socle : `App.tsx`, `main.tsx`, `vite.config.ts`, `api/client.ts`, `api/types.ts`, `auth/*`, `components/ui/*`, `utils/*`, `index.css` | B (socle) | figés après ESIGN-02 (sauf `vite.config.ts` pour la PWA, ticket de B) |
| `front/src/routes/seanceLive.tsx`, `front/src/api/seanceLive.ts`, `front/src/api/scan.ts`, `front/src/pages/formateur/seance/*`, `front/src/pages/apprenant/scan/*`, `front/src/hooks/{useRotatingQr,useSeanceLive}.ts`, `front/src/components/seance/*` | **A** | |
| `front/src/routes/{planning,admin,student}.tsx`, `front/src/api/{planning,admin,student}.ts`, `front/src/pages/formateur/planning/*`, `front/src/pages/admin/*`, `front/src/pages/apprenant/historique/*`, `front/src/components/admin/*` | **B** | |
| `docker/2img/*` (compose, Dockerfiles, `.env.*`), `api/.dockerignore`, `front/.dockerignore`, `.gitignore` racine | B (socle) | décision D7 |
| `doc/tickets/<ticket>/` | propriétaire du ticket | |
| `plan.md` | chacun **sa** section | sections 2 et 7 découpées par développeur |
| `AGENTS.md`, `doc/` | les deux | modification seulement par une petite PR dédiée, annoncée à l'autre |

Le socle prépare ces fichiers **vides** (`start/routes/*.ts`, `front/src/routes/*.tsx`), déjà importés par `start/routes.ts` et `App.tsx`. Chacun les remplit ensuite sans toucher au fichier qui les importe.

> **Écart avec AGENTS.md** : `front/src/api/types.ts` ne contient que les types communs (`User`, `Seance`, `Emargement`, énumérations), écrits dans le socle. Les types propres à un domaine sont déclarés dans le fichier de ce domaine (`api/seanceLive.ts`, `api/admin.ts`…). À reporter dans AGENTS.md après validation.

### 3.2 Seed : tous les états dont chaque zone a besoin

Les séances sont **calculées par rapport à l'heure du seed**, pour que la démo marche à toute heure. `node ace migration:fresh --seed` remet tout à zéro avant une démo.

| Donnée | Pour | Utilité |
|---|---|---|
| 1 admin, 2 formateurs (F1, F2), 7 apprenants dont 1 désactivé | A et B | connexion, refus d'un compte désactivé |
| Classe C1 (6 inscrits `ACTIVE`, 1 `LEFT`), classe C2, une classe archivée | A et B | inscription active, gestion admin |
| **S1** : F1, C1, **en cours** (début il y a 10 min), `PLANNED`, appel non fait | A | séance de la démo du parcours cœur |
| **S2** : F2, C2, en cours | A et B | un formateur ne voit ni n'agit sur la séance d'un autre (403) |
| **S3** : F1, C1, passée, `CLOSED`, émargements couvrant **les 6 lignes du tableau du statut final**, dont une présence manuelle et une correction tracée | B | consultation admin, correction après clôture, historique apprenant, export PDF |
| **S4** : F1, C1, demain ; **S5** : F1, la semaine prochaine | B | emploi du temps (à venir, lecture seule), test de chevauchement |

Les apprenants, formateurs et l'admin ont tous un mot de passe connu (ex. `password`), indiqué dans le README.

---

## 4. Contrat d'API

Le **contrat** est ce qui permet de travailler en parallèle sans s'attendre. Toutes les routes sont préfixées `/api`. Les écritures se font en `POST`/`PUT`/`PATCH`/`DELETE` avec le CSRF de Shield. Le `ticket-planner` de chaque ticket précise les formats de sa zone, **sans changer les routes de l'autre zone**.

### Socle : à respecter à l'identique par A (API) et B (front)

| Route | Corps | Réponse |
|---|---|---|
| `POST /auth/login` | `{ email, password }` | `200 { user }` · `401 { message }` · `429` après trop d'essais |
| `POST /auth/logout` | — | `204` |
| `GET /me` | — | `200 { user }` · `401` si pas de session |
| `GET /health` | — | `200 { ok: true }` |

```ts
// Types communs (front/src/api/types.ts)
type Role = 'ADMIN' | 'FORMATEUR' | 'APPRENANT'
type User = { id: number; email: string; firstName: string; lastName: string; role: Role }
type SeanceStatus = 'PLANNED' | 'OPEN' | 'CLOSED'
type AttendanceStatus = 'PRESENT' | 'LATE' | 'ABSENT' | 'EXCUSED'
type Seance = { id: number; title: string; startsAt: string; endsAt: string; location: string;
                status: SeanceStatus; classroom: { id: number; name: string };
                trainer: { id: number; firstName: string; lastName: string };
                rollCallValidatedAt: string | null; closedAt: string | null }
type Emargement = { id: number; student: { id: number; firstName: string; lastName: string };
                    status: AttendanceStatus; finalStatus: AttendanceStatus | null;
                    signedAt: string | null; method: 'QR' | 'MANUAL' | null; manualReason: string | null }
// Erreurs : { message: string } ; erreurs de validation : { errors: [{ field, message }] }
```

### Zone A : la séance en direct

| Ticket | Route | Rôle |
|---|---|---|
| 05 | `GET /seances/:id/roll-call` (lecture de l'appel, ajoutée par ESIGN-05), `PUT /seances/:id/roll-call`, `POST /seances/:id/roll-call/validate`, `GET /seances/:id/live` (état complet du suivi, ajouté par ESIGN-08), `GET /seances/:id/signatures/:studentId` (image de la signature `{ signature }` en data URL PNG, 404 si non signé dans cette séance, ajouté par ESIGN-08) | formateur de la séance, admin |
| 06 | `POST /seances/:id/qr`, `GET /seances/:id/qr/current` | formateur de la séance, admin |
| 07 | `POST /scan` (code → ticket de signature), `POST /seances/:id/sign` | apprenant |
| 08 | canal Transmit `seances/:id` | formateur de la séance, admin |
| 09 | `PATCH /emargements/:id/status`, `POST /seances/:id/manual-presence` | formateur de la séance, admin |
| 10 | `POST /seances/:id/close` | formateur de la séance, admin |

Pages front de A : `/formateur/seances/:id/appel`, `/formateur/seances/:id/qr`, `/formateur/seances/:id/suivi`, `/scan`.

### Zone B : consultation et gestion

| Ticket | Route | Rôle |
|---|---|---|
| 04 | `GET /planning/seances?from=&to=`, `GET /planning/seances/:id` (avec inscrits et émargements) | formateur (ses séances), admin |
| 11 | `GET/POST/PUT/DELETE /admin/seances` | admin |
| 12 | `/admin/users`, `/admin/classrooms`, `/admin/classrooms/:id/enrollments` | admin |
| 13 | `GET /admin/trainers`, `GET /admin/trainers/:id/classrooms`, `GET /admin/classrooms/:id/seances`, `GET /admin/seances/:id/emargements`, `PATCH /admin/emargements/:id/final-status` | admin |
| 14 | `GET /me/emargements` | apprenant |
| 15 | `GET /admin/seances/:id/export.pdf` | admin |

Pages front de B : `/formateur` (emploi du temps), `/formateur/seances/:id` (détail, avec le bouton « Faire l'appel » vers la page de A), `/admin/*`, `/apprenant/historique`.

---

## 5. Décisions

D1 à D6 sont **validées par l'équipe** (16/12/2026). Elles touchent le schéma ou le contrat d'API.

| # | Question | Proposition |
|---|---|---|
| D1 | Les corrections doivent être tracées (qui, quand, avant/après), mais le modèle n'a pas de table pour l'historique. | Ajouter `EmargementCorrection` : `id, emargement_id → Emargement, field (status\|final_status), old_value, new_value, reason, changed_by → User, created_at`. A y écrit les corrections de `status` (ESIGN-09), B celles de `final_status` (ESIGN-13), chacun avec **son propre service**. |
| D2 | Quand une séance passe-t-elle `OPEN` ? | Au premier enregistrement de l'appel sur la séance en cours. Elle passe `CLOSED` à la clôture. |
| D3 | Le code du QR change toutes les 30 s, mais l'apprenant peut mettre plus d'une minute à se connecter puis à signer. | Le scan vérifie le code et place dans la session un **ticket de signature** pour cette séance, valable 5 min. La signature exige ce ticket, pas le code. Si le code a expiré pendant la connexion, l'apprenant rescanne (message clair). |
| D4 | Clôture automatique (R10 formateur) : quel mécanisme ? | Une commande `node ace seances:auto-close` lancée chaque minute (cron du conteneur), **et** une vérification au moment où la séance est lue dans la zone A. La démo ne dépend pas du cron. |
| D5 | Format de la signature | Tracé exporté en PNG (data URL) depuis un `<canvas>`, taille limitée (ex. 100 Ko) par le validateur VineJS. |
| D6 | Fichiers partagés | Découpage décrit en section 3.1. |
| D7 | Docker | On garde `docker/2img/` : les deux compose pointent vers `../../api` et `../../front`. `api/.dockerignore`, `front/.dockerignore` et le `.gitignore` racine appartiennent à B. |
| D8 | Version de Node | **Node 24 partout** : `node:24-alpine`, `.nvmrc`, `engines`. À installer en local (nvm). |
| D9 | `QR_EXTEND_MINUTES` | Ignorée pour l'instant (optionnelle, non utilisée par le socle) : sens à demander au coéquipier qui l'a ajoutée. |

### Hors périmètre (contradictions ou trop coûteux pour jeudi)

| Source | Parcours | Décision |
|---|---|---|
| Parcours formateur 2b | « Créer une séance » depuis l'espace formateur | ❌ Contredit R3 admin : seul l'admin crée les séances. Le message « Aucune séance planifiée » suffit. |
| Parcours formateur 4e | Un QR par groupe | ❌ Contredit « un seul QR par séance ». |
| Parcours formateur 1d | Changement de mot de passe obligatoire au premier accès | ⏸️ Remplacé par le lien magique (ESIGN-17) si le temps le permet. |
| Parcours apprenant 12, 13 | Signature enregistrée hors ligne, puis synchronisée | ❌ L'heure de signature doit être celle du serveur, et le service worker ne met jamais `/api` en cache. Afficher « Connexion impossible, réessayez ». |
| Parcours admin 2c, 4e, 10a, 10b, 10d, 10e | Matières, recherche globale, statistiques, notifications, journal des consultations | ⏸️ Après jeudi. |
| Parcours formateur 7a | Deux formateurs sur la même séance | ❌ Une séance a un seul `trainer_id`. L'admin peut agir sur toutes les séances (R1 admin). |

---

## 6. Détail des tickets

### Maquettes par ticket

Les maquettes sont dans [`maquette/`](maquette/). Chaque ticket front doit respecter exactement l'image.

| Maquette | Ticket | Zone |
|---|---|---|
| `0. Connexion desktop · formateur et admin`, `1.1 Apprenant · connexion` | ESIGN-02 | socle |
| `2.1 Formateur · emploi du temps` | ESIGN-04 | B |
| `2.2 Formateur · faire l'appel` | ESIGN-05 | A |
| `2.3 Formateur · QR au tableau et signatures` | ESIGN-06, ESIGN-08 | A |
| `1.2 Apprenant · signer sa présence`, `1.4 Apprenant · erreurs de scan` | ESIGN-07 | A |
| `2.4 Formateur · corriger une présence` | ESIGN-09 | A |
| `3.1 Admin · planning des séances`, `3.2 Admin · créer une séance` | ESIGN-11 | B |
| `3.3 Admin · utilisateurs`, `3.4 Admin · classe et inscriptions` | ESIGN-12 | B |
| `3.5 Admin · formateurs`, `3.6 Admin · profil formateur`, `3.7 Admin · signatures de la séance` | ESIGN-13 | B |
| `1.3 Apprenant · confirmation et historique`, `3.8 Admin · fiche apprenant` | ESIGN-14 (et ESIGN-07 pour la confirmation) | B |


Pour chaque ticket : la branche, le **prompt à donner à `/ticket-workflow`**, les règles couvertes et la démo de bout en bout qui le valide. Chaque prompt rappelle la zone de fichiers à respecter.

### Socle (en parallèle)

#### ESIGN-01 : Socle API (Dev A)
- **Branche** : `feat/ESIGN-01-socle-api`
- **Prompt** : `/ticket-workflow ESIGN-01 Socle API selon plan.md (sections 3 et 4) : initialiser api/ en AdonisJS v7 API JSON, PostgreSQL, guard session (cookie httpOnly, Secure, SameSite=Lax, durée 1 jour, identifiant régénéré à la connexion), Shield CSRF. Toutes les migrations et modèles du schéma de AGENTS.md, avec final_status et la table EmargementCorrection (D1), plus Seance.isCurrent(now). Seed de la section 3.2. Routes du socle (POST /api/auth/login, POST /api/auth/logout, GET /api/me, GET /api/health) avec limitation des tentatives de connexion et refus d'un compte désactivé. Policies de base par rôle. Fichiers de routes vides par zone (start/routes/seance_live.ts, scan.ts, planning.ts, admin.ts, student.ts) importés par start/routes.ts.`
- **Règles** : AGENTS.md (modèle de données, sessions, CSRF) ; R13 formateur, R7 apprenant, R1 admin.
- **Démo** : `node ace migration:fresh --seed` ; `curl` sur `/api/auth/login` puis `/api/me` renvoie l'utilisateur ; un test `loginAs(apprenant)` sur une route admin renvoie 403.

#### ESIGN-02 : Socle front et Docker (Dev B)
- **Branche** : `feat/ESIGN-02-socle-front`
- **Prompt** : `/ticket-workflow ESIGN-02 Socle front selon plan.md (sections 3 et 4) : initialiser front/ en React + Vite + React Router ; proxy Vite /api et /__transmit vers Adonis ; api/client.ts (fetch avec credentials, en-tête X-XSRF-TOKEN lu dans le cookie, redirection vers /login sur 401 en gardant l'URL de retour) ; api/types.ts avec les types communs du contrat ; page de connexion, AuthContext (GET /api/me), RequireRole, redirection vers l'espace du rôle ou l'URL de retour ; layouts par rôle repris des maquettes ; fichiers de routes vides par zone (routes/seanceLive.tsx, planning.tsx, admin.tsx, student.tsx) importés par App.tsx ; utils de dates en français (Europe/Paris) ; docker-compose (postgres, api, front). Tant que l'API du socle n'est pas fusionnée, tester avec des réponses simulées conformes au contrat.`
- **Règles** : AGENTS.md (pas de `dangerouslySetInnerHTML`, peu de dépendances, aucune règle métier dans le front) ; parcours 1a à 1c (admin, formateur), 8 (apprenant).
- **Démo** (une fois ESIGN-01 fusionné) : `docker compose up`, connexion avec chaque rôle du seed, arrivée sur l'espace du rôle ; un apprenant qui tape une URL admin voit « Accès refusé ».

### Zone A : la séance en direct (Dev A)

#### ESIGN-05 : Appel
- **Branche** : `feat/ESIGN-05-appel`
- **Prompt** : `/ticket-workflow ESIGN-05 Zone A (voir plan.md, section 3.1). Appel sur la séance en cours (page /formateur/seances/:id/appel) : le formateur marque chaque inscrit ACTIVE Présent, Retard, Absent ou Excusé (crée les lignes Emargement), puis valide l'appel. Validation refusée si un inscrit n'a pas de statut, possible une seule fois (roll_call_validated_at), uniquement sur SA séance en cours. La séance passe OPEN (D2). Écran simple et rapide, avec confirmation.`
- **Règles** : R1, R2, R7 formateur ; parcours formateur 3a, 3b.
- **Démo** : ouvrir directement `/formateur/seances/<S1>/appel`, faire l'appel ; valider avec un statut manquant est refusé ; une seconde validation est refusée ; F2 reçoit 403 sur S1.

#### ESIGN-06 : QR tournant
- **Branche** : `feat/ESIGN-06-qr-tournant`
- **Prompt** : `/ticket-workflow ESIGN-06 Zone A (voir plan.md, section 3.1). QR tournant : après validation de l'appel uniquement, le formateur crée le QR de sa séance en cours (un seul par séance, secret aléatoire stocké côté serveur). Le code affiché est dérivé du secret et de la fenêtre de 30 s (HMAC) ; le serveur accepte le code courant et le précédent. Le QR encode l'URL /scan?seance=<id>&code=<code>. Front : page /formateur/seances/:id/qr en plein écran pour le projecteur, rafraîchie toutes les 30 s (hook useRotatingQr), avec compte à rebours.`
- **Règles** : R3 formateur ; parcours formateur 4a, 4c, 4d.
- **Démo** : avant validation de l'appel, pas de QR (refus de l'API) ; après, le QR change toutes les 30 s ; un code de plus de 60 s est refusé par le service.

#### ESIGN-07 : Scan et signature
- **Branche** : `feat/ESIGN-07-scan-signature`
- **Prompt** : `/ticket-workflow ESIGN-07 Zone A (voir plan.md, section 3.1). Scan et signature de l'apprenant : page /scan ouverte par l'appareil photo ; si pas connecté, connexion puis retour au scan. POST /api/scan vérifie dans l'ordre : session valide, QR valide et non expiré (courant ou précédent), séance ouverte et appel validé, inscription ACTIVE, apprenant marqué Présent ou Retard, pas encore signé ; puis délivre un ticket de signature en session (D3). Écran de signature sur canvas, POST /api/seances/:id/sign avec heure serveur, IP, user agent, method QR. user_id toujours issu de auth.user. Limiter : 5 scans par minute et par utilisateur. Chaque refus a un message clair et est enregistré pour être signalé au formateur.`
- **Règles** : parcours principal étape 5 (AGENTS.md) ; R1, R3, R4, R5, R8, R9 apprenant ; parcours apprenant 1 à 8, 10, 14, 15, 17.
- **Points d'attention** : double clic (une seule signature, contrainte `UNIQUE`), tracé vide refusé, taille de l'image limitée (D5), séance clôturée pendant la signature.
- **Ticket de signature et téléphone partagé** : le logout (ESIGN-01) régénère l'identifiant de session mais garde les données hors authentification. Le `signTicket` doit donc contenir l'id de l'utilisateur et être vérifié contre `auth.user` à la signature ; sinon le compte suivant connecté sur le même téléphone pourrait l'utiliser.
- **Démo** : depuis un téléphone (ou un 2ᵉ navigateur), scanner le QR projeté, se connecter, signer ; rescanner affiche « Vous avez déjà signé » avec l'heure ; un apprenant marqué Absent est refusé.

#### ESIGN-08 : Suivi en direct
- **Branche** : `feat/ESIGN-08-suivi-direct`
- **Prompt** : `/ticket-workflow ESIGN-08 Zone A (voir plan.md, section 3.1). Suivi en direct avec Transmit : à chaque signature, refus de scan, correction ou présence manuelle, publier un événement sur le canal seances/:id ; autoriser l'abonnement uniquement au formateur de la séance et à l'admin (via la session). Front : page /formateur/seances/:id/suivi, hook useSeanceLive qui met à jour la liste sans recharger et affiche les refus (ex. apprenant marqué absent qui a scanné) ; à la reconnexion, recharger l'état complet.`
- **Règles** : R4 formateur ; parcours formateur 6d, 6f, 6g.
- **Démo** : QR projeté et page de suivi ouverte ; une signature sur le téléphone apparaît en direct ; un apprenant ou F2 ne peut pas s'abonner au canal de S1.

#### ESIGN-09 : Corrections et présence manuelle
- **Branche** : `feat/ESIGN-09-corrections`
- **Prompt** : `/ticket-workflow ESIGN-09 Zone A (voir plan.md, section 3.1). Corrections du formateur sur sa séance en cours non clôturée, depuis la page de suivi : changer le statut d'appel d'un apprenant avec motif obligatoire, tracé dans EmargementCorrection (field = status, qui, quand, avant, après) ; bouton de secours « présence manuelle » (method MANUAL, manual_reason obligatoire, entered_by = auth.user, heure serveur) pour un inscrit qui ne peut pas scanner.`
- **Règles** : R5, R8, R9 formateur ; parcours formateur 3d, 6d.
- **Démo** : repasser un absent en Retard avec un motif, puis il peut signer ; une correction sans motif est refusée ; l'historique des corrections est visible sur la ligne.

#### ESIGN-10 : Clôture et statut final
- **Branche** : `feat/ESIGN-10-cloture`
- **Prompt** : `/ticket-workflow ESIGN-10 Zone A (voir plan.md, section 3.1). Clôture de la séance : manuelle par le formateur depuis la page de suivi (double confirmation, avertissement « X présents n'ont pas signé : ils seront comptés absents »), et automatique après ends_at + 30 min (D4). Effets : status CLOSED, closed_at, QR refusé, calcul de final_status selon le tableau des règles formateur (status de l'appel inchangé). Ensuite, plus aucune modification par le formateur. Récapitulatif après clôture.`
- **Règles** : étape 7 du parcours (AGENTS.md), R10 formateur, R5 apprenant ; parcours formateur 5a à 5d.
- **Démo** : clôturer S1, le présent qui n'a pas signé apparaît en Absent au statut final ; un scan après clôture est refusé ; une correction par le formateur est refusée.

#### ESIGN-17 (bonus) : Lien magique
- **Branche** : `feat/ESIGN-17-lien-magique`
- **Prompt** : `/ticket-workflow ESIGN-17 Connexion par lien magique envoyé par mail : lien à usage unique, courte durée, qui ouvre une session ; le mot de passe reste possible. Fichiers d'authentification du socle (zone A).`
- **Règles** : parcours formateur 1d.

### Zone B : consultation et gestion (Dev B)

#### ESIGN-04 : Emploi du temps formateur
- **Branche** : `feat/ESIGN-04-emploi-du-temps`
- **Prompt** : `/ticket-workflow ESIGN-04 Zone B (voir plan.md, section 3.1). Emploi du temps du formateur (page /formateur) : liste de SES séances (aujourd'hui, à venir, passées) ; seule la séance en cours (Seance.isCurrent) est sélectionnable, les autres sont en lecture seule. Détail d'une séance (page /formateur/seances/:id) : classe, horaire, salle, inscrits ACTIVE et, si l'appel est fait, leurs émargements. Sur la séance en cours, bouton « Faire l'appel » vers /formateur/seances/:id/appel (page de la zone A, simple lien).`
- **Règles** : R1, R2, R11, R12 formateur ; parcours formateur 2a, 2c, 2d, 2e.
- **Démo** : F1 voit S1 mise en avant, S3 en lecture seule, S4 et S5 à venir, et ne voit pas S2 ; ouvrir le détail de S2 renvoie 403.

#### ESIGN-11 : Planning admin
- **Branche** : `feat/ESIGN-11-admin-seances`
- **Prompt** : `/ticket-workflow ESIGN-11 Zone B (voir plan.md, section 3.1). Admin : créer, modifier et supprimer une séance (classe, formateur, titre, horaires, salle). Vérifier : formateur de rôle FORMATEUR et actif, classe non archivée, fin après début, pas de chevauchement avec une autre séance du formateur. Suppression interdite si la séance est OPEN ou CLOSED. Liste des séances filtrable par date, classe, formateur et statut.`
- **Règles** : R3 admin ; parcours admin 4a à 4g.
- **Démo** : l'admin crée une séance ; une séance de F1 qui chevauche S4 est refusée avec un message clair ; supprimer S3 est refusé.

#### ESIGN-12 : Comptes, classes et inscriptions
- **Branche** : `feat/ESIGN-12-admin-comptes-classes`
- **Prompt** : `/ticket-workflow ESIGN-12 Zone B (voir plan.md, section 3.1). Admin : créer, modifier et désactiver un compte (jamais de suppression), créer et archiver une classe, inscrire un apprenant dans une classe (une seule fois) et terminer une inscription (LEFT ou DONE avec left_at). Listes avec recherche par nom et filtre par classe.`
- **Règles** : R2 admin ; parcours admin 6a à 6e, 7a.
- **Démo** : créer un apprenant et l'inscrire dans C1 ; le désactiver : il ne peut plus se connecter.

#### ESIGN-13 : Consultation admin et correction après clôture
- **Branche** : `feat/ESIGN-13-admin-signatures`
- **Prompt** : `/ticket-workflow ESIGN-13 Zone B (voir plan.md, section 3.1). Admin : naviguer formateur → classes → séances → signatures (statut de l'appel, signature, heure, méthode, motif, statut final, non-signataires mis en évidence, tracé consultable, historique des corrections). Seul l'admin corrige final_status après clôture, avec motif obligatoire, tracé dans EmargementCorrection (field = final_status) par un service propre à la zone B. Développer sur la séance clôturée S3 du seed.`
- **Règles** : R4, R5, R6 admin ; parcours admin 1, 3a, 3b, 5a à 5g, 8a, 8b, 8d.
- **Démo** : retrouver S3 et corriger un statut final avec un motif ; un formateur qui tente la même chose reçoit 403.

#### ESIGN-14 : Historique de l'apprenant
- **Branche** : `feat/ESIGN-14-historique-apprenant`
- **Prompt** : `/ticket-workflow ESIGN-14 Zone B (voir plan.md, section 3.1). Historique de l'apprenant (page /apprenant/historique) : ses séances, statut final (ou « en cours » si la séance n'est pas clôturée), heure de signature ; uniquement ses propres données (user_id issu de auth.user).`
- **Règles** : R6 apprenant.
- **Démo** : un apprenant de C1 voit S3 avec son statut final ; il ne peut voir aucune donnée d'un autre apprenant.

#### Bonus de la zone B

| Ticket | Branche | Prompt (résumé) | Règles |
|---|---|---|---|
| ESIGN-15 | `feat/ESIGN-15-export-pdf` | Export PDF de la feuille d'émargement d'une séance clôturée (statuts finaux, signatures, corrections), depuis la consultation admin. | parcours admin 5e |
| ESIGN-16 | `feat/ESIGN-16-pwa` | PWA installable : manifest, service worker qui ne met jamais en cache `/api` ni `/__transmit`. | AGENTS.md (PWA) |
| ESIGN-18 | `feat/ESIGN-18-deploiement` | Déploiement : reverse proxy sur un seul domaine (`/` front, `/api` et `/__transmit` API), HTTPS, HSTS, CSP stricte, hébergement en Europe. | AGENTS.md (stack) |

---

## 7. Définition de « terminé » pour un ticket

- [ ] les six étapes du workflow sont passées, avec les fichiers de `doc/tickets/<ticket>/` (plan, tests, QA ✅, review ✅) ;
- [ ] seuls des fichiers de **sa zone** ont été modifiés (`git diff --stat develop` à vérifier avant la PR) ;
- [ ] API : `node ace test`, `npm run lint` et `npm run typecheck` passent ;
- [ ] front : `npm run lint` et `npm run build` passent ;
- [ ] la **démo de bout en bout** du ticket fonctionne sur les données du seed ;
- [ ] PR vers `develop` relue et approuvée par l'autre développeur ;
- [ ] la ligne du ticket est mise à jour dans **sa** section de ce `plan.md` (statut ✅, lien de PR).

---

## 8. Journal

Chacun écrit **uniquement dans sa section** (décision, blocage, changement de plan). Les décisions communes vont dans la section 5 par une PR dédiée.

### Journal de Dev A

| Date | Événement |
|---|---|
| 2026-12-16 | Création du plan. Décisions D1 à D6 à valider avant le socle. |
| 2026-12-16 | ESIGN-01 développé (QA ✅, review ✅). Schéma figé : 8 tables + `sessions`, avec `roll_call_validated_by` et `closed_by` sur les séances. |
| 2026-12-16 | `SeancePolicy.act` couvre l'appel et le QR de la séance en cours (jusqu'à `ends_at`) : ESIGN-09 (corrections) et ESIGN-10 (clôture) définiront leur propre fenêtre, jusqu'à la clôture automatique. |
| 2026-12-17 | ESIGN-05 développé (QA ✅, review ✅). Route `GET /api/seances/:id/roll-call` ajoutée au contrat. Test socle U33 assoupli (vérifie la présence des routes du socle, plus l'égalité exacte) : B doit faire `git merge develop` sinon ses tests échouent. Styles de la zone A dans `front/src/components/seance/seance.css`. 19 tests en double retirés. |
| 2026-12-17 | ESIGN-06 développé (QA ✅, review 🔁 puis corrigée). QR : secret serveur, code HMAC par fenêtre de 30 s, code courant et précédent acceptés (un code vit donc 60 s), `QrService.verifyCode` prêt pour ESIGN-07. `expires_at = ends_at` : si ESIGN-11 permet de modifier `ends_at`, le QR ne suit pas (à traiter dans ESIGN-07). Page d'appel alignée sur la maquette 2.2. Dépendances front ajoutées par `chore/dependances-zone-a`. |
| 2026-12-17 | ESIGN-07 développé (review ✅). `POST /api/scan` (6 vérifications dans l'ordre, ticket de signature en session 5 min) puis `POST /api/seances/:id/sign` (re-vérification sous verrou). Refus 3 à 5 signalés au formateur via `reportScanRefusal` (journal applicatif, Transmit en ESIGN-08). Limiteurs : 5 scans et 10 signatures par minute et par apprenant (`start/limiter.ts`). **ESIGN-10 doit clôturer via `lockSeance`** pour ne pas croiser une signature en cours. **À signaler à B (ESIGN-11)** : reculer `ends_at` ne prolonge pas le QR (`qr.expires_at` reste la borne), avancer `ends_at` ferme bien le scan. |
| 2026-12-17 | ESIGN-08 développé (QA 🔁 puis corrigée, review ✅). Routes `GET /api/seances/:id/live` et `GET /api/seances/:id/signatures/:studentId` ajoutées au contrat. `start/transmit.ts` ajouté aux `preloads` de `adonisrc.ts` (socle de A, une ligne) : routes `/__transmit/*` derrière `auth`, canal `seances/:id` autorisé par `SeancePolicy.view`. Publication toujours APRÈS le commit (`publishSignature`, `publishScanRefusal`), erreur de diffusion journalisée sans faire échouer la signature. **ESIGN-09** : appeler `publishSignature` pour la présence manuelle et ajouter `STATUS_CHANGED` à `SeanceLiveEvent`. **ESIGN-10** : publier `SEANCE_CLOSED`, ajouter le bouton « Clôturer » sur `/suivi`. Ne jamais publier sur un autre canal que `seanceChannel()`. À voir pour ESIGN-18 : ping Transmit de 30 s, pas de gzip sur `text/event-stream`. |
| 2026-12-16 | Décisions à reprendre : les refus de scan ne sont pas historisés en base (ESIGN-07/08 : événement temps réel seulement) ; ESIGN-17 (lien magique) n'a pas de table pour ses jetons. |
| 2026-12-16 | `Emargement.toApiJson()` exige `preload('student')`. La déconnexion dépend de la clé interne `csrf-secret` de Shield (test F23). |

### Journal de Dev B

| Date | Événement |
|---|---|
| 2026-12-16 | ESIGN-02 développé (tests Vitest au vert, lint et build OK). Maquettes consultées (connexion desktop et mobile, en-têtes formateur, admin, apprenant) : thème repris dans `index.css`. Linter : oxlint conservé, règle `react/no-danger` en erreur (au lieu d'ESLint `no-restricted-syntax`). Docker vérifié avec `up --no-deps db frontend` ; démo de bout en bout à faire après la fusion d'ESIGN-01. |
