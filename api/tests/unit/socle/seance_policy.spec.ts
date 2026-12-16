import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { Bouncer } from '@adonisjs/bouncer'
import testUtils from '@adonisjs/core/services/test_utils'
import SeancePolicy from '#policies/seance_policy'
import { UserFactory } from '#database/factories/user_factory'
import { SeanceFactory } from '#database/factories/seance_factory'
import type User from '#models/user'
import type Seance from '#models/seance'

type SeanceStatus = 'PLANNED' | 'OPEN' | 'CLOSED'

/**
 * Marges larges pour ne pas dépendre de la vitesse d'exécution des tests.
 */
const SEANCE_DURATION_MINUTES = 90
const CURRENT_SEANCE_STARTED_MINUTES_AGO = 30

/**
 * Séance de `trainer`, non enregistrée : la policy ne lit que l'instance, et cela évite
 * la contrainte de chevauchement quand un test compare plusieurs statuts au même horaire.
 * Les horaires sont relatifs à maintenant avec des marges d'au moins 30 min.
 */
function buildSeance(trainer: User, startsAt: DateTime, status: SeanceStatus) {
  return SeanceFactory.merge({
    trainerId: trainer.id,
    startsAt,
    endsAt: startsAt.plus({ minutes: SEANCE_DURATION_MINUTES }),
    status,
  }).make()
}

/** En cours : de maintenant - 30 min à maintenant + 1 h. */
function currentSeance(trainer: User, status: SeanceStatus) {
  return buildSeance(
    trainer,
    DateTime.now().minus({ minutes: CURRENT_SEANCE_STARTED_MINUTES_AGO }),
    status
  )
}

/** Passée : hier. */
function pastSeance(trainer: User, status: SeanceStatus) {
  return buildSeance(trainer, DateTime.now().minus({ days: 1 }), status)
}

/** À venir : demain. */
function upcomingSeance(trainer: User, status: SeanceStatus) {
  return buildSeance(trainer, DateTime.now().plus({ days: 1 }), status)
}

function canView(user: User, seance: Seance) {
  return new Bouncer(user).with(SeancePolicy).allows('view', seance)
}

function canAct(user: User, seance: Seance) {
  return new Bouncer(user).with(SeancePolicy).allows('act', seance)
}

test.group('SeancePolicy', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  /**
   * Utilisateurs enregistrés : la policy compare seance.trainerId à user.id.
   */
  async function createUsers() {
    return {
      admin: await UserFactory.apply('admin').create(),
      trainer1: await UserFactory.apply('trainer').create(),
      trainer2: await UserFactory.apply('trainer').create(),
      student: await UserFactory.create(),
    }
  }

  test('U13 — R1 et R12 formateur : view : vrai pour l’admin et le formateur de la séance, faux pour un autre formateur et pour un apprenant', async ({
    assert,
  }) => {
    const { admin, trainer1, trainer2, student } = await createUsers()
    const ongoing = await currentSeance(trainer1, 'OPEN')
    const closedPast = await pastSeance(trainer1, 'CLOSED')

    const results = [
      await canView(admin, ongoing),
      await canView(trainer1, ongoing),
      await canView(trainer2, ongoing),
      await canView(student, ongoing),
    ]
    const trainerSeesPastSeance = await canView(trainer1, closedPast)

    assert.deepEqual(results, [true, true, false, false])
    // R12 : le formateur garde la consultation (lecture seule) de ses séances passées.
    assert.isTrue(trainerSeesPastSeance)
  })

  test('U14 — R1, R2 et R12 formateur : act du formateur propriétaire sur la séance en cours : autorisé si PLANNED ou OPEN, refusé si CLOSED', async ({
    assert,
  }) => {
    const { trainer1 } = await createUsers()
    const planned = await currentSeance(trainer1, 'PLANNED')
    const open = await currentSeance(trainer1, 'OPEN')
    const closed = await currentSeance(trainer1, 'CLOSED')

    const results = [
      await canAct(trainer1, planned),
      await canAct(trainer1, open),
      await canAct(trainer1, closed),
    ]

    assert.deepEqual(results, [true, true, false])
  })

  test('U15 — R2 et R12 formateur : act du formateur propriétaire refusé hors de la séance en cours', async ({
    assert,
  }) => {
    const { trainer1 } = await createUsers()
    const past = await pastSeance(trainer1, 'PLANNED')
    const upcoming = await upcomingSeance(trainer1, 'PLANNED')

    const results = [await canAct(trainer1, past), await canAct(trainer1, upcoming)]

    // Une séance passée non clôturée reste refusée au formateur.
    assert.deepEqual(results, [false, false])
  })

  test('U16 — R1 admin, R1 formateur, R2 apprenant : act : toujours vrai pour l’admin, toujours faux pour un autre formateur et pour un apprenant', async ({
    assert,
  }) => {
    const { admin, trainer1, trainer2, student } = await createUsers()
    const ongoing = await currentSeance(trainer1, 'OPEN')
    const closedPast = await pastSeance(trainer1, 'CLOSED')
    const upcoming = await upcomingSeance(trainer1, 'PLANNED')

    const adminResults = [
      await canAct(admin, ongoing),
      await canAct(admin, closedPast),
      await canAct(admin, upcoming),
    ]
    const otherTrainerResult = await canAct(trainer2, ongoing)
    const studentResult = await canAct(student, ongoing)

    assert.deepEqual(adminResults, [true, true, true])
    assert.isFalse(otherTrainerResult)
    assert.isFalse(studentResult)
  })
})
