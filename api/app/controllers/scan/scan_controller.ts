import type { HttpContext } from '@adonisjs/core/http'
import ScanService from '#services/scan/scan_service'
import { SIGN_TICKET_SESSION_KEY } from '#services/scan/sign_ticket'
import { toApiSeance } from '#services/seance_live/seance_json'
import { scanValidator, signValidator } from '#validators/scan/scan_validator'

/**
 * Scan du QR et signature de l'apprenant. Le ticket de signature est gardé dans la session.
 */
export default class ScanController {
  /**
   * POST /api/scan → 200 { seance, signTicketExpiresAt } et ticket placé en session.
   * Un nouveau scan réussi remplace le ticket précédent.
   */
  async scan({ request, auth, bouncer, session }: HttpContext) {
    await bouncer.authorize('isStudent')
    const { seanceId, code } = await request.validateUsing(scanValidator)

    const result = await new ScanService().scan(auth.getUserOrFail(), seanceId, code)
    session.put(SIGN_TICKET_SESSION_KEY, result.ticket)
    return { seance: toApiSeance(result.seance), signTicketExpiresAt: result.ticket.expiresAt }
  }

  /**
   * POST /api/seances/:id/sign → 200 { seance, emargement }.
   * Une erreur de validation (422) garde le ticket, pour corriger sans rescanner ;
   * un succès ou un refus métier le consomme.
   * Le ticket est aussi supprimé après une erreur 500 (choix volontaire) : en cas de doute,
   * l'apprenant rescanne plutôt que de réutiliser un ticket dont l'état est incertain.
   */
  async sign({ params, request, auth, bouncer, session }: HttpContext) {
    await bouncer.authorize('isStudent')
    const { signature } = await request.validateUsing(signValidator)
    const ticket = session.get(SIGN_TICKET_SESSION_KEY)
    const client = { ip: request.ip(), userAgent: request.header('user-agent') }

    try {
      const result = await new ScanService().sign(
        auth.getUserOrFail(),
        params.id,
        ticket,
        signature,
        client
      )
      return { seance: toApiSeance(result.seance), emargement: result.emargement.toApiJson() }
    } finally {
      session.forget(SIGN_TICKET_SESSION_KEY)
    }
  }
}
