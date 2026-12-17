import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'

const StudentHistoryController = () => import('#controllers/student_history_controller')

router
  .group(() => {
    router.get('/me/emargements', [StudentHistoryController, 'index'])
  })
  .prefix('/api')
  .use(middleware.auth())
