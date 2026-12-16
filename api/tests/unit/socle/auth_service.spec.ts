import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import AuthService from '#services/auth_service'
import { UserFactory, FACTORY_PASSWORD } from '#database/factories/user_factory'

/**
 * IP fixe : elle fait partie de la clé du limiteur (e-mail + IP).
 */
const IP = '127.0.0.1'

const INVALID_CREDENTIALS_MESSAGE = 'E-mail ou mot de passe incorrect.'
const DISABLED_ACCOUNT_MESSAGE = "Ce compte est désactivé. Contactez l'administration."

/**
 * Lance l'action et renvoie l'erreur levée, ou `null` si l'action a réussi.
 */
async function captureError(action: () => Promise<unknown>): Promise<any> {
  try {
    await action()
  } catch (error) {
    return error
  }
  return null
}

test.group('AuthService.attemptLogin', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  // Le limiteur en mémoire garde ses compteurs d'un test à l'autre.
  group.each.setup(() => limiter.clear())

  test('U5 — Connexion : bon e-mail et bon mot de passe → renvoie l’utilisateur', async ({
    assert,
  }) => {
    const user = await UserFactory.merge({ email: 'a@esign.test' }).create()

    const loggedUser = await new AuthService().attemptLogin('a@esign.test', FACTORY_PASSWORD, IP)

    assert.equal(loggedUser.id, user.id)
  })

  test('U6 — Sécurité, énumération des comptes : mauvais mot de passe → erreur « identifiants incorrects »', async ({
    assert,
  }) => {
    const user = await UserFactory.create()

    const error = await captureError(() =>
      new AuthService().attemptLogin(user.email, 'mauvais', IP)
    )

    assert.isNotNull(error)
    assert.equal(error.status, 401)
    assert.equal(error.message, INVALID_CREDENTIALS_MESSAGE)
  })

  test('U7 — Sécurité, énumération des comptes : e-mail inconnu → exactement la même erreur qu’en U6', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const authService = new AuthService()

    const wrongPasswordError = await captureError(() =>
      authService.attemptLogin(user.email, 'mauvais', IP)
    )
    const unknownEmailError = await captureError(() =>
      authService.attemptLogin('inconnu@esign.test', FACTORY_PASSWORD, IP)
    )

    // Même erreur dans les deux cas : on ne révèle pas quels comptes existent.
    assert.isNotNull(unknownEmailError)
    assert.equal(unknownEmailError.constructor, wrongPasswordError.constructor)
    assert.equal(unknownEmailError.status, 401)
    assert.equal(unknownEmailError.message, INVALID_CREDENTIALS_MESSAGE)
  })

  test('U8 — R13 formateur / R7 apprenant : compte désactivé avec le bon mot de passe → erreur « compte désactivé »', async ({
    assert,
  }) => {
    const user = await UserFactory.apply('inactive').create()

    const error = await captureError(() =>
      new AuthService().attemptLogin(user.email, FACTORY_PASSWORD, IP)
    )

    assert.isNotNull(error)
    assert.equal(error.status, 401)
    assert.equal(error.message, DISABLED_ACCOUNT_MESSAGE)
  })

  test('U9 — R13 formateur / R7 apprenant, énumération des comptes : compte désactivé avec un mauvais mot de passe → erreur « identifiants incorrects »', async ({
    assert,
  }) => {
    const user = await UserFactory.apply('inactive').create()

    const error = await captureError(() =>
      new AuthService().attemptLogin(user.email, 'mauvais', IP)
    )

    // Le mot de passe est vérifié avant is_active : le compte désactivé n'est pas révélé.
    assert.isNotNull(error)
    assert.equal(error.status, 401)
    assert.equal(error.message, INVALID_CREDENTIALS_MESSAGE)
  })

  test('U10 — Connexion, lien magique : compte sans mot de passe (lien magique) → erreur « identifiants incorrects », sans exception technique', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    await db.from('users').where('id', user.id).update({ password_hash: null })
    const authService = new AuthService()

    const errorWithPassword = await captureError(() =>
      authService.attemptLogin(user.email, FACTORY_PASSWORD, IP)
    )
    const errorWithEmptyPassword = await captureError(() =>
      authService.attemptLogin(user.email, '', IP)
    )

    assert.isNotNull(errorWithPassword)
    assert.equal(errorWithPassword.status, 401)
    assert.equal(errorWithPassword.message, INVALID_CREDENTIALS_MESSAGE)
    assert.isNotNull(errorWithEmptyPassword)
    assert.equal(errorWithEmptyPassword.status, 401)
    assert.equal(errorWithEmptyPassword.message, INVALID_CREDENTIALS_MESSAGE)
  })
})
