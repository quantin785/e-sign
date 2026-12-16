import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Mêmes valeurs que SEANCE_STATUSES (app/models/seance.ts).
 */
const SEANCE_STATUSES = ['PLANNED', 'OPEN', 'CLOSED']

export default class extends BaseSchema {
  protected tableName = 'seances'

  async up() {
    // Extension nécessaire pour mélanger `=` (formateur) et `&&` (horaires) dans
    // la contrainte d'exclusion ci-dessous. Incluse dans l'image postgres officielle.
    this.schema.raw('CREATE EXTENSION IF NOT EXISTS btree_gist')

    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table
        .integer('classroom_id')
        .notNullable()
        .references('id')
        .inTable('classrooms')
        .onDelete('RESTRICT')
      table
        .integer('trainer_id')
        .notNullable()
        .references('id')
        .inTable('users')
        .onDelete('RESTRICT')
      table.text('title').notNullable()
      table.timestamp('starts_at', { useTz: true }).notNullable()
      table.timestamp('ends_at', { useTz: true }).notNullable()
      table.text('location').notNullable()
      table.enum('status', SEANCE_STATUSES).notNullable().defaultTo('PLANNED')
      table.timestamp('roll_call_validated_at', { useTz: true }).nullable()
      // Formateur ou admin qui a validé l'appel (l'admin peut agir à la place du formateur).
      table
        .integer('roll_call_validated_by')
        .nullable()
        .references('id')
        .inTable('users')
        .onDelete('RESTRICT')
      table.timestamp('closed_at', { useTz: true }).nullable()
      // Formateur ou admin qui a clôturé. Nul sur une séance clôturée : clôture automatique.
      table.integer('closed_by').nullable().references('id').inTable('users').onDelete('RESTRICT')
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()

      table.check('?? > ??', ['ends_at', 'starts_at'], 'seances_times_check')
      table.index(['trainer_id', 'starts_at'])
      table.index(['classroom_id', 'starts_at'])
    })

    // Un formateur ne peut pas avoir deux séances qui se chevauchent, même en cas de
    // requêtes simultanées. Intervalle [début, fin) : deux séances qui se suivent
    // (fin de l'une = début de l'autre) ne se chevauchent pas.
    this.schema.raw(`
      ALTER TABLE seances
      ADD CONSTRAINT seances_trainer_no_overlap
      EXCLUDE USING gist (trainer_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)
    `)
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
