import Emargement from '#models/emargement'
import type User from '#models/user'

/** Historique personnel de l'apprenant, limité à ses propres émargements. */
export default class StudentHistoryService {
  /** Charge les lignes de l'utilisateur connecté, triées par séance décroissante. */
  static async listForUser(user: User) {
    const emargements = await Emargement.query()
      .where('userId', user.id)
      .preload('seance')
      .preload('seance', (seanceQuery) => seanceQuery.preload('classroom'))

    return this.sortHistory(emargements.map((emargement) => this.formatHistoryItem(emargement)))
  }

  /** Transforme une ligne en données publiques minimales. */
  static formatHistoryItem(emargement: Emargement) {
    return {
      emargementId: emargement.id,
      seance: {
        id: emargement.seance.id,
        title: emargement.seance.title,
        startsAt: emargement.seance.startsAt.toISO(),
        endsAt: emargement.seance.endsAt.toISO(),
        status: emargement.seance.status,
      },
      status: emargement.status,
      finalStatus: emargement.seance.status === 'CLOSED' ? emargement.finalStatus : null,
      signedAt: emargement.signedAt?.toISO() ?? null,
    }
  }

  /** Trie l'historique du plus récent au plus ancien. */
  static sortHistory(history: ReturnType<typeof StudentHistoryService.formatHistoryItem>[]) {
    return history.sort((left, right) =>
      right.seance.startsAt.localeCompare(left.seance.startsAt)
    )
  }
}
