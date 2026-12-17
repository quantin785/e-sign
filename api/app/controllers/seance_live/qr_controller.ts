import type { HttpContext } from '@adonisjs/core/http'
import SeancePolicy from '#policies/seance_policy'
import QrService from '#services/seance_live/qr_service'
import { findSeanceWithRelations } from '#services/seance_live/roll_call_service'

/**
 * QR tournant d'une séance : affichage (création unique) et code courant.
 * Les réponses sont des QrDisplay : jamais le modèle, qui contient le secret.
 */
export default class QrController {
  /**
   * POST /api/seances/:id/qr → 200 QrDisplay (même réponse si le QR existe déjà).
   */
  async store({ params, auth, bouncer }: HttpContext) {
    const seance = await findSeanceWithRelations(params.id)
    await bouncer.with(SeancePolicy).authorize('act', seance)

    return new QrService().createOrGet(seance.id, auth.getUserOrFail())
  }

  /**
   * GET /api/seances/:id/qr/current → 200 QrDisplay (n'écrit rien).
   */
  async current({ params, bouncer }: HttpContext) {
    const seance = await findSeanceWithRelations(params.id)
    await bouncer.with(SeancePolicy).authorize('act', seance)

    return new QrService().getCurrentCode(seance)
  }
}
