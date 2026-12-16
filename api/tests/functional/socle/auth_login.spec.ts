import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory, FACTORY_PASSWORD } from '#database/factories/user_factory'
import {
  API_USER_KEYS,
  DISABLED_ACCOUNT,
  INVALID_CREDENTIALS,
  NOT_LOGGED_IN,
  postLogin,
} from './auth_requests.js'
import { SESSION_COOKIE, TestBrowser, findSetCookie } from './test_browser.js'

const STUDENT_EMAIL = 'apprenant@esign.test'

/**
 * Champs d'une erreur 422, triés : `[{ field, message }]` → `['email', ...]`.
 */
function errorFields(body: { errors: { field: string; message: string }[] }) {
  return [...new Set(body.errors.map((error) => error.field))].sort()
}

test.group('POST /api/auth/login', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  // Le limiteur en mémoire garde ses compteurs d'un test à l'autre.
  group.each.setup(() => limiter.clear())

  test('F1 — Connexion, contrat API : connexion valide → 200 { user } au format exact du contrat', async ({
    client,
    assert,
  }) => {
    const student = await UserFactory.merge({
      email: STUDENT_EMAIL,
      firstName: 'Léa',
      lastName: 'Durand',
    }).create()

    const response = await postLogin(client, STUDENT_EMAIL, FACTORY_PASSWORD)

    response.assertStatus(200)
    assert.deepEqual(Object.keys(response.body()), ['user'])
    assert.deepEqual(Object.keys(response.body().user).sort(), API_USER_KEYS)
    assert.deepEqual(response.body().user, {
      id: student.id,
      email: STUDENT_EMAIL,
      firstName: 'Léa',
      lastName: 'Durand',
      role: 'APPRENANT',
    })
    assert.exists(findSetCookie(response.headers()['set-cookie'], SESSION_COOKIE))
  })

  test('F2 — Connexion : l’e-mail est accepté quelle que soit la casse et avec des espaces autour', async ({
    client,
    assert,
  }) => {
    await UserFactory.merge({ email: STUDENT_EMAIL }).create()

    const response = await postLogin(client, '  APPRENANT@Esign.Test ', FACTORY_PASSWORD)

    response.assertStatus(200)
    assert.equal(response.body().user.email, STUDENT_EMAIL)
  })

  test('F3 — Sécurité, énumération des comptes : mauvais mot de passe et e-mail inconnu → même 401', async ({
    client,
  }) => {
    await UserFactory.merge({ email: STUDENT_EMAIL }).create()

    const wrongPassword = await postLogin(client, STUDENT_EMAIL, 'mauvais')
    const unknownEmail = await postLogin(client, 'inconnu@esign.test', FACTORY_PASSWORD)

    wrongPassword.assertStatus(401)
    wrongPassword.assertBody(INVALID_CREDENTIALS)
    unknownEmail.assertStatus(401)
    unknownEmail.assertBody(INVALID_CREDENTIALS)
  })

  test('F4 — R13 formateur / R7 apprenant : compte désactivé avec le bon mot de passe → 401 « désactivé » et aucune session ouverte', async ({
    assert,
  }) => {
    await UserFactory.apply('inactive').merge({ email: STUDENT_EMAIL }).create()
    const browser = new TestBrowser()

    const login = await browser.login(STUDENT_EMAIL, FACTORY_PASSWORD)
    const me = await browser.get('/api/me')

    assert.equal(login.status, 401)
    assert.deepEqual(login.body, DISABLED_ACCOUNT)
    assert.equal(me.status, 401)
    assert.deepEqual(me.body, NOT_LOGGED_IN)
  })

  test('F5 — Connexion, lien magique : compte sans mot de passe → 401, pas de 500', async ({
    client,
  }) => {
    const user = await UserFactory.merge({ email: STUDENT_EMAIL }).create()
    await db.from('users').where('id', user.id).update({ password_hash: null })

    const response = await postLogin(client, STUDENT_EMAIL, FACTORY_PASSWORD)

    response.assertStatus(401)
    response.assertBody(INVALID_CREDENTIALS)
  })

  test('F6 — Validation : corps invalide → 422 { errors: [{ field, message }] } en français', async ({
    client,
    assert,
  }) => {
    const emptyBody = await client.post('/api/auth/login').json({}).withCsrfToken()
    const invalidEmail = await client
      .post('/api/auth/login')
      .json({ email: 'pas-un-email', password: 'x' })
      .withCsrfToken()
    const missingPassword = await client
      .post('/api/auth/login')
      .json({ email: 'a@esign.test' })
      .withCsrfToken()

    emptyBody.assertStatus(422)
    invalidEmail.assertStatus(422)
    missingPassword.assertStatus(422)
    assert.deepEqual(errorFields(emptyBody.body()), ['email', 'password'])
    assert.deepEqual(errorFields(invalidEmail.body()), ['email'])
    assert.deepEqual(errorFields(missingPassword.body()), ['password'])

    const allErrors = [
      ...emptyBody.body().errors,
      ...invalidEmail.body().errors,
      ...missingPassword.body().errors,
    ]
    allErrors.forEach((error) => {
      assert.deepEqual(Object.keys(error).sort(), ['field', 'message'])
      assert.isNotEmpty(error.message)
      // Les messages anglais par défaut de VineJS contiennent « field » ou « must ».
      assert.notMatch(error.message, /field|must/i)
    })
  })
})
