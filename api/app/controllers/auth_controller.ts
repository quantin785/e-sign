import type { HttpContext } from '@adonisjs/core/http'
import AuthService from '#services/auth_service'
import { loginValidator } from '#validators/auth_validator'

/**
 * Clé sous laquelle Shield range le secret CSRF dans la session.
 */
const CSRF_SECRET_SESSION_KEY = 'csrf-secret'

/**
 * Connexion, déconnexion et utilisateur courant (session dans un cookie httpOnly).
 */
export default class AuthController {
  /**
   * POST /api/auth/login → 200 { user }.
   * `login` régénère l'identifiant de session (protection contre la fixation de session).
   */
  async login({ request, auth }: HttpContext) {
    const { email, password } = await request.validateUsing(loginValidator)
    const user = await new AuthService().attemptLogin(email, password, request.ip())

    await auth.use('web').login(user)

    return { user: user.toApiJson() }
  }

  /**
   * POST /api/auth/logout → 204, même sans session.
   * `logout` oublie l'utilisateur, puis la session est vidée (rien ne passe au compte
   * suivant, ex. un ticket de signature) et son identifiant change : l'ancienne session
   * est supprimée côté serveur et l'ancien cookie ne donne plus accès.
   * Seul le secret CSRF est gardé, pour que le front puisse se reconnecter tout de suite
   * avec le cookie XSRF-TOKEN qu'il a déjà.
   */
  async logout({ auth, session, response }: HttpContext) {
    await auth.use('web').logout()
    const csrfSecret = session.get(CSRF_SECRET_SESSION_KEY)
    session.clear()
    session.put(CSRF_SECRET_SESSION_KEY, csrfSecret)
    session.regenerate()

    return response.noContent()
  }

  /**
   * GET /api/me → 200 { user } : l'utilisateur de la session, jamais celui de la requête.
   */
  async me({ auth }: HttpContext) {
    return { user: auth.getUserOrFail().toApiJson() }
  }
}
