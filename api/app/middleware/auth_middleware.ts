import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import type { Authenticators } from '@adonisjs/auth/types'
import DisabledAccountException from '#exceptions/disabled_account_exception'

/**
 * Refuse la requête si l'utilisateur n'est pas connecté (401) ou si son compte
 * a été désactivé depuis sa connexion (401, et la session est fermée).
 */
export default class AuthMiddleware {
  async handle(
    ctx: HttpContext,
    next: NextFn,
    options: {
      guards?: (keyof Authenticators)[]
    } = {}
  ) {
    const user = await ctx.auth.authenticateUsing(options.guards)

    // Un compte désactivé ne peut plus agir, même avec une session encore ouverte.
    if (!user.isActive) {
      await ctx.auth.use('web').logout()
      throw new DisabledAccountException()
    }

    return next()
  }
}
