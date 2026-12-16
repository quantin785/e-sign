import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'

const AdminSeanceController = () => import('#controllers/admin_seance_controller')
const AdminUserController = () => import('#controllers/admin_user_controller')
const AdminClassroomController = () => import('#controllers/admin_classroom_controller')
const AdminEnrollmentController = () => import('#controllers/admin_enrollment_controller')

router
  .group(() => {
    router.get('/admin/seances', [AdminSeanceController, 'index'])
    router.post('/admin/seances', [AdminSeanceController, 'store'])
    router.put('/admin/seances/:id', [AdminSeanceController, 'update'])
    router.delete('/admin/seances/:id', [AdminSeanceController, 'destroy'])

    router.get('/admin/users', [AdminUserController, 'index'])
    router.post('/admin/users', [AdminUserController, 'store'])
    router.put('/admin/users/:id', [AdminUserController, 'update'])
    router.patch('/admin/users/:id/deactivate', [AdminUserController, 'deactivate'])

    router.get('/admin/classrooms', [AdminClassroomController, 'index'])
    router.post('/admin/classrooms', [AdminClassroomController, 'store'])
    router.put('/admin/classrooms/:id', [AdminClassroomController, 'update'])
    router.patch('/admin/classrooms/:id/archive', [AdminClassroomController, 'archive'])

    router.get('/admin/classrooms/:classroomId/enrollments', [AdminEnrollmentController, 'index'])
    router.post('/admin/classrooms/:classroomId/enrollments', [AdminEnrollmentController, 'store'])
    router.patch('/admin/enrollments/:id', [AdminEnrollmentController, 'update'])
  })
  .prefix('/api')
  .use(middleware.auth())
