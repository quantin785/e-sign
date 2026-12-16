import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Mêmes valeurs que CORRECTION_FIELDS (app/models/emargement_correction.ts)
 * et ATTENDANCE_STATUSES (app/models/emargement.ts).
 */
const CORRECTION_FIELDS = ['status', 'final_status']
const ATTENDANCE_STATUSES = ['PRESENT', 'LATE', 'ABSENT', 'EXCUSED']

/**
 * Historique des corrections d'émargement (décision D1) : qui, quand, avant, après, motif.
 * Une ligne n'est jamais modifiée : pas de colonne updated_at.
 */
export default class extends BaseSchema {
  protected tableName = 'emargement_corrections'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table
        .integer('emargement_id')
        .notNullable()
        .references('id')
        .inTable('emargements')
        .onDelete('RESTRICT')
        .index()
      table.enum('field', CORRECTION_FIELDS).notNullable()
      // Nul possible : final_status est vide avant la clôture.
      table.enum('old_value', ATTENDANCE_STATUSES).nullable()
      table.enum('new_value', ATTENDANCE_STATUSES).notNullable()
      table.text('reason').notNullable()
      table
        .integer('changed_by')
        .notNullable()
        .references('id')
        .inTable('users')
        .onDelete('RESTRICT')
      table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(this.now())

      // Motif obligatoire : une chaîne vide ou faite d'espaces est refusée.
      table.check("btrim(reason) <> ''", [], 'emargement_corrections_reason_check')
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
