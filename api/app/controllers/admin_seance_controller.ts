import type { HttpContext } from '@adonisjs/core/http'
import Seance from '#models/seance'
import AdminSeanceService from '#services/admin_seance_service'
import { adminSeanceQueryValidator, adminSeanceValidator } from '#validators/admin_seance_validator'

/** Contrôleur court du planning admin ESIGN-11. */
export default class AdminSeanceController {
  async index({ request, bouncer }: HttpContext) {
    await bouncer.with('main').authorize('isAdmin')
    const filters = await request.validateUsing(adminSeanceQueryValidator)
    const seances = await AdminSeanceService.list(filters)
    return { seances: seances.map((seance) => AdminSeanceService.toApiJson(seance)) }
  }

  async store({ request, bouncer, response }: HttpContext) {
    await bouncer.with('main').authorize('isAdmin')
    const input = await request.validateUsing(adminSeanceValidator)

    try {
      const data = await AdminSeanceService.validateCreate(input)
      await AdminSeanceService.validateNoOverlap(input.trainerId, data.startsAt, data.endsAt)
      const seance = await Seance.create({
        title: data.title,
        classroomId: data.classroomId,
        trainerId: data.trainerId,
        startsAt: data.startsAt,
        endsAt: data.endsAt,
        location: data.location,
      })
      await seance.load('classroom')
      await seance.load('trainer')
      return response.created({ seance: AdminSeanceService.toApiJson(seance) })
    } catch (error) {
      return response.unprocessableEntity({ message: error instanceof Error ? error.message : 'Données de séance invalides.' })
    }
  }

  async update({ request, params, bouncer, response }: HttpContext) {
    await bouncer.with('main').authorize('isAdmin')
    const seance = await Seance.findOrFail(params.id)
    await seance.load('classroom')
    await seance.load('trainer')
    const input = await request.validateUsing(adminSeanceValidator)

    try {
      const data = await AdminSeanceService.validateUpdate(seance, input)
      seance.merge({
        title: data.title,
        classroomId: data.classroomId,
        trainerId: data.trainerId,
        startsAt: data.startsAt,
        endsAt: data.endsAt,
        location: data.location,
      })
      await seance.save()
      await seance.load('classroom')
      await seance.load('trainer')
      return { seance: AdminSeanceService.toApiJson(seance) }
    } catch (error) {
      return response.unprocessableEntity({ message: error instanceof Error ? error.message : 'Données de séance invalides.' })
    }
  }

  async destroy({ params, bouncer, response }: HttpContext) {
    await bouncer.with('main').authorize('isAdmin')
    const seance = await Seance.findOrFail(params.id)

    try {
      AdminSeanceService.validateDelete(seance)
      await seance.delete()
      return response.noContent()
    } catch (error) {
      return response.unprocessableEntity({ message: error instanceof Error ? error.message : 'Suppression impossible.' })
    }
  }
}
