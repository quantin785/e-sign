import { test } from '@japa/runner'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory, FACTORY_PASSWORD } from '#database/factories/user_factory'
import { postLogin } from './auth_requests.js'

const STUDENT_EMAIL = 'apprenant@esign.test'

/**
 * Blocage de 5 min après 5 échecs : Retry-After doit être proche de 300 s,
 * et nettement au-dessus d'une fenêtre d'1 min (marge pour la durée du test).
 */
const BLOCK_DURATION_SECONDS = 5 * 60
const MIN_EXPECTED_RETRY_AFTER_SECONDS = 4 * 60

test.group('Limiteur de connexion', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  // Le limiteur en mémoire garde ses compteurs d'un test à l'autre.
  group.each.setup(() => limiter.clear())

  test('F7 — Limiteur de connexion : après 5 échecs, la 6e tentative est refusée en 429 même avec le bon mot de passe', async ({
    client,
    assert,
  }) => {
    await UserFactory.merge({ email: STUDENT_EMAIL }).create()

    const failures = [
      await postLogin(client, STUDENT_EMAIL, 'mauvais'),
      await postLogin(client, STUDENT_EMAIL, 'mauvais'),
      await postLogin(client, STUDENT_EMAIL, 'mauvais'),
      await postLogin(client, STUDENT_EMAIL, 'mauvais'),
      await postLogin(client, STUDENT_EMAIL, 'mauvais'),
    ]
    const blocked = await postLogin(client, STUDENT_EMAIL, FACTORY_PASSWORD)
    const stillBlocked = await postLogin(client, STUDENT_EMAIL, FACTORY_PASSWORD)

    assert.deepEqual(
      failures.map((response) => response.status()),
      [401, 401, 401, 401, 401]
    )
    blocked.assertStatus(429)
    assert.deepEqual(Object.keys(blocked.body()), ['message'])
    assert.isString(blocked.body().message)
    assert.isNotEmpty(blocked.body().message)
    // Blocage de 5 min (et non 1 min) : Retry-After en secondes.
    const retryAfter = Number(blocked.header('retry-after'))
    assert.isTrue(Number.isInteger(retryAfter))
    assert.isAtLeast(retryAfter, MIN_EXPECTED_RETRY_AFTER_SECONDS)
    assert.isAtMost(retryAfter, BLOCK_DURATION_SECONDS)
    stillBlocked.assertStatus(429)
  })

  test('F8 — Limiteur de connexion : la clé du limiteur est le couple e-mail + IP, e-mail normalisé', async ({
    client,
    assert,
  }) => {
    await UserFactory.merge({ email: STUDENT_EMAIL }).create()
    const otherStudent = await UserFactory.merge({ email: 'autre@esign.test' }).create()

    // Les variantes de casse et d'espaces comptent pour le même compte.
    const failures = [
      await postLogin(client, STUDENT_EMAIL, 'mauvais'),
      await postLogin(client, 'APPRENANT@esign.test', 'mauvais'),
      await postLogin(client, '  apprenant@esign.test ', 'mauvais'),
      await postLogin(client, 'Apprenant@Esign.Test', 'mauvais'),
      await postLogin(client, STUDENT_EMAIL, 'mauvais'),
    ]
    const blocked = await postLogin(client, 'APPRENANT@ESIGN.TEST', FACTORY_PASSWORD)
    const otherAccount = await postLogin(client, otherStudent.email, FACTORY_PASSWORD)

    assert.deepEqual(
      failures.map((response) => response.status()),
      [401, 401, 401, 401, 401]
    )
    blocked.assertStatus(429)
    // Un attaquant ne bloque pas tous les comptes depuis une même IP.
    otherAccount.assertStatus(200)
  })

  test('F9 — Limiteur de connexion : une connexion réussie remet le compteur à zéro', async ({
    client,
    assert,
  }) => {
    await UserFactory.merge({ email: STUDENT_EMAIL }).create()

    await postLogin(client, STUDENT_EMAIL, 'mauvais')
    await postLogin(client, STUDENT_EMAIL, 'mauvais')
    await postLogin(client, STUDENT_EMAIL, 'mauvais')
    await postLogin(client, STUDENT_EMAIL, 'mauvais')
    const success = await postLogin(client, STUDENT_EMAIL, FACTORY_PASSWORD)
    const failuresAfterSuccess = [
      await postLogin(client, STUDENT_EMAIL, 'mauvais'),
      await postLogin(client, STUDENT_EMAIL, 'mauvais'),
      await postLogin(client, STUDENT_EMAIL, 'mauvais'),
      await postLogin(client, STUDENT_EMAIL, 'mauvais'),
    ]
    const finalLogin = await postLogin(client, STUDENT_EMAIL, FACTORY_PASSWORD)

    success.assertStatus(200)
    assert.deepEqual(
      failuresAfterSuccess.map((response) => response.status()),
      [401, 401, 401, 401]
    )
    finalLogin.assertStatus(200)
  })
})
