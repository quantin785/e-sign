/*
|--------------------------------------------------------------------------
| Routes : scan du QR et signature
|--------------------------------------------------------------------------
|
| Propriétaire : zone A (plan.md, section 3.1). Fichier déjà importé par start/routes.ts.
|
| - `middleware.auth()` passe en premier : il refuse aussi un compte désactivé pendant sa session,
|   et les limiteurs comptent ensuite par utilisateur connecté.
| - Droits : ability isStudent dans le contrôleur.
| - L'utilisateur vient toujours de `auth.user`, jamais du corps de la requête.
| - Réponses : jamais un modèle brut (il contiendrait la signature, l'IP ou le user agent).
|
*/

import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'
import { scanThrottle, signThrottle } from '#start/limiter'

const ScanController = () => import('#controllers/scan/scan_controller')

router
  .group(() => {
    router.post('/scan', [ScanController, 'scan']).use(scanThrottle)
    router
      .post('/seances/:id/sign', [ScanController, 'sign'])
      .where('id', router.matchers.number())
      .use(signThrottle)
  })
  .prefix('/api')
  .use(middleware.auth())
