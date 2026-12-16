# Front e-sign

SPA React + Vite + React Router (TypeScript). Elle ne contient aucune règle métier : elle appelle l'API (`/api`, même origine) et affiche ses réponses.

```bash
nvm use            # Node 24 (.nvmrc à la racine du dépôt)
npm install
npm run dev        # http://localhost:5173, /api et /__transmit relayés vers VITE_PROXY_TARGET (défaut http://localhost:3333)
npm run test       # Vitest + jsdom + Testing Library
npm run lint       # oxlint (dangerouslySetInnerHTML interdit)
npm run build
```

Organisation : voir `AGENTS.md` (section « Organisation du code ») et `plan.md` (3.1, propriété des fichiers).
Les pages de chaque zone s'ajoutent dans `src/routes/*.tsx`, sans modifier `src/App.tsx`.
Avec Docker : voir `docker/README.md`.
