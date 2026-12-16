import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory, FACTORY_PASSWORD } from '#database/factories/user_factory'
import { API_USER_KEYS, DISABLED_ACCOUNT, NOT_LOGGED_IN } from './auth_requests.js'
import { TestBrowser } from './test_browser.js'

test.group('GET /api/me', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('F12 — user_id issu de auth.user : GET /api/me connecté renvoie l’utilisateur de la session, et lui seul', async ({
    client,
    assert,
  }) => {
    const student = await UserFactory.create()
    const admin = await UserFactory.apply('admin').create()

    const response = await client
      .get('/api/me')
      .qs({ id: admin.id, userId: admin.id })
      .loginAs(student)

    // L'utilisateur vient toujours de la session : les paramètres sont ignorés.
    response.assertStatus(200)
    assert.deepEqual(Object.keys(response.body()), ['user'])
    assert.deepEqual(Object.keys(response.body().user).sort(), API_USER_KEYS)
    assert.equal(response.body().user.id, student.id)
  })

  test('F13 — Authentification obligatoire : GET /api/me sans session → 401', async ({
    client,
    assert,
  }) => {
    const response = await client.get('/api/me')

    response.assertStatus(401)
    assert.include(response.header('content-type'), 'application/json')
    response.assertBody(NOT_LOGGED_IN)
  })

  test('F14 — R13 formateur / R7 apprenant : un compte désactivé pendant sa session est déconnecté à la requête suivante', async ({
    assert,
  }) => {
    const trainer = await UserFactory.apply('trainer').create()
    const browser = new TestBrowser()
    const login = await browser.login(trainer.email, FACTORY_PASSWORD)
    // Les trois appels renvoient le même cookie de session, celui reçu à la connexion.
    const sessionCookies = browser.cookies()
    const meWhileActive = await TestBrowser.withCookies(sessionCookies).get('/api/me')

    await db.from('users').where('id', trainer.id).update({ is_active: false })
    const meAfterDeactivation = await TestBrowser.withCookies(sessionCookies).get('/api/me')
    await db.from('users').where('id', trainer.id).update({ is_active: true })
    const meAfterReactivation = await TestBrowser.withCookies(sessionCookies).get('/api/me')

    assert.equal(login.status, 200)
    assert.equal(meWhileActive.status, 200)
    assert.equal(meAfterDeactivation.status, 401)
    assert.deepEqual(meAfterDeactivation.body, DISABLED_ACCOUNT)
    // La session a été fermée, pas seulement refusée une fois.
    assert.equal(meAfterReactivation.status, 401)
    assert.deepEqual(meAfterReactivation.body, NOT_LOGGED_IN)
  })
})
