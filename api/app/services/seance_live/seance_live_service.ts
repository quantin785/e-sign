import Emargement, { type AttendanceStatus, type SignatureMethod } from '#models/emargement'
import type Seance from '#models/seance'
import { activeEnrollments, compareByName } from '#services/seance_live/roll_call_service'

/** Une ligne du suivi : l'appel (`status`) et la signature (`signedAt`, `method`). */
export type LiveStudent = {
  id: number
  firstName: string
  lastName: string
  status: AttendanceStatus | null
  signedAt: string | null
  method: SignatureMethod | null
}

export type LiveState = { seance: Seance; students: LiveStudent[] }

/**
 * État complet du suivi en direct. Lecture seule : les droits sont vérifiés avant (SeancePolicy.view).
 */
export default class SeanceLiveService {
  /**
   * Inscrits actifs de la classe avec leur appel et leur signature, triés comme l'appel.
   * Sert au premier chargement et à chaque reconnexion du flux.
   */
  async getLiveState(seance: Seance): Promise<LiveState> {
    const enrollments = await activeEnrollments(seance).preload('user')
    const emargements = await Emargement.query().where('seanceId', seance.id)
    const emargementByStudentId = new Map(emargements.map((row) => [row.userId, row]))

    const students = enrollments
      .map(({ user }) => toLiveStudent(user, emargementByStudentId.get(user.id)))
      .sort(compareByName)
    return { seance, students }
  }

  /**
   * Image de la signature (data URL) d'un apprenant POUR CETTE SÉANCE.
   * Chargée à la demande : elle ne passe ni par `getLiveState` ni par le flux en direct.
   *
   * @throws E_ROW_NOT_FOUND (404) si l'apprenant n'a pas de ligne signée dans cette séance
   */
  async getSignature(seance: Seance, studentId: number): Promise<string> {
    const emargement = await Emargement.query()
      .where('seanceId', seance.id)
      .where('userId', studentId)
      .whereNotNull('signedAt')
      .whereNotNull('signature')
      .firstOrFail()
    return emargement.signature!
  }
}

/** Champ par champ : jamais la signature, l'IP, le user agent ni `final_status`. */
function toLiveStudent(
  user: { id: number; firstName: string; lastName: string },
  emargement: Emargement | undefined
): LiveStudent {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    status: emargement?.status ?? null,
    signedAt: emargement?.signedAt?.toUTC().toISO() ?? null,
    method: emargement?.method ?? null,
  }
}
