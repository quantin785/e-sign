import type { HttpContext } from '@adonisjs/core/http'
import SeancePolicy from '#policies/seance_policy'
import { findSeanceWithRelations } from '#services/seance_live/roll_call_service'
import { toApiSeance } from '#services/seance_live/seance_json'
import SeanceLiveService from '#services/seance_live/seance_live_service'

/**
 * État complet du suivi des signatures en direct.
 */
export default class SeanceLiveController {
  /**
   * GET /api/seances/:id/live → 200 { seance, students } (lisible aussi après la clôture).
   */
  async show({ params, bouncer }: HttpContext) {
    const seance = await findSeanceWithRelations(params.id)
    await bouncer.with(SeancePolicy).authorize('view', seance)

    const live = await new SeanceLiveService().getLiveState(seance)
    return { seance: toApiSeance(live.seance), students: live.students }
  }

  /**
   * GET /api/seances/:id/signatures/:studentId → 200 { signature } (data URL PNG) ou 404.
   */
  async signature({ params, bouncer }: HttpContext) {
    const seance = await findSeanceWithRelations(params.id)
    await bouncer.with(SeancePolicy).authorize('view', seance)

    const signature = await new SeanceLiveService().getSignature(seance, params.studentId)
    return { signature }
  }
}
