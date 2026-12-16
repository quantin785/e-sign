import { test } from '@japa/runner'
import { Bouncer } from '@adonisjs/bouncer'
import { isAdmin, isTrainer, isStudent } from '#abilities/main'
import { UserFactory } from '#database/factories/user_factory'
import type User from '#models/user'

/**
 * Demande à Bouncer si l'utilisateur a le droit donné par l'ability.
 */
function allows(user: User, ability: typeof isAdmin) {
  return new Bouncer(user).allows(ability)
}

test.group('Abilities de base', () => {
  test('U12 — R1 admin, R6 formateur, R2 apprenant : isAdmin, isTrainer, isStudent ne sont vraies que pour leur rôle', async ({
    assert,
  }) => {
    // Instances non enregistrées : les abilities ne lisent que le rôle.
    const admin = await UserFactory.apply('admin').make()
    const trainer = await UserFactory.apply('trainer').make()
    const student = await UserFactory.make()

    const adminRights = [
      await allows(admin, isAdmin),
      await allows(admin, isTrainer),
      await allows(admin, isStudent),
    ]
    const trainerRights = [
      await allows(trainer, isAdmin),
      await allows(trainer, isTrainer),
      await allows(trainer, isStudent),
    ]
    const studentRights = [
      await allows(student, isAdmin),
      await allows(student, isTrainer),
      await allows(student, isStudent),
    ]

    assert.deepEqual(adminRights, [true, false, false])
    assert.deepEqual(trainerRights, [false, true, false])
    assert.deepEqual(studentRights, [false, false, true])
  })
})
