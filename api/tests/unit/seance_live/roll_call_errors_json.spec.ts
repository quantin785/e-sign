import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { toApiSeance } from '#services/seance_live/seance_json'
import {
  markRollCallValidated,
  createClassroom,
  createSeance,
  createTrainer,
  loadSeance,
} from './roll_call_fixtures.js'

test.group('toApiSeance', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('T10 — produit exactement le format Seance du contrat, sans champ sensible', async ({
    assert,
  }) => {
    const trainer = await createTrainer()
    const classroom = await createClassroom()
    const created = await createSeance(classroom, trainer)
    await markRollCallValidated(created, trainer)
    const seance = await loadSeance(created.id)

    const apiSeance = toApiSeance(seance)

    assert.deepEqual(apiSeance, {
      id: seance.id,
      title: seance.title,
      startsAt: seance.startsAt.toISO(),
      endsAt: seance.endsAt.toISO(),
      location: seance.location,
      status: 'OPEN',
      classroom: { id: classroom.id, name: classroom.name },
      trainer: { id: trainer.id, firstName: trainer.firstName, lastName: trainer.lastName },
      rollCallValidatedAt: seance.rollCallValidatedAt!.toISO(),
      closedAt: null,
    })
  })
})
