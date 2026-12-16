# Docker : environnement de développement e-sign

Trois services lancés avec Docker Compose : la base PostgreSQL (`db`), l'API AdonisJS (`backend`) et le front React servi par Vite (`frontend`).

## Prérequis

- Docker et Docker Compose v2.
- Ports libres : `5173` (front), `3333` (API), `5432` (PostgreSQL).

## Structure

```text
.
├── api/                         # code de l'API AdonisJS (+ api/.dockerignore)
├── front/                       # code du front React + Vite (+ front/.dockerignore, front/vite.config.ts)
└── docker/
    ├── README.md
    └── 2img/
        ├── docker-compose.dev.yml   # développement (rechargement à chaud)
        ├── docker-compose.prod.yml  # « prod » provisoire (vite preview), voir plus bas
        ├── .env.example             # modèle à copier en .env.dev (ignoré par git)
        ├── .env.prod.example        # modèle à copier en .env.prod (ignoré par git)
        ├── back/dockerfile          # image de l'API (node:24-alpine)
        └── front/dockerfile         # image du front (node:24-alpine)
```

## Lancer en développement

Première fois seulement : créer son `.env.dev` (jamais versionné) à partir du modèle, puis y renseigner `APP_KEY` (au moins 32 caractères aléatoires) :

```bash
cp docker/2img/.env.example docker/2img/.env.dev
node ace generate:key --show   # depuis api/ (affiche une clé sans rien modifier) ; sinon : openssl rand -base64 32
```

Puis, depuis la racine du dépôt :

```bash
docker compose -f docker/2img/docker-compose.dev.yml --env-file docker/2img/.env.dev up --build
```

Ou depuis `docker/2img/` :

```bash
docker compose -f docker-compose.dev.yml --env-file .env.dev up --build
```

Puis ouvrir <http://localhost:5173>. Le front relaie `/api` et `/__transmit` vers l'API (proxy de Vite, avec `X-Forwarded-For`) : front et API ont la même origine, le cookie de session suit tout seul.

Le code est monté dans les conteneurs : une modification dans `front/src` ou `api/` est prise en compte sans relancer. Les `node_modules` restent dans des volumes propres aux conteneurs (binaires Alpine, différents de ceux du Mac).

Tant que l'API (`api/`, ESIGN-01) n'existe pas, on peut lancer le front seul :

```bash
docker compose -f docker/2img/docker-compose.dev.yml --env-file docker/2img/.env.dev up --build --no-deps db frontend
```

## Commandes utiles

Les commandes ci-dessous se lancent depuis la racine ; l'alias `dc` remplace le début de commande (bash et zsh) :

```bash
alias dc='docker compose -f docker/2img/docker-compose.dev.yml --env-file docker/2img/.env.dev'
```

| Action | Commande |
| --- | --- |
| Remettre la base à zéro avec les données de démo | `dc exec backend node ace migration:fresh --seed` |
| Voir les logs | `dc logs -f` (ou `dc logs -f backend`) |
| Arrêter | `dc down` |
| Arrêter et supprimer la base | `dc down -v` |
| Reconstruire une image (après un `npm install`) | `dc build frontend` |

Les comptes de démo sont listés dans le `README.md` à la racine.

## Chemins relatifs : à savoir

- `context` et les volumes du compose sont relatifs au **dossier du fichier compose** (`docker/2img/`), même lancé depuis la racine avec `-f` : d'où `../../api` et `../../front`.
- `dockerfile` est relatif au **contexte** : d'où `../docker/2img/back/dockerfile`.
- `--env-file` est relatif au **dossier courant** : d'où les deux variantes de commande ci-dessus.
- Docker ne lit que le `.dockerignore` placé à la racine du contexte : `api/.dockerignore` et `front/.dockerignore`. Sans eux, les `node_modules` locaux seraient envoyés dans l'image.

Pour vérifier la configuration résolue : `docker compose -f docker/2img/docker-compose.dev.yml --env-file docker/2img/.env.dev config`.

## Variables d'environnement

Aucun fichier `.env.*` n'est versionné (convention 4.2) : seuls les modèles `.env.example` (dev) et `.env.prod.example` (prod) le sont, sans aucun secret, et tiennent à jour la liste des variables. Chacun crée son `.env.dev` à partir de `.env.example` ; une nouvelle variable s'ajoute d'abord dans les modèles. Points importants :

- `APP_KEY` est vide dans les modèles : l'API refuse de démarrer tant qu'aucune clé n'est générée. Les clés de dev et de prod sont différentes.
- `SESSION_DRIVER=database` : la session est stockée en base, pour pouvoir la détruire à la déconnexion.
- `SESSION_COOKIE_SECURE=false` en développement : le site est servi en HTTP, et un cookie `Secure` ne serait jamais renvoyé par le navigateur.

Pour la prod : copier `.env.prod.example` en `.env.prod` (ignoré par git) et remplacer **toutes** les valeurs (`APP_KEY` d'au moins 32 caractères aléatoires, `node ace generate:key --show` dans `api/`).

## Dépannage

- **La connexion échoue sans message ou le cookie de session n'est pas renvoyé** : vérifier que `SESSION_COOKIE_SECURE=false` en HTTP (téléphone sur `http://<ip>:5173`, Safari même en `localhost`).
- **`npm ci` échoue au build** : vérifier que `package-lock.json` est présent dans `api/` et `front/`.
- **Le backend ne démarre pas** : `dc logs backend` (souvent `APP_KEY` ou une variable manquante).
- **Port déjà utilisé** : arrêter l'autre service qui occupe `5173`, `3333` ou `5432`.

## Production

`docker-compose.prod.yml` sert le front avec `vite preview` : ce n'est pas une vraie mise en production. Le reverse proxy (nginx sur un seul domaine), HTTPS, HSTS et la CSP relèvent d'ESIGN-18. Seuls les chemins du compose de prod sont à jour :

```bash
docker compose -f docker/2img/docker-compose.prod.yml --env-file docker/2img/.env.prod up --build
```
