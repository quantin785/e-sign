import AppException from '#exceptions/app_exception'

/**
 * Erreurs métier de l'appel. Leur message, en français, est renvoyé tel quel au client.
 */

/** L'appel a déjà été validé : on ne le modifie plus que par une correction. */
export class RollCallAlreadyValidatedException extends AppException {
  static status = 409
  static message = "L'appel est déjà validé. Pour changer un statut, faites une correction."
}

/** La séance est clôturée : plus d'appel possible, même pour un admin. */
export class SeanceClosedException extends AppException {
  static status = 409
  static message = 'La séance est clôturée.'
}

/** Un apprenant de la requête n'a pas d'inscription active dans la classe de la séance. */
export class StudentNotEnrolledException extends AppException {
  static status = 422
  static message = "Un des apprenants n'est pas inscrit dans la classe de cette séance."
}

/** Des inscrits n'ont pas de statut : l'appel ne peut pas être validé. */
export class IncompleteRollCallException extends AppException {
  static status = 422

  constructor(missingCount: number) {
    super(`Il manque le statut de ${missingCount} apprenant(s).`)
  }
}
