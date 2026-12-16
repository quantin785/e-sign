import AppException from '#exceptions/app_exception'

/**
 * Le compte existe mais a été désactivé par l'administration (`is_active = false`).
 */
export default class DisabledAccountException extends AppException {
  static status = 401
  static message = "Ce compte est désactivé. Contactez l'administration."
}
