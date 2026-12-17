import type { HttpContext } from '@adonisjs/core/http'
import StudentHistoryService from '#services/student_history_service'

/** Historique personnel de l'apprenant. */
export default class StudentHistoryController {
  async index({ auth, bouncer }: HttpContext) {
    await bouncer.with('main').authorize('isStudent')
    const user = auth.getUserOrFail()
    const history = await StudentHistoryService.listForUser(user)
    return { history }
  }
}
