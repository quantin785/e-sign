import { test } from '@japa/runner'
import type { ApiClient } from '@japa/api-client'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import transmit from '@adonisjs/transmit/services/main'
import { FACTORY_PASSWORD } from '#database/factories/user_factory'
import { INVALID_CSRF, NOT_LOGGED_IN } from '../socle/auth_requests.js'
import { TestBrowser } from '../socle/test_browser.js'
import { createScanScenario } from '../../unit/scan/scan_fixtures.js'
import { createFakeStream } from '../../unit/seance_live/live_fixtures.js'

const SUBSCRIBE_URL = '/__transmit/subscribe'
const UNSUBSCRIBE_URL = '/__transmit/unsubscribe'
const EVENTS_URL = '/__transmit/events'

/** Le flux factice est fermé à la fin du test (sans arrêter l'instance partagée de Transmit). */
const openStreams: Array<() => void> = []

function openFakeStream() {
  const stream = createFakeStream()
  openStreams.push(stream.close)
  return stream
}

/** Appelle la route Transmit demandée, sans session ; les POST portent un jeton CSRF valide. */
function callAnonymously(client: ApiClient, route: { method: 'GET' | 'POST'; url: string }) {
  if (route.method === 'GET') return client.get(`${route.url}?uid=un-uid`)
  return client.post(route.url).json({ uid: 'un-uid', channel: 'seances/1' }).withCsrfToken()
}

test.group('Routes Transmit (/__transmit)', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.teardown(() => {
    openStreams.splice(0).forEach((close) => close())
  })

  const ROUTES = [
    { method: 'GET', url: EVENTS_URL },
    { method: 'POST', url: SUBSCRIBE_URL },
    { method: 'POST', url: UNSUBSCRIBE_URL },
  ] as const
  ROUTES.forEach((route) => {
    test(`T23 — sans session, events, subscribe et unsubscribe répondent 401 (${route.method} ${route.url})`, async ({
      client,
    }) => {
      const response = await callAnonymously(client, route)

      response.assertStatus(401)
      response.assertBody(NOT_LOGGED_IN)
    })
  })

  test('T24 — CSRF : subscribe et unsubscribe sans jeton ou avec un faux jeton répondent 403', async ({
    assert,
  }) => {
    const { seance, trainer } = await createScanScenario()
    const channel = `seances/${seance.id}`
    const { uid } = openFakeStream()
    const browser = new TestBrowser()
    await browser.login(trainer.email, FACTORY_PASSWORD)

    const subscribeWithoutToken = await browser.post(
      SUBSCRIBE_URL,
      { uid, channel },
      { xsrfToken: null }
    )
    const subscribeWithFakeToken = await browser.post(
      SUBSCRIBE_URL,
      { uid, channel },
      { xsrfToken: 'faux' }
    )
    const unsubscribeWithoutToken = await browser.post(
      UNSUBSCRIBE_URL,
      { uid, channel },
      { xsrfToken: null }
    )
    const unsubscribeWithFakeToken = await browser.post(
      UNSUBSCRIBE_URL,
      { uid, channel },
      { xsrfToken: 'faux' }
    )

    ;[
      subscribeWithoutToken,
      subscribeWithFakeToken,
      unsubscribeWithoutToken,
      unsubscribeWithFakeToken,
    ].forEach((response) => {
      assert.equal(response.status, 403)
      assert.deepEqual(response.body, INVALID_CSRF)
    })
    assert.notInclude(transmit.getSubscribersFor(channel), uid)
  })

  test('T25 — câblage : F1, formateur de S1, est abonné à seances/<S1.id>', async ({
    client,
    assert,
  }) => {
    const { seance, trainer } = await createScanScenario()
    const channel = `seances/${seance.id}`
    const { uid } = openFakeStream()

    const response = await client
      .post(SUBSCRIBE_URL)
      .json({ uid, channel })
      .withCsrfToken()
      .loginAs(trainer)

    response.assertStatus(204)
    assert.include(transmit.getSubscribersFor(channel), uid)
  })

  test("T26 — câblage : un apprenant inscrit dans la classe de S1 n'est pas abonné (400)", async ({
    client,
    assert,
  }) => {
    const { seance, studentA } = await createScanScenario()
    const channel = `seances/${seance.id}`
    const { uid } = openFakeStream()

    const response = await client
      .post(SUBSCRIBE_URL)
      .json({ uid, channel })
      .withCsrfToken()
      .loginAs(studentA)

    response.assertStatus(400)
    assert.notInclude(transmit.getSubscribersFor(channel), uid)
  })
})
