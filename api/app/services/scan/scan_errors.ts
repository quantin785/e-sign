import type { DateTime } from 'luxon'
import AppException from '#exceptions/app_exception'

/**
 * Erreurs métier du scan et de la signature (tableau des refus du plan ESIGN-07).
 * Leur message, en français, est renvoyé tel quel au client.
 */

/**
 * Refus 2 : code faux, expiré, QR absent ou séance inconnue.
 * Un seul message : on ne révèle pas quelles séances existent.
 */
export class QrInvalidException extends AppException {
  static status = 422
  static message = "Ce QR n'est plus valide. Rescannez le QR affiché au tableau."
}

/** Refus 3a : la séance est clôturée. */
export class ScanSeanceClosedException extends AppException {
  static status = 409
  static message = "Cette séance est clôturée : la signature n'est plus possible."
}

/** Refus 3b : appel non validé, ou séance terminée (après `ends_at`). */
export class SignatureNotOpenException extends AppException {
  static status = 409
  static message = "La signature n'est pas ouverte pour cette séance."
}

/** Refus 4 : pas d'inscription ACTIVE dans la classe de la séance. */
export class NotEnrolledException extends AppException {
  static status = 403
  static message =
    "Vous n'êtes pas inscrit dans la classe de cette séance. Contactez votre formateur."
}

/** Refus 5 : apprenant marqué Absent ou Excusé, ou absent de l'appel. */
export class NotMarkedPresentException extends AppException {
  static status = 403
  static message =
    "Votre formateur ne vous a pas marqué présent à l'appel. Votre tentative lui a été signalée."
}

/** Refus 6 : l'apprenant a déjà signé ; le message donne l'heure de Paris de sa signature. */
export class AlreadySignedException extends AppException {
  static status = 409

  constructor(signedAt: DateTime) {
    const parisTime = signedAt.setZone('Europe/Paris').toFormat('HH:mm')
    super(`Vous avez déjà signé cette séance à ${parisTime}.`)
  }
}

/** Signature sans ticket, ou avec le ticket d'un autre apprenant, d'une autre séance, expiré. */
export class SignTicketInvalidException extends AppException {
  static status = 403
  static message = 'Votre autorisation de signer a expiré. Rescannez le QR.'
}

/** La séance a été clôturée entre le scan et la signature (parcours 17). */
export class SeanceClosedDuringSignException extends AppException {
  static status = 409
  static message = "La séance a été clôturée. Votre signature n'a pas été enregistrée."
}
