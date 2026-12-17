import type { HttpContext } from '@adonisjs/core/http'
import SeancePolicy from '#policies/seance_policy'
import RollCallService, { findSeanceWithRelations } from '#services/seance_live/roll_call_service'
import type { RollCall } from '#services/seance_live/roll_call_service'
import { toApiSeance } from '#services/seance_live/seance_json'
import { rollCallValidator } from '#validators/seance_live/roll_call_validator'

/**
 * Appel d'une séance : lecture, enregistrement des statuts, validation.
 */
export default class RollCallController {
  /**
   * GET /api/seances/:id/roll-call → 200 RollCall (lecture seule hors séance en cours).
   */
  async show({ params, bouncer }: HttpContext) {
    const seance = await findSeanceWithRelations(params.id)
    await bouncer.with(SeancePolicy).authorize('view', seance)

    const canAct = await bouncer.with(SeancePolicy).allows('act', seance)
    return toApiRollCall(await new RollCallService().getRollCall(seance, canAct))
  }

  /**
   * PUT /api/seances/:id/roll-call → 200 RollCall.
   */
  async update({ params, request, bouncer }: HttpContext) {
    const seance = await findSeanceWithRelations(params.id)
    await bouncer.with(SeancePolicy).authorize('act', seance)

    const { entries } = await request.validateUsing(rollCallValidator)
    return toApiRollCall(await new RollCallService().saveStatuses(seance.id, entries))
  }

  /**
   * POST /api/seances/:id/roll-call/validate → 200 RollCall.
   */
  async validate({ params, auth, bouncer }: HttpContext) {
    const seance = await findSeanceWithRelations(params.id)
    await bouncer.with(SeancePolicy).authorize('act', seance)

    return toApiRollCall(await new RollCallService().validate(seance.id, auth.getUserOrFail()))
  }
}

function toApiRollCall(rollCall: RollCall) {
  return { ...rollCall, seance: toApiSeance(rollCall.seance) }
}
