import { errors as authErrors } from '@adonisjs/auth'
import User from '#models/user'
import { loginThrottle } from '#start/limiter'
import InvalidCredentialsException from '#exceptions/invalid_credentials_exception'
import DisabledAccountException from '#exceptions/disabled_account_exception'

/**
 * Règles de la connexion par e-mail et mot de passe.
 */
export default class AuthService {
  /**
   * Vérifie l'e-mail et le mot de passe, puis que le compte est actif.
   *
   * @param email e-mail déjà normalisé par `loginValidator` (minuscules, sans espaces)
   * @param ip adresse du client : avec l'e-mail, elle forme la clé du limiteur
   * @throws ThrottleException (429) après 5 échecs en 1 minute pour ce couple e-mail + IP
   * @throws InvalidCredentialsException (401) si l'e-mail ou le mot de passe est faux
   * @throws DisabledAccountException (401) si le compte est désactivé
   */
  async attemptLogin(email: string, password: string, ip: string): Promise<User> {
    const [throttleError, user] = await loginThrottle.penalize(`login_${email}_${ip}`, () =>
      this.#verifyCredentials(email, password)
    )
    if (throttleError) throw throttleError

    // Le mot de passe est vérifié avant is_active : on ne révèle pas qu'un compte
    // existe à quelqu'un qui ne connaît pas son mot de passe.
    if (!user.isActive) throw new DisabledAccountException()

    return user
  }

  /**
   * Renvoie l'utilisateur si le mot de passe est bon. `verifyCredentials` prend
   * le même temps que l'e-mail existe ou non (pas de fuite par le temps de réponse).
   */
  async #verifyCredentials(email: string, password: string) {
    try {
      return await User.verifyCredentials(email, password)
    } catch (error) {
      if (error instanceof authErrors.E_INVALID_CREDENTIALS) throw new InvalidCredentialsException()
      throw error
    }
  }
}
