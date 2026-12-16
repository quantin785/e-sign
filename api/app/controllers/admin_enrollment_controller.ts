import type { HttpContext } from '@adonisjs/core/http'
import Enrollment from '#models/enrollment'
import AdminEnrollmentService from '#services/admin_enrollment_service'
import { adminEnrollmentValidator } from '#validators/admin_account_validator'

/** Inscriptions admin. */
export default class AdminEnrollmentController {
  async index({ params, bouncer }: HttpContext) {
    await bouncer.with('main').authorize('isAdmin')
    const enrollments = await Enrollment.query().where('classroomId', params.classroomId).preload('user')
    return {
      enrollments: enrollments.map((enrollment) => ({
        id: enrollment.id,
        status: enrollment.status,
        enrolledAt: enrollment.enrolledAt.toISO(),
        leftAt: enrollment.leftAt?.toISO() ?? null,
        user: {
          id: enrollment.user.id,
          firstName: enrollment.user.firstName,
          lastName: enrollment.user.lastName,
          email: enrollment.user.email,
          role: enrollment.user.role,
          isActive: enrollment.user.isActive,
        },
      })),
    }
  }

  async store({ params, request, bouncer, response }: HttpContext) {
    await bouncer.with('main').authorize('isAdmin')
    const input = await request.validateUsing(adminEnrollmentValidator)
    try {
      const enrollment = await AdminEnrollmentService.createEnrollment(input.userId, params.classroomId)
      await enrollment.load('user')
      return response.created({ enrollment: enrollment.serialize() })
    } catch (error) {
      return response.unprocessableEntity({ message: error instanceof Error ? error.message : 'Inscription impossible.' })
    }
  }

  async update({ params, request, bouncer, response }: HttpContext) {
    await bouncer.with('main').authorize('isAdmin')
    const enrollment = await Enrollment.findOrFail(params.id)
    const input = await request.validateUsing(adminEnrollmentValidator)

    if (input.status && input.status !== 'ACTIVE') {
      try {
        const updatedEnrollment = await AdminEnrollmentService.endEnrollment(enrollment, input.status)
        return { enrollment: updatedEnrollment.serialize() }
      } catch (error) {
        return response.unprocessableEntity({ message: error instanceof Error ? error.message : 'Modification impossible.' })
      }
    }

    try {
      await AdminEnrollmentService.reactivateEnrollment(enrollment)
      return response.unprocessableEntity({ message: 'Une inscription terminée ne peut pas être réactivée.' })
    } catch (error) {
      return response.unprocessableEntity({ message: error instanceof Error ? error.message : 'Modification impossible.' })
    }
  }
}
