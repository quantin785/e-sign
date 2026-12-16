import { BasePolicy } from '@adonisjs/bouncer'
import type User from '#models/user'
import type Seance from '#models/seance'

/**
 * Droits sur une séance, partagés par les deux zones.
 * L'admin peut tout faire ; un formateur ne touche qu'à ses propres séances.
 */
export default class SeancePolicy extends BasePolicy {
  /**
   * Consulter la séance (y compris passée ou clôturée, en lecture seule).
   */
  view(user: User, seance: Seance) {
    if (user.role === 'ADMIN') return true
    return user.role === 'FORMATEUR' && seance.trainerId === user.id
  }

  /**
   * Agir sur la séance en cours : faire et valider l'appel, afficher le QR.
   * Le formateur n'agit que sur sa séance, pendant `isCurrent` (jusqu'à `ends_at`),
   * et jamais après la clôture.
   * Les corrections (ESIGN-09) et la clôture (ESIGN-10) définiront leur propre fenêtre :
   * elles restent permises après `ends_at`, jusqu'à la clôture automatique.
   */
  act(user: User, seance: Seance) {
    if (user.role === 'ADMIN') return true
    if (user.role !== 'FORMATEUR' || seance.trainerId !== user.id) return false
    if (seance.status === 'CLOSED') return false
    return seance.isCurrent()
  }
}
