import { test } from '@japa/runner'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory, FACTORY_PASSWORD } from '#database/factories/user_factory'
import { INVALID_CSRF, NOT_LOGGED_IN } from './auth_requests.js'
import { XSRF_COOKIE, TestBrowser, findSetCookie } from './test_browser.js'

test.group('CSRF', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('F18 — CSRF : toute réponse pose le cookie XSRF-TOKEN, lisible par le JavaScript', async ({
    client,
    assert,
  }) => {
    const health = await client.get('/api/health')
    const anonymousMe = await client.get('/api/me')

    const healthXsrf = findSetCookie(health.headers()['set-cookie'], XSRF_COOKIE)
    const meXsrf = findSetCookie(anonymousMe.headers()['set-cookie'], XSRF_COOKIE)

    anonymousMe.assertStatus(401)
    // Non vide et sans HttpOnly : le front doit pouvoir le lire, même quand me répond 401.
    assert.match(healthXsrf!, /^XSRF-TOKEN=[^;]+/)
    assert.notMatch(healthXsrf!, /;\s*HttpOnly/i)
    assert.match(meXsrf!, /^XSRF-TOKEN=[^;]+/)
    assert.notMatch(meXsrf!, /;\s*HttpOnly/i)
  })

  test('F19 — CSRF : écriture sans jeton CSRF valide → 403', async ({ assert }) => {
    const student = await UserFactory.create()
    const credentials = { email: student.email, password: FACTORY_PASSWORD }
    const anonymous = new TestBrowser()
    await anonymous.get('/api/me')
    const loggedIn = new TestBrowser()
    await loggedIn.login(student.email, FACTORY_PASSWORD)

    const loginWithoutToken = await anonymous.post('/api/auth/login', credentials, {
      xsrfToken: null,
    })
    const loginWithFakeToken = await anonymous.post('/api/auth/login', credentials, {
      xsrfToken: 'faux',
    })
    const meAfterRefusedLogins = await anonymous.get('/api/me')
    const logoutWithoutToken = await loggedIn.post('/api/auth/logout', {}, { xsrfToken: null })
    const meAfterRefusedLogout = await loggedIn.get('/api/me')

    assert.equal(loginWithoutToken.status, 403)
    assert.deepEqual(loginWithoutToken.body, INVALID_CSRF)
    assert.equal(loginWithFakeToken.status, 403)
    assert.deepEqual(loginWithFakeToken.body, INVALID_CSRF)
    assert.equal(logoutWithoutToken.status, 403)
    assert.deepEqual(logoutWithoutToken.body, INVALID_CSRF)
    // Les requêtes refusées n'ont eu aucun effet.
    assert.equal(meAfterRefusedLogins.status, 401)
    assert.deepEqual(meAfterRefusedLogins.body, NOT_LOGGED_IN)
    assert.equal(meAfterRefusedLogout.status, 200)
  })
})
