/*
|--------------------------------------------------------------------------
| Règles de génération de database/schema.ts
|--------------------------------------------------------------------------
|
| `node ace migration:run` réécrit database/schema.ts à partir de la base.
| Ces règles précisent ce que la base ne dit pas :
| - le type TypeScript des colonnes énumérées (text + CHECK en base) ;
| - les colonnes secrètes, jamais sérialisées dans une réponse JSON.
|
*/

import { type ColumnInfo, type SchemaRules } from '@adonisjs/lucid/types/schema_generator'

/**
 * Colonne énumérée : son type est exporté par le modèle `modelPath`.
 */
function enumColumn(typeName: string, modelPath: string): ColumnInfo {
  return {
    tsType: typeName,
    imports: [{ source: modelPath, typeImports: [typeName] }],
    decorators: [{ name: '@column' }],
  }
}

/**
 * Colonne texte qui ne doit jamais sortir de l'API (mot de passe haché, secret du QR).
 */
const secretColumn: ColumnInfo = {
  tsType: 'string',
  imports: [],
  decorators: [{ name: '@column', args: { serializeAs: null } }],
}

const attendanceStatus = enumColumn('AttendanceStatus', '#models/emargement')

export default {
  tables: {
    users: {
      columns: {
        role: enumColumn('UserRole', '#models/user'),
        password_hash: secretColumn,
      },
    },
    enrollments: {
      columns: { status: enumColumn('EnrollmentStatus', '#models/enrollment') },
    },
    seances: {
      columns: { status: enumColumn('SeanceStatus', '#models/seance') },
    },
    qr_codes: {
      columns: { secret: secretColumn },
    },
    emargements: {
      columns: {
        status: attendanceStatus,
        final_status: attendanceStatus,
        method: enumColumn('SignatureMethod', '#models/emargement'),
      },
    },
    emargement_corrections: {
      columns: {
        field: enumColumn('CorrectionField', '#models/emargement_correction'),
        old_value: attendanceStatus,
        new_value: attendanceStatus,
      },
    },
  },
} satisfies SchemaRules
