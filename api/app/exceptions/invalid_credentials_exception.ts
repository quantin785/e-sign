import AppException from '#exceptions/app_exception'

/**
 * Connexion refusée : e-mail inconnu, mauvais mot de passe ou compte sans mot de passe.
 * Même message dans tous les cas, pour ne pas révéler quels comptes existent.
 */
export default class InvalidCredentialsException extends AppException {
  static status = 401
  static message = 'E-mail ou mot de passe incorrect.'
}
