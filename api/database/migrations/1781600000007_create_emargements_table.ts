import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Mêmes valeurs que ATTENDANCE_STATUSES et SIGNATURE_METHODS (app/models/emargement.ts).
 */
const ATTENDANCE_STATUSES = ['PRESENT', 'LATE', 'ABSENT', 'EXCUSED']
const SIGNATURE_METHODS = ['QR', 'MANUAL']

export default class extends BaseSchema {
  protected tableName = 'emargements'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table
        .integer('seance_id')
        .notNullable()
        .references('id')
        .inTable('seances')
        .onDelete('RESTRICT')
      table.integer('user_id').notNullable().references('id').inTable('users').onDelete('RESTRICT')
      // Statut fixé par l'appel du formateur.
      table.enum('status', ATTENDANCE_STATUSES).notNullable()
      // Statut calculé à la clôture (présent qui n'a pas signé → ABSENT, etc.).
      table.enum('final_status', ATTENDANCE_STATUSES).nullable()
      // Champs remplis par la signature (heure du serveur).
      table.timestamp('signed_at', { useTz: true }).nullable()
      // Tracé en PNG (data URL), taille limitée par le validateur (décision D5).
      table.text('signature').nullable()
      table.enum('method', SIGNATURE_METHODS).nullable()
      table.integer('entered_by').nullable().references('id').inTable('users').onDelete('RESTRICT')
      table.text('manual_reason').nullable()
      table.text('ip_address').nullable()
      table.text('user_agent').nullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()

      // Une seule ligne par apprenant et par séance (filet contre la double signature).
      table.unique(['seance_id', 'user_id'])
      // Historique d'un apprenant : l'UNIQUE commence par seance_id, il ne sert pas ici.
      table.index(['user_id'])

      // Une présence manuelle a toujours un motif et un auteur.
      table.check(
        "method <> 'MANUAL' OR (manual_reason IS NOT NULL AND btrim(manual_reason) <> '' AND entered_by IS NOT NULL)",
        [],
        'emargements_manual_presence_check'
      )
      // Une signature (QR ou manuelle) a toujours une heure, et inversement.
      table.check('(method IS NULL) = (signed_at IS NULL)', [], 'emargements_signature_check')
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
