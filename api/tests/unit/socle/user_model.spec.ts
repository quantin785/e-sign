import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { ClassroomFactory } from '#database/factories/classroom_factory'
import { SeanceFactory } from '#database/factories/seance_factory'
import { QrCodeFactory } from '#database/factories/qr_code_factory'

test.group('Modèle User et données sensibles', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('U3 — Sécurité, contrat API : User.toApiJson() renvoie exactement { id, email, firstName, lastName, role }', async ({
    assert,
  }) => {
    const user = await UserFactory.merge({
      email: 'jeanne.martin@esign.test',
      firstName: 'Jeanne',
      lastName: 'Martin',
      role: 'FORMATEUR',
      isActive: true,
    }).create()

    const apiJson = user.toApiJson()

    assert.deepEqual(Object.keys(apiJson).sort(), ['email', 'firstName', 'id', 'lastName', 'role'])
    assert.deepEqual(apiJson, {
      id: user.id,
      email: 'jeanne.martin@esign.test',
      firstName: 'Jeanne',
      lastName: 'Martin',
      role: 'FORMATEUR',
    })
  })

  test('U4 — Sécurité, données sensibles : passwordHash et QrCode.secret ne sont jamais sérialisés', async ({
    assert,
  }) => {
    const trainer = await UserFactory.apply('trainer').create()
    const classroom = await ClassroomFactory.create()
    const seance = await SeanceFactory.merge({
      trainerId: trainer.id,
      classroomId: classroom.id,
    }).create()
    const knownSecret = 'secret-connu-du-test-0123456789'
    const qrCode = await QrCodeFactory.merge({
      seanceId: seance.id,
      createdBy: trainer.id,
      secret: knownSecret,
    }).create()

    const serializedUser = trainer.serialize()
    const userJson = trainer.toJSON()
    const serializedQrCode = qrCode.serialize()
    const qrCodeJson = qrCode.toJSON()

    assert.notProperty(serializedUser, 'passwordHash')
    assert.notProperty(serializedUser, 'password_hash')
    assert.notProperty(userJson, 'passwordHash')
    assert.notProperty(userJson, 'password_hash')
    assert.notProperty(serializedQrCode, 'secret')
    assert.notProperty(qrCodeJson, 'secret')
    assert.notInclude(JSON.stringify(serializedQrCode), knownSecret)
    assert.notInclude(JSON.stringify(qrCodeJson), knownSecret)
  })
})
