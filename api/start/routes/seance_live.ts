/*
|--------------------------------------------------------------------------
| Routes : séance en direct (appel, QR, corrections, clôture)
|--------------------------------------------------------------------------
|
| Propriétaire : zone A (plan.md, section 3.1). Fichier déjà importé par start/routes.ts.
|
| - `middleware.auth()` est obligatoire : il refuse aussi un compte désactivé pendant sa session.
| - Droits : SeancePolicy dans les contrôleurs (jamais seulement l'interface).
| - L'utilisateur vient toujours de `auth.user`, jamais du corps de la requête.
| - Réponses : jamais un modèle brut (il contiendrait la signature, l'IP ou le user agent).
|
*/

import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'

const RollCallController = () => import('#controllers/seance_live/roll_call_controller')
const QrController = () => import('#controllers/seance_live/qr_controller')
const SeanceLiveController = () => import('#controllers/seance_live/seance_live_controller')

router
  .group(() => {
    router.get('/seances/:id/roll-call', [RollCallController, 'show'])
    router.put('/seances/:id/roll-call', [RollCallController, 'update'])
    router.post('/seances/:id/roll-call/validate', [RollCallController, 'validate'])
    router.post('/seances/:id/qr', [QrController, 'store'])
    router.get('/seances/:id/qr/current', [QrController, 'current'])
    router.get('/seances/:id/live', [SeanceLiveController, 'show'])
    router
      .get('/seances/:id/signatures/:studentId', [SeanceLiveController, 'signature'])
      .where('studentId', router.matchers.number())
  })
  .prefix('/api')
  .where('id', router.matchers.number())
  .use(middleware.auth())
