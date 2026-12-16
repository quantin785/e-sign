import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'qr_codes'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      // Un seul QR par séance.
      table
        .integer('seance_id')
        .notNullable()
        .unique()
        .references('id')
        .inTable('seances')
        .onDelete('RESTRICT')
      // Secret qui sert à calculer le code tournant : jamais renvoyé par l'API.
      table.text('secret').notNullable()
      table.timestamp('expires_at', { useTz: true }).notNullable()
      table
        .integer('created_by')
        .notNullable()
        .references('id')
        .inTable('users')
        .onDelete('RESTRICT')
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
