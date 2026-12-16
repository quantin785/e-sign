import type { HttpContext } from '@adonisjs/core/http'
import Seance from '#models/seance'
import PlanningService from '#services/planning_service'
import { planningQueryValidator } from '#validators/planning_validator'

/** Routes HTTP du planning, Zone B. */
export default class PlanningController {
  /** GET /api/planning/seances : liste selon auth.user. */
  async index({ auth, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const query = await request.validateUsing(planningQueryValidator)

    try {
      const seances = await PlanningService.listForTrainer(user, query)
      const seanceList = seances.map((seance) => PlanningService.toApiJson(seance))
      return { seances: seanceList }
    } catch {
      return response.unprocessableEntity({ message: 'Période invalide.' })
    }
  }

  /** GET /api/planning/seances/:id : détail autorisé par SeancePolicy.view. */
  async show({ auth, params, bouncer }: HttpContext) {
    const seance = await Seance.findOrFail(params.id)
    await bouncer.with('SeancePolicy').authorize('view', seance)

    const detail = await PlanningService.getDetail(seance)
    return {
      seance: PlanningService.toApiJson(detail.seance),
      enrollments: detail.enrollments,
      canAct: PlanningService.canAct(detail.seance),
    }
  }
}
