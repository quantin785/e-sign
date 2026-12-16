/*
|--------------------------------------------------------------------------
| Routes file
|--------------------------------------------------------------------------
|
| Routes du socle, toutes préfixées par /api (contrat : plan.md, section 4).
| Les routes de chaque zone sont dans start/routes/*.ts, déjà importés en bas
| de ce fichier : ce fichier n'est plus modifié après ESIGN-01.
|
*/

import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'

const AuthController = () => import('#controllers/auth_controller')
const HealthController = () => import('#controllers/health_controller')

router
  .group(() => {
    router.post('/auth/login', [AuthController, 'login'])
    router.post('/auth/logout', [AuthController, 'logout'])
    router.get('/me', [AuthController, 'me']).use(middleware.auth())
    router.get('/health', [HealthController, 'check'])
  })
  .prefix('/api')

// Zone A : la séance en direct
import '#start/routes/seance_live'
import '#start/routes/scan'

// Zone B : consultation et gestion
import '#start/routes/planning'
import '#start/routes/admin'
import '#start/routes/student'
