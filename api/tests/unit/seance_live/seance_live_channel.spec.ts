import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import {
  canFollowSeance,
  publishScanRefusal,
  publishSignature,
  seanceChannel,
} from '#services/seance_live/seance_live_channel'
import { SCAN_REFUSAL_REASONS } from '#services/scan/scan_refusal_reporter'
import { createTrainer } from './roll_call_fixtures.js'
import { createScanScenario, markSigned } from '../scan/scan_fixtures.js'
import {
  loadEmargement,
  isoToMillis,
  spyOnLogError,
  stubBroadcast,
  stubBroadcastThatThrows,
} from './live_fixtures.js'

const RECOGNIZABLE_SIGNATURE = 'data:image/png;base64,SIGNATUREreconnaissable0123'
const RECOGNIZABLE_IP = '198.51.100.77'
const RECOGNIZABLE_USER_AGENT = 'AgentReconnaissable/9.9'

/**
 * Scénario de l'énoncé, avec l'apprenant A signé (signature, IP et user agent reconnaissables)
 * et ses nom, prénom et e-mail connus. Renvoie aussi la ligne d'émargement de A chargée comme le fait le service.
 */
async function createSignedScenario(method: 'QR' | 'MANUAL' = 'QR') {
  const scenario = await createScanScenario()
  const { seance, studentA } = scenario
  studentA.merge({ firstName: 'Prénomsecret', lastName: 'Nomsecret' })
  await studentA.save()
  await markSigned(
    seance.id,
    studentA.id,
    DateTime.fromMillis(scenario.t0 + 20_000),
    RECOGNIZABLE_SIGNATURE
  )
  await db
    .from('emargements')
    .where('seance_id', seance.id)
    .where('user_id', studentA.id)
    .update({
      method,
      ip_address: RECOGNIZABLE_IP,
      user_agent: RECOGNIZABLE_USER_AGENT,
      // Une présence manuelle a toujours un motif et un auteur (contrainte de la base).
      ...(method === 'MANUAL'
        ? { manual_reason: 'Motif de test', entered_by: scenario.trainer.id }
        : {}),
    })
  const emargement = await loadEmargement(seance.id, studentA.id)
  return { ...scenario, emargement }
}

test.group('seance_live_channel : canal et accès', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('T1 — seanceChannel(12) vaut seances/12', async ({ assert }) => {
    const channel = seanceChannel(12)

    assert.equal(channel, 'seances/12')
  })

  test("T2 — R1 admin, R12 formateur : canFollowSeance est vrai pour le formateur de la séance et pour l'admin", async ({
    assert,
  }) => {
    const { seance, trainer, admin } = await createScanScenario()

    const trainerCanFollow = await canFollowSeance(trainer, String(seance.id))
    const adminCanFollow = await canFollowSeance(admin, String(seance.id))

    assert.isTrue(trainerCanFollow)
    assert.isTrue(adminCanFollow)
  })

  test('T3 — R12 formateur, R1 apprenant : canFollowSeance est faux pour un autre formateur, un apprenant inscrit et un apprenant non inscrit', async ({
    assert,
  }) => {
    const { seance, studentA, studentX } = await createScanScenario()
    const otherTrainer = await createTrainer()

    const otherTrainerCanFollow = await canFollowSeance(otherTrainer, String(seance.id))
    const enrolledStudentCanFollow = await canFollowSeance(studentA, String(seance.id))
    const otherStudentCanFollow = await canFollowSeance(studentX, String(seance.id))

    assert.isFalse(otherTrainerCanFollow)
    assert.isFalse(enrolledStudentCanFollow)
    assert.isFalse(otherStudentCanFollow)
  })

  const INVALID_ID_PARAMS = ['999999', 'abc', '1.5', '0', '-1', '', '1e3', ' 1', '{id}abc']
  INVALID_ID_PARAMS.forEach((idParam) => {
    test(`T4 — un identifiant de canal invalide ou inconnu est refusé sans exception ("${idParam}")`, async ({
      assert,
    }) => {
      const { seance, trainer, admin } = await createScanScenario()
      const value = idParam.replace('{id}', String(seance.id))

      const trainerCanFollow = await canFollowSeance(trainer, value)
      const adminCanFollow = await canFollowSeance(admin, value)

      assert.isFalse(trainerCanFollow)
      assert.isFalse(adminCanFollow)
    })
  })
})

test.group('seance_live_channel : publication', (group) => {
  let stub: ReturnType<typeof stubBroadcast>
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => {
    stub = stubBroadcast()
    return () => stub.restore()
  })

  const SIGNATURE_METHODS = ['QR', 'MANUAL'] as const
  SIGNATURE_METHODS.forEach((method) => {
    test(`T5 — R4 formateur, données personnelles : publishSignature publie un seul SIGNED sur le canal exact, avec une liste blanche de champs (${method})`, async ({
      assert,
    }) => {
      const { seance, otherSeance, studentA, emargement } = await createSignedScenario(method)

      publishSignature(emargement)

      const calls = stub.published()
      assert.lengthOf(calls, 1)
      assert.equal(calls[0].channel, `seances/${seance.id}`)
      assert.lengthOf(stub.publishedOn(`seances/${otherSeance.id}`), 0)
      const payload = calls[0].payload
      assert.deepEqual(Object.keys(payload).sort(), ['method', 'signedAt', 'studentId', 'type'])
      assert.equal(payload.type, 'SIGNED')
      assert.equal(payload.studentId, studentA.id)
      assert.equal(payload.method, method)
      assert.equal(isoToMillis(payload.signedAt), emargement.signedAt!.toMillis())
      const text = JSON.stringify(payload)
      assert.notInclude(text, RECOGNIZABLE_SIGNATURE)
      assert.notInclude(text, RECOGNIZABLE_IP)
      assert.notInclude(text, RECOGNIZABLE_USER_AGENT)
      assert.notInclude(text, 'Prénomsecret')
      assert.notInclude(text, 'Nomsecret')
      assert.notInclude(text, studentA.email)
    })
  })

  test('T6 — R4 formateur : publishScanRefusal publie un seul SCAN_REFUSED sur le canal exact, avec une liste blanche de champs', async ({
    assert,
  }) => {
    const { seance, otherSeance, studentA } = await createScanScenario()
    const refusedAt = DateTime.utc(2026, 12, 17, 9, 16)

    publishScanRefusal(seance.id, studentA.id, SCAN_REFUSAL_REASONS.NOT_MARKED_PRESENT, refusedAt)

    const calls = stub.published()
    assert.lengthOf(calls, 1)
    assert.equal(calls[0].channel, `seances/${seance.id}`)
    assert.lengthOf(stub.publishedOn(`seances/${otherSeance.id}`), 0)
    assert.deepEqual(calls[0].payload, {
      type: 'SCAN_REFUSED',
      studentId: studentA.id,
      reason: 'NOT_MARKED_PRESENT',
      refusedAt: '2026-12-17T09:16:00.000Z',
    })
  })
})

test.group('seance_live_channel : diffusion en panne', (group) => {
  let errorSpy: ReturnType<typeof spyOnLogError>
  let restoreBroadcast: () => void
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => {
    restoreBroadcast = stubBroadcastThatThrows().restore
    errorSpy = spyOnLogError()
    return () => {
      restoreBroadcast()
      errorSpy.restore()
    }
  })

  test('T7 — une erreur de diffusion ne remonte jamais et est journalisée', async ({ assert }) => {
    const { seance, studentA, emargement } = await createSignedScenario()
    const now = DateTime.now()

    publishSignature(emargement)
    const callsAfterSignature = errorSpy.calls().length
    publishScanRefusal(seance.id, studentA.id, SCAN_REFUSAL_REASONS.NOT_ENROLLED, now)
    const callsAfterRefusal = errorSpy.calls().length

    assert.equal(callsAfterSignature, 1)
    assert.equal(callsAfterRefusal, 2)
    errorSpy.calls().forEach((args) => {
      const text = JSON.stringify(args, (_key, value) =>
        value instanceof Error ? value.message : value
      )
      assert.include(text, String(seance.id))
      assert.notInclude(text, studentA.email)
      assert.notInclude(text, 'Prénomsecret')
      assert.notInclude(text, 'Nomsecret')
    })
  })
})
