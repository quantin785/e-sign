import type { HttpContext } from '@adonisjs/core/http'
import Classroom from '#models/classroom'
import AdminAccountService from '#services/admin_account_service'
import { adminClassroomValidator } from '#validators/admin_account_validator'

/** Classes admin. */
export default class AdminClassroomController {
  async index({ request, bouncer }: HttpContext) {
    await bouncer.with('main').authorize('isAdmin')
    const query = request.qs()
    const isArchived = typeof query.isArchived === 'string' ? query.isArchived === 'true' : undefined
    const classrooms = await AdminAccountService.listClassrooms(isArchived)
    return { classrooms: classrooms.map((classroom) => classroom.serialize()) }
  }

  async store({ request, bouncer, response }: HttpContext) {
    await bouncer.with('main').authorize('isAdmin')
    const input = await request.validateUsing(adminClassroomValidator)
    try {
      const classroom = await AdminAccountService.createClassroom(input)
      return response.created({ classroom: classroom.serialize() })
    } catch (error) {
      return response.unprocessableEntity({ message: error instanceof Error ? error.message : 'Création impossible.' })
    }
  }

  async update({ request, params, bouncer, response }: HttpContext) {
    await bouncer.with('main').authorize('isAdmin')
    const classroom = await Classroom.findOrFail(params.id)
    const input = await request.validateUsing(adminClassroomValidator)
    try {
      const updatedClassroom = await AdminAccountService.updateClassroom(classroom, input)
      return { classroom: updatedClassroom.serialize() }
    } catch (error) {
      return response.unprocessableEntity({ message: error instanceof Error ? error.message : 'Modification impossible.' })
    }
  }

  async archive({ params, bouncer }: HttpContext) {
    await bouncer.with('main').authorize('isAdmin')
    const classroom = await Classroom.findOrFail(params.id)
    return { classroom: (await AdminAccountService.archiveClassroom(classroom)).serialize() }
  }
}
