import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'

/**
 * Codes d'erreur PostgreSQL vérifiés par les tests de contraintes.
 */
export const PG_ERRORS = {
  uniqueViolation: '23505',
  checkViolation: '23514',
  exclusionViolation: '23P01',
  notNullViolation: '23502',
  foreignKeyViolation: '23503',
}

/**
 * Exécute une écriture qui doit être refusée par la base et renvoie le code
 * PostgreSQL de l'erreur (ou `null` si l'écriture a réussi).
 *
 * L'écriture est faite dans une transaction imbriquée (savepoint) : avec
 * PostgreSQL, une erreur annule toute la transaction en cours, et les
 * instructions suivantes du test échoueraient pour une mauvaise raison.
 */
export async function databaseErrorCode(
  write: (trx: TransactionClientContract) => Promise<unknown>
): Promise<string | null> {
  try {
    await db.transaction((trx) => write(trx))
  } catch (error: any) {
    return error.code ?? `erreur sans code : ${error.message}`
  }
  return null
}

/**
 * Heure UTC du 17 décembre 2026, jour des séances de test.
 */
export function at(time: string) {
  return DateTime.fromISO(`2026-12-17T${time}:00Z`)
}

/**
 * Horodatages à fournir pour une insertion SQL directe.
 */
function timestamps() {
  const now = new Date()
  return { created_at: now, updated_at: now }
}

let userRowCount = 0

/**
 * Ligne SQL valide de la table `users`, à modifier avec `overrides`.
 * Les insertions directes contournent les types TypeScript (valeurs invalides).
 */
export function userRow(overrides: Record<string, unknown> = {}) {
  userRowCount += 1
  return {
    email: `ligne-${userRowCount}@esign.test`,
    first_name: 'Prénom',
    last_name: 'Nom',
    role: 'APPRENANT',
    password_hash: 'hash-factice',
    is_active: true,
    ...timestamps(),
    ...overrides,
  }
}

export function enrollmentRow(overrides: Record<string, unknown>) {
  return {
    status: 'ACTIVE',
    enrolled_at: new Date(),
    ...timestamps(),
    ...overrides,
  }
}

export function seanceRow(overrides: Record<string, unknown>) {
  return {
    title: 'Séance de test',
    location: 'Salle 1',
    status: 'PLANNED',
    starts_at: at('09:00').toJSDate(),
    ends_at: at('11:00').toJSDate(),
    ...timestamps(),
    ...overrides,
  }
}

export function qrCodeRow(overrides: Record<string, unknown>) {
  return {
    secret: 'secret-de-test',
    expires_at: new Date(),
    ...timestamps(),
    ...overrides,
  }
}

export function emargementRow(overrides: Record<string, unknown>) {
  return {
    status: 'PRESENT',
    ...timestamps(),
    ...overrides,
  }
}

/**
 * Ligne de `emargement_corrections` : seulement `created_at`, rempli par la base.
 */
export function correctionRow(overrides: Record<string, unknown>) {
  return {
    field: 'status',
    old_value: 'ABSENT',
    new_value: 'LATE',
    reason: "Arrivé après l'appel",
    ...overrides,
  }
}
