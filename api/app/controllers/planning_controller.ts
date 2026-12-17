import type { HttpContext } from '@adonisjs/core/http'
import Seance from '#models/seance'
import PlanningService from '#services/planning_service'
import { planningQueryValidator } from '#validators/planning_validator'

async function authorizePlanningAccess(bouncer: HttpContext['bouncer']) {
  if (await bouncer.allows('isAdmin')) return
  await bouncer.authorize('isTrainer')
}

/** Routes HTTP du planning, Zone B. */
export default class PlanningController {
  /** GET /api/planning/seances : liste selon auth.user. */
  async index({ auth, request, bouncer }: HttpContext) {
    await authorizePlanningAccess(bouncer)
    const user = auth.getUserOrFail()
    const query = await request.validateUsing(planningQueryValidator)

    const seances = await PlanningService.listForTrainer(user, query)
    const seanceList = seances.map((seance) => ({
      ...PlanningService.toApiJson(seance),
      canAct: PlanningService.canAct(seance),
    }))
    return { seances: seanceList }
  }

  /** GET /api/planning/seances/:id : détail autorisé par SeancePolicy.view. */
  async show({ params, bouncer }: HttpContext) {
    await authorizePlanningAccess(bouncer)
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
