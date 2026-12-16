# e-sign

Application d'émargement pour un centre de formation : le formateur fait l'appel, affiche un QR code qui change toutes les 30 s, les apprenants le scannent avec leur téléphone et signent.

- `api/` : API JSON **AdonisJS v7** (Node 24, PostgreSQL)
- `front/` : application **React + Vite**
- `docker/2img/` : Docker Compose qui lance la base, l'API et le front

Ce guide explique comment installer le projet et le lancer en local.

## 1. Prérequis

| Outil | Version | Vérifier avec |
|---|---|---|
| Docker + Docker Compose v2 | récent | `docker compose version` |
| Node.js (pour les tests et le lint, hors Docker) | 24 (voir `.nvmrc`) | `node -v` |
| Git | | `git --version` |

Les ports **5173** (front), **3333** (API) et **5432** (PostgreSQL) doivent être libres.

Avec [nvm](https://github.com/nvm-sh/nvm), `nvm install && nvm use` à la racine installe et active la bonne version de Node.

## 2. Récupérer le projet

```bash
git clone <url-du-depot> e-sign
cd e-sign
```

## 3. Configurer l'environnement

```bash
cp docker/2img/.env.example docker/2img/.env.dev
openssl rand -base64 32        # affiche une clé aléatoire
```

Ouvrir `docker/2img/.env.dev` et coller la clé après `APP_KEY=`. Les autres valeurs conviennent pour le développement.

> `.env.dev` est ignoré par git : ne jamais le committer.

## 4. Lancer l'application

```bash
docker compose -f docker/2img/docker-compose.dev.yml --env-file docker/2img/.env.dev up --build
```

La première fois, la construction des images prend quelques minutes. Laisser ce terminal ouvert.

Dans un **second terminal**, créer les tables et les données de démo :

```bash
docker compose -f docker/2img/docker-compose.dev.yml --env-file docker/2img/.env.dev \
  exec backend node ace migration:fresh --seed
```

Puis ouvrir **http://localhost:5173**.

> Astuce : pour éviter de retaper la commande, créer un alias
> `alias dc='docker compose -f docker/2img/docker-compose.dev.yml --env-file docker/2img/.env.dev'`
> puis `dc up --build`, `dc exec backend node ace migration:fresh --seed`, `dc down`.

Vérifier que l'API répond : http://localhost:5173/api/health doit renvoyer `{"ok":true}`.

Arrêter : `Ctrl+C` puis `dc down` (ajouter `-v` pour effacer aussi la base).

## 5. Comptes de démo

Créés par le seed (environnement de développement uniquement).
Mot de passe de tous les comptes : **`password`**.

| Compte | Rôle | Remarque |
|---|---|---|
| `admin@esign.test` | ADMIN | |
| `formateur1@esign.test` | FORMATEUR (F1) | séance S1 en cours, S3 clôturée hier, S4 demain, S5 dans 7 jours |
| `formateur2@esign.test` | FORMATEUR (F2) | séance S2 en cours (classe C2) |
| `apprenant1@esign.test` à `apprenant6@esign.test` | APPRENANT | inscrits dans la classe C1 |
| `apprenant7@esign.test` | APPRENANT | compte désactivé, sorti de C1 : la connexion est refusée |

Les horaires des séances sont calculés à partir de l'heure du seed : S1 et S2 restent « en cours » environ 2 h. **Relancer le seed avant chaque démo.**

## 6. Lancer les tests

Les tests se lancent **sur votre machine**, pas dans les conteneurs.

### Front

```bash
cd front
npm install
npm run test     # tests Vitest
npm run lint
npm run build
```

### API

> ⚠️ Ne pas lancer `node ace test` dans le conteneur `backend` : il utiliserait la base de développement et l'effacerait.

Les tests de l'API utilisent une base séparée, `emargement_test`, dans le conteneur PostgreSQL (la pile Docker doit tourner).

1. Créer la base de test (une seule fois) :

   ```bash
   dc exec -T db createdb -U emargement emargement_test
   ```

2. Créer `api/.env.test` à partir du modèle :

   ```bash
   cp api/.env.example api/.env.test
   ```

   puis y mettre :

   ```
   NODE_ENV=test
   SESSION_DRIVER=memory
   DB_HOST=127.0.0.1
   DB_PORT=5432
   DB_USER=emargement
   DB_PASSWORD=<la valeur de DB_PASSWORD dans docker/2img/.env.dev>
   DB_DATABASE=emargement_test
   APP_KEY=<une clé générée avec openssl rand -base64 32>
   ```

3. Lancer :

   ```bash
   cd api
   npm install
   node ace test        # tous les tests (unitaires + fonctionnels)
   npm run lint
   ```

`npm run typecheck` a besoin d'un fichier `api/.env` : le créer de la même façon (`NODE_ENV=development`, `DB_DATABASE=emargement_dev`).

## 7. Problèmes fréquents

| Symptôme | Cause et solution |
|---|---|
| `port is already allocated` | Un autre programme utilise 5173, 3333 ou 5432 : l'arrêter, ou changer le port à gauche dans `docker/2img/docker-compose.dev.yml`. |
| L'API refuse de démarrer (`APP_KEY`) | `APP_KEY` est vide dans `docker/2img/.env.dev` : voir l'étape 3. |
| La connexion réussit mais on revient sur l'écran de connexion | En HTTP, le cookie de session doit avoir `SESSION_COOKIE_SECURE=false` (valeur par défaut de `.env.example`). |
| `relation "users" does not exist` | Les migrations n'ont pas été lancées : voir l'étape 4. |
| Aucune séance « en cours » | Le seed a plus de 2 h : le relancer. |
| Tester le scan avec un vrai téléphone | Ouvrir `http://<IP-locale-du-PC>:5173` depuis le téléphone, sur le même Wi-Fi. |

## 8. Organisation du dépôt

```
api/          API AdonisJS (controllers, services, policies, migrations, tests)
front/        SPA React (pages par rôle, client API, tests)
docker/2img/  Docker Compose de dev et de prod
doc/          règles métier, parcours, conventions, comptes rendus des tickets
maquette/     maquettes des écrans
plan.md       plan de développement et suivi des tickets
AGENTS.md     contexte du projet et règles pour les assistants IA
```

## 9. Pour aller plus loin

- [`api/README.md`](api/README.md) : commandes de l'API, routes, exemples `curl`
- [`front/README.md`](front/README.md) : commandes du front
- [`docker/README.md`](docker/README.md) : détails Docker, dépannage, production
- [`plan.md`](plan.md) : répartition des tickets et décisions
- [`doc/convention/`](doc/convention/) : conventions de l'équipe (nommage, commits, IA)
- [`AGENTS.md`](AGENTS.md) : architecture, règles métier à ne jamais casser

## 10. Travailler sur le projet

- Une branche par ticket, depuis `develop` : `feat/ESIGN-12-validation-appel`.
- Chaque ticket suit le workflow `/ticket-workflow` (plan → tests → dev → QA → review), comptes rendus dans `doc/tickets/<ticket>/`.
- Pull request relue par l'autre membre de l'équipe, tests verts avant fusion.
- Commits : `feat(ESIGN-XX): ...`, `fix(ESIGN-XX): ...`, `docs: ...`.
