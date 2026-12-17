import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'

const AdminSeanceController = () => import('#controllers/admin_seance_controller')

router
  .group(() => {
    router.get('/admin/seance-options', [AdminSeanceController, 'options'])
    router.get('/admin/seances', [AdminSeanceController, 'index'])
    router.get('/admin/seances/:id', [AdminSeanceController, 'show'])
    router.post('/admin/seances', [AdminSeanceController, 'store'])
    router.put('/admin/seances/:id', [AdminSeanceController, 'update'])
    router.delete('/admin/seances/:id', [AdminSeanceController, 'destroy'])
  })
  .prefix('/api')
  .use(middleware.auth())
