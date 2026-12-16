import { test } from '@japa/runner'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory, FACTORY_PASSWORD } from '#database/factories/user_factory'
import { TestBrowser } from './test_browser.js'

test.group('POST /api/auth/logout', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('F15 — Sécurité de la session : déconnexion puis plus d’accès avec le même cookie', async ({
    assert,
  }) => {
    const student = await UserFactory.create()
    const browser = new TestBrowser()
    const login = await browser.login(student.email, FACTORY_PASSWORD)
    // Cookies d'avant la déconnexion : on les renvoie tels quels, même si le serveur les remplace.
    const savedCookies = browser.cookies()

    const logout = await TestBrowser.withCookies(savedCookies).post('/api/auth/logout')
    const me = await TestBrowser.withCookies(savedCookies).get('/api/me')

    assert.equal(login.status, 200)
    assert.equal(logout.status, 204)
    assert.equal(logout.body, '')
    // La session est détruite côté serveur, pas seulement dans le navigateur.
    assert.equal(me.status, 401)
  })

  test('F16 — Aucune écriture en GET : déconnexion idempotente et uniquement en POST', async ({
    client,
    assert,
  }) => {
    const logoutWithoutSession = await client.post('/api/auth/logout').withCsrfToken()
    const logoutWithGet = await client.get('/api/auth/logout')

    logoutWithoutSession.assertStatus(204)
    // Aucune action en GET.
    logoutWithGet.assertStatus(404)
    assert.deepEqual(Object.keys(logoutWithGet.body()), ['message'])
    assert.isNotEmpty(logoutWithGet.body().message)
  })

  test('F23 — Sécurité de la session et CSRF : après la déconnexion, une nouvelle connexion réussit sans recharger la page', async ({
    assert,
  }) => {
    const student = await UserFactory.create()
    const browser = new TestBrowser()
    const firstLogin = await browser.login(student.email, FACTORY_PASSWORD)
    const cookiesOfFirstSession = browser.cookies()

    const logout = await browser.post('/api/auth/logout')
    // Pas de GET /api/me ici : le navigateur renvoie le cookie et le jeton XSRF qu'il a après la déconnexion.
    const secondLogin = await browser.post('/api/auth/login', {
      email: student.email,
      password: FACTORY_PASSWORD,
    })
    const me = await browser.get('/api/me')
    const meWithOldCookie = await TestBrowser.withCookies(cookiesOfFirstSession).get('/api/me')

    assert.equal(firstLogin.status, 200)
    assert.equal(logout.status, 204)
    // La déconnexion garde le secret CSRF de Shield (clé interne 'csrf-secret') :
    // si elle le perdait, ce login renverrait 403 jusqu'au rechargement de la page.
    assert.equal(secondLogin.status, 200)
    assert.equal(me.status, 200)
    assert.equal(me.body.user.id, student.id)
    assert.equal(meWithOldCookie.status, 401)
  })
})
