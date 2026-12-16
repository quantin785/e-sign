import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Mêmes valeurs que ENROLLMENT_STATUSES (app/models/enrollment.ts).
 */
const ENROLLMENT_STATUSES = ['ACTIVE', 'LEFT', 'DONE']

export default class extends BaseSchema {
  protected tableName = 'enrollments'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      // RESTRICT partout : on ne supprime rien en cascade, l'historique est conservé.
      table.integer('user_id').notNullable().references('id').inTable('users').onDelete('RESTRICT')
      table
        .integer('classroom_id')
        .notNullable()
        .references('id')
        .inTable('classrooms')
        .onDelete('RESTRICT')
      table.enum('status', ENROLLMENT_STATUSES).notNullable().defaultTo('ACTIVE')
      table.timestamp('enrolled_at', { useTz: true }).notNullable().defaultTo(this.now())
      table.timestamp('left_at', { useTz: true }).nullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()

      table.unique(['user_id', 'classroom_id'])
      // L'UNIQUE commence par user_id : il ne sert pas à lister les inscrits d'une classe.
      table.index(['classroom_id'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
