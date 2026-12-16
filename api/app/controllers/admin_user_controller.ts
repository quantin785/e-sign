import type { HttpContext } from '@adonisjs/core/http'
import User from '#models/user'
import AdminAccountService from '#services/admin_account_service'
import { adminUserCreateValidator, adminUserUpdateValidator } from '#validators/admin_account_validator'

/** Comptes admin. */
export default class AdminUserController {
  async index({ request, bouncer }: HttpContext) {
    await bouncer.with('main').authorize('isAdmin')
    const query = request.qs()
    const users = await AdminAccountService.listUsers({
      search: typeof query.search === 'string' ? query.search : undefined,
      role: query.role,
      isActive: typeof query.isActive === 'string' ? query.isActive === 'true' : undefined,
    })
    return { users: users.map((user) => user.toApiJson()) }
  }

  async store({ request, bouncer, response }: HttpContext) {
    await bouncer.with('main').authorize('isAdmin')
    const input = await request.validateUsing(adminUserCreateValidator)
    try {
      const user = await AdminAccountService.createUser(input)
      return response.created({ user: user.toApiJson() })
    } catch (error) {
      return response.unprocessableEntity({ message: error instanceof Error ? error.message : 'Création impossible.' })
    }
  }

  async update({ request, params, bouncer, response }: HttpContext) {
    await bouncer.with('main').authorize('isAdmin')
    const user = await User.findOrFail(params.id)
    const input = await request.validateUsing(adminUserUpdateValidator)
    try {
      const updatedUser = await AdminAccountService.updateUser(user, input)
      return { user: updatedUser.toApiJson() }
    } catch (error) {
      return response.unprocessableEntity({ message: error instanceof Error ? error.message : 'Modification impossible.' })
    }
  }

  async deactivate({ params, bouncer }: HttpContext) {
    await bouncer.with('main').authorize('isAdmin')
    const user = await User.findOrFail(params.id)
    const updatedUser = await AdminAccountService.deactivateUser(user)
    return { user: updatedUser.toApiJson() }
  }
}
