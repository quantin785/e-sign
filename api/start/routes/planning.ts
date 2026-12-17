import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'

const PlanningController = () => import('#controllers/planning_controller')

router
  .group(() => {
    router.get('/planning/seances', [PlanningController, 'index'])
    router.get('/planning/seances/:id', [PlanningController, 'show'])
  })
  .prefix('/api')
  .use(middleware.auth())
