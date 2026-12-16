import { test } from '@japa/runner'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory, FACTORY_PASSWORD } from '#database/factories/user_factory'
import { postLogin } from './auth_requests.js'
import { SESSION_COOKIE, TestBrowser, findSetCookie } from './test_browser.js'

const ONE_DAY_IN_SECONDS = 24 * 60 * 60

test.group('Session', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('F10 — Sécurité de la session : l’identifiant de session est régénéré à la connexion (anti-fixation)', async ({
    assert,
  }) => {
    const student = await UserFactory.create()
    const browser = new TestBrowser()

    await browser.get('/api/me')
    const cookiesBeforeLogin = browser.cookies()
    const cookieBeforeLogin = browser.cookie(SESSION_COOKIE)
    const login = await browser.post('/api/auth/login', {
      email: student.email,
      password: FACTORY_PASSWORD,
    })
    const cookieAfterLogin = browser.cookie(SESSION_COOKIE)
    const meWithOldCookie = await TestBrowser.withCookies(cookiesBeforeLogin).get('/api/me')
    const meWithNewCookie = await browser.get('/api/me')

    assert.equal(login.status, 200)
    assert.isString(cookieBeforeLogin)
    assert.isString(cookieAfterLogin)
    assert.notEqual(cookieAfterLogin, cookieBeforeLogin)
    // L'ancien identifiant (connu d'un attaquant) ne donne pas accès au compte.
    assert.equal(meWithOldCookie.status, 401)
    assert.equal(meWithNewCookie.status, 200)
  })

  test('F11 — Sécurité de la session : attributs du cookie de session', async ({
    client,
    assert,
  }) => {
    const student = await UserFactory.create()

    const response = await postLogin(client, student.email, FACTORY_PASSWORD)

    response.assertStatus(200)
    const sessionCookie = findSetCookie(response.headers()['set-cookie'], SESSION_COOKIE)
    assert.exists(sessionCookie)
    assert.match(sessionCookie!, /;\s*HttpOnly/i)
    assert.match(sessionCookie!, /;\s*SameSite=Lax/i)
    assert.match(sessionCookie!, new RegExp(`;\\s*Max-Age=${ONE_DAY_IN_SECONDS}(;|$)`, 'i'))
    // .env.test : NODE_ENV=test et SESSION_COOKIE_SECURE absent → pas de Secure hors production.
    assert.notMatch(sessionCookie!, /;\s*Secure/i)
  })
})
