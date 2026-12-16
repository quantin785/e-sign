import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * `table.enum` crée en PostgreSQL une colonne text + une contrainte CHECK
 * (plus simple à faire évoluer qu'un type natif).
 * Les énumérations sont écrites en clair dans les migrations : une migration est
 * une photo figée du schéma, et elle ne doit pas importer les modèles (ils héritent
 * de database/schema.ts, généré par migration:run lui-même).
 * Mêmes valeurs que USER_ROLES (app/models/user.ts).
 */
const ROLES = ['ADMIN', 'FORMATEUR', 'APPRENANT']

export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      // Stocké en minuscules (normalisé par le modèle User).
      table.text('email').notNullable().unique()
      table.text('first_name').notNullable()
      table.text('last_name').notNullable()
      table.enum('role', ROLES).notNullable()
      // Nul pour un compte qui se connectera par lien magique.
      table.text('password_hash').nullable()
      table.boolean('is_active').notNullable().defaultTo(true)
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()

      // Filet si une écriture contourne le modèle : avec l'UNIQUE, deux comptes ne
      // peuvent pas différer seulement par la casse ou des espaces.
      table.check('email = lower(btrim(email))', [], 'users_email_normalized_check')
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
