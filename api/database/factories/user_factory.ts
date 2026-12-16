import factory from '@adonisjs/lucid/factories'
import User from '#models/user'

/**
 * Mot de passe en clair de tous les comptes créés par la factory
 * (il est haché par le modèle à l'enregistrement).
 */
export const FACTORY_PASSWORD = 'password'

/**
 * Utilisateurs de test : apprenant actif par défaut, e-mail en minuscules.
 * États : `admin`, `trainer`, `inactive`.
 */
export const UserFactory = factory
  .define(User, async ({ faker }) => {
    return {
      email: `${faker.string.alphanumeric(12).toLowerCase()}@esign.test`,
      firstName: faker.person.firstName(),
      lastName: faker.person.lastName(),
      role: 'APPRENANT' as const,
      passwordHash: FACTORY_PASSWORD,
      isActive: true,
    }
  })
  .state('admin', (user) => {
    user.role = 'ADMIN'
  })
  .state('trainer', (user) => {
    user.role = 'FORMATEUR'
  })
  .state('inactive', (user) => {
    user.isActive = false
  })
  .build()
