/*
|--------------------------------------------------------------------------
| Transmit : flux SSE du suivi des signatures en direct (ESIGN-08)
|--------------------------------------------------------------------------
|
| Fichier chargé au démarrage (preloads de adonisrc.ts). Propriétaire : zone A.
|
| - Les 3 routes `/__transmit/*` passent par `middleware.auth()` : session valide obligatoire,
|   et le CSRF de Shield protège `subscribe` et `unsubscribe` (aucune exception).
| - Un canal sans règle `authorize` est PUBLIC pour tout utilisateur connecté : on ne publie donc
|   que sur `seanceChannel()`, dont l'accès est limité au formateur de la séance et à l'admin.
| - Risque accepté : Transmit vérifie les droits de celui qui demande l'abonnement, pas du
|   propriétaire du flux (`uid`). Il faudrait connaître l'uid, un UUID aléatoire jamais diffusé.
|
*/

import transmit from '@adonisjs/transmit/services/main'
import { middleware } from '#start/kernel'
import { canFollowSeance } from '#services/seance_live/seance_live_channel'

transmit.registerRoutes((route) => {
  route.use(middleware.auth())
})

transmit.authorize<{ id: string }>('seances/:id', (ctx, { id }) =>
  canFollowSeance(ctx.auth.user, id)
)
