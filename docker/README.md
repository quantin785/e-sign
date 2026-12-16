# Application d'émargement

Application web d'émargement par QR code : frontend React (servi par nginx), backend AdonisJS et base PostgreSQL, le tout lancé avec Docker Compose.

## Prérequis

- [Docker](https://docs.docker.com/get-docker/) et Docker Compose v2
- Port `80` libre sur la machine

## Structure

```text
.
├── backend/              # API AdonisJS (Dockerfile)
├── frontend/             # React + nginx (Dockerfile, nginx.conf)
├── docker-compose.yml
└── .env                  # variables d'environnement (non versionné)
```

## Lancement

1. Créer le fichier `.env` à la racine :

   ```env
   APP_KEY=remplace_par_une_cle_de_32_caracteres_minimum
   DB_USER=emargement
   DB_PASSWORD=change_me
   DB_DATABASE=emargement
   QR_ROTATION_SECONDS=30
   QR_EXTEND_MINUTES=15
   ```

   Pour générer une `APP_KEY` : `node ace generate:key` (depuis `backend/`).

2. Construire et démarrer les conteneurs :

   ```bash
   docker compose up --build
   ```

3. Ouvrir l'application : <http://localhost>

Les migrations de la base sont exécutées automatiquement au démarrage du backend.

## Commandes utiles

| Action | Commande |
| --- | --- |
| Démarrer en arrière-plan | `docker compose up -d --build` |
| Voir les logs | `docker compose logs -f` |
| Logs du backend seul | `docker compose logs -f backend` |
| Arrêter | `docker compose down` |
| Arrêter et supprimer la base | `docker compose down -v` |
| Reconstruire une seule image | `docker compose build backend` |

## Architecture

| Service | Rôle | Port |
| --- | --- | --- |
| `frontend` | nginx : sert le React et relaie `/api` vers le backend | 80 (exposé) |
| `backend` | API AdonisJS | 3333 (interne) |
| `db` | PostgreSQL 16 | 5432 (interne) |

Le frontend appelle l'API en chemin relatif (`/api/...`) : aucune URL `localhost:3333` ne doit être écrite en dur dans le code React.

## Dépannage

- **`npm ci` échoue au build** : vérifier que `package-lock.json` est présent dans `backend/` et `frontend/`.
- **Le backend ne démarre pas** : vérifier le `.env` (surtout `APP_KEY`) avec `docker compose logs backend`.
- **Le dossier de build du front est introuvable** : le Dockerfile copie `dist/` (Vite). Avec Create React App, remplacer par `build/`.
- **Problème de connexion (cookies)** : en HTTP, vérifier que l'option `secure` des cookies de session est désactivée côté Adonis.