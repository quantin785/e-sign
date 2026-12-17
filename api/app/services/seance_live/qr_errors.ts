import AppException from '#exceptions/app_exception'

/**
 * Erreurs métier du QR tournant. Leur message, en français, est renvoyé tel quel au client.
 * Une séance clôturée lève SeanceClosedException (roll_call_errors.ts), comme pour l'appel.
 */

/** Le QR n'est affiché qu'après la validation de l'appel. */
export class RollCallNotValidatedException extends AppException {
  static status = 409
  static message = "Validez l'appel avant d'afficher le QR."
}

/** On demande le code courant alors que le QR n'a jamais été affiché (pas de POST). */
export class QrNotCreatedException extends AppException {
  static status = 404
  static message = "Le QR de cette séance n'a pas encore été affiché."
}

/** La séance est terminée (après `ends_at`) : plus aucun code n'est délivré. */
export class QrExpiredException extends AppException {
  static status = 409
  static message = "La séance est terminée : le QR n'est plus valide."
}
