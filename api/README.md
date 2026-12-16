# API e-sign

API JSON AdonisJS v7 (Node.js 24, PostgreSQL). Authentification par session dans un cookie `httpOnly`, protection CSRF par Shield.

## Installation

```bash
nvm use            # Node 24 (.nvmrc)
npm install
cp .env.example .env    # puis remplir APP_KEY (node ace generate:key) et DB_*
node ace migration:run
node ace db:seed        # données de démo (développement uniquement)
node ace serve --hmr    # http://localhost:3333
```

Les tests utilisent une base **séparée** (ex. `emargement_test`) décrite dans `.env.test`, avec `SESSION_DRIVER=memory`. Créer la base une fois sur le serveur PostgreSQL : `createdb emargement_test` (ou `CREATE DATABASE emargement_test;`).

## Commandes

| Commande | Rôle |
|---|---|
| `node ace test` | tous les tests (migrations lancées puis annulées automatiquement) |
| `node ace test --files=tests/unit/socle/seance_model.spec.ts` | un seul fichier de test |
| `npm run lint` / `npm run typecheck` | ESLint + Prettier / TypeScript |
| `node ace migration:fresh --seed` | remet la base de **développement** à zéro avec les données de démo |

`node ace migration:run` réécrit `database/schema.ts` (classes dont héritent les modèles) ; les types des colonnes énumérées viennent de `database/schema_rules.ts`.

Le dossier `.adonisjs/` (index des contrôleurs, des policies, registre des routes) est **généré et jamais commité** (`.gitignore`) : il liste les fichiers des deux zones, le versionner créerait des conflits à chaque PR. `npm run typecheck` le régénère d'abord (`node ace codegen && tsc --noEmit`) ; `node ace test`, `node ace serve` et `node ace build` le régénèrent aussi. Un clone neuf n'a donc rien à générer à la main, mais il lui faut un fichier `.env` (copié de `.env.example`, avec une `APP_KEY`) : `node ace codegen` démarre l'application, qui valide ses variables d'environnement. `node ace build` (Dockerfile) n'en a pas besoin.

Attention : `migration:rollback` et `migration:reset` réécrivent aussi ce fichier à partir de la base, donc **vide** après un retour complet. Les modèles ne se chargent plus (même `node ace test` bloque) tant qu'on n'a pas relancé `node ace migration:run`. Pour vider une base, préférer `node ace migration:fresh`.

## Comptes de démo

Voir le [README racine](../README.md#comptes-de-démo). Mot de passe : `password`.

## Routes du socle

| Route | Réponse |
|---|---|
| `POST /api/auth/login` `{ email, password }` | `200 { user }` · `401 { message }` · `422 { errors }` · `429` (en-tête `Retry-After`) |
| `POST /api/auth/logout` | `204` |
| `GET /api/me` | `200 { user }` · `401 { message }` |
| `GET /api/health` | `200 { ok: true }` |

Toute écriture (POST, PUT, PATCH, DELETE) exige l'en-tête `X-XSRF-TOKEN`, copie du cookie `XSRF-TOKEN` posé par n'importe quelle réponse. À la déconnexion, l'identifiant de session change (l'ancienne session est supprimée côté serveur) mais le jeton CSRF reste valable : le front peut se reconnecter aussitôt.

## Démo avec curl

```bash
JAR=cookies.txt
curl -s -c $JAR http://localhost:3333/api/health                       # pose XSRF-TOKEN
XSRF=$(awk '$6=="XSRF-TOKEN"{print $7}' $JAR)
curl -s -b $JAR -c $JAR -H 'Content-Type: application/json' -H "X-XSRF-TOKEN: $XSRF" \
  -d '{"email":"formateur1@esign.test","password":"password"}' http://localhost:3333/api/auth/login
curl -s -b $JAR -c $JAR http://localhost:3333/api/me
XSRF=$(awk '$6=="XSRF-TOKEN"{print $7}' $JAR)
curl -s -i -b $JAR -c $JAR -H "X-XSRF-TOKEN: $XSRF" -X POST http://localhost:3333/api/auth/logout
```

## Où ajouter du code

Erreurs métier : créer une exception dans `app/exceptions/` qui hérite de `AppException` (`static status`, `static message` en français). Le gestionnaire d'erreurs renvoie ce message tel quel ; pour toute autre erreur, il renvoie un message français générique selon le statut, sans détail technique.

Réponses : `user.toApiJson()` et `emargement.toApiJson()` (format du contrat), jamais un modèle brut.

Routes de zone : `start/routes/*.ts` (déjà importés par `start/routes.ts`, à ne pas modifier). Chaque fichier explique le préfixe, le middleware `auth` et les droits à utiliser. Répartition des fichiers par zone : `plan.md`, section 3.1.

## Limite connue : IP du client derrière le proxy

`config/app.ts` fait confiance à l'en-tête `X-Forwarded-For` des requêtes venant d'une adresse privée (proxy Vite, reverse proxy, réseau Docker). Un client d'un réseau privé qui joint l'API directement (port 3333 publié, Wi-Fi du centre) peut donc choisir l'IP vue par l'API, et contourner le limiteur de connexion ou fausser l'`ip_address` d'une signature. En production, l'API ne doit être joignable que par un reverse proxy de confiance, sans port publié (ESIGN-18).
