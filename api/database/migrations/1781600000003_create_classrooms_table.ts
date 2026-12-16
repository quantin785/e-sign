import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'classrooms'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.text('name').notNullable()
      table.date('start_date').notNullable()
      table.date('end_date').notNullable()
      table.boolean('is_archived').notNullable().defaultTo(false)
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()

      table.check('?? >= ??', ['end_date', 'start_date'], 'classrooms_dates_check')
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
