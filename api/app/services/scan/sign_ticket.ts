import { DateTime } from 'luxon'

/**
 * Durée de validité d'un ticket de signature (décision D3) : le temps de signer après le scan.
 */
export const SIGN_TICKET_TTL_MINUTES = 5

/** Clé de la session où l'on range le ticket du dernier scan réussi. */
export const SIGN_TICKET_SESSION_KEY = 'signTicket'

/**
 * Autorisation de signer, donnée par un scan réussi et gardée dans la session.
 * Elle porte l'apprenant : sur un téléphone partagé, un autre compte ne peut pas l'utiliser.
 */
export type SignTicket = {
  userId: number
  seanceId: number
  /** Fin de validité, en ISO (UTC). */
  expiresAt: string
}

/**
 * Crée le ticket d'un apprenant pour une séance, valable `SIGN_TICKET_TTL_MINUTES` après `now`.
 */
export function createSignTicket(userId: number, seanceId: number, now: DateTime): SignTicket {
  const expiresAt = now.plus({ minutes: SIGN_TICKET_TTL_MINUTES }).toUTC().toISO()!
  return { userId, seanceId, expiresAt }
}

/**
 * Indique si la valeur lue en session est un ticket valide pour cet apprenant et cette séance
 * à l'instant `now` (expiration incluse). Une valeur absente ou mal formée renvoie `false`.
 */
export function isSignTicketValidFor(
  value: unknown,
  userId: number,
  seanceId: number,
  now: DateTime
): boolean {
  if (!isSignTicket(value)) return false
  if (value.userId !== userId || value.seanceId !== seanceId) return false

  const expiresAt = DateTime.fromISO(value.expiresAt)
  if (!expiresAt.isValid) return false
  return now.toMillis() <= expiresAt.toMillis()
}

/** La session est stockée en base : on vérifie la forme de la valeur avant de s'en servir. */
function isSignTicket(value: unknown): value is SignTicket {
  if (typeof value !== 'object' || value === null) return false

  const ticket = value as Record<string, unknown>
  return (
    typeof ticket.userId === 'number' &&
    typeof ticket.seanceId === 'number' &&
    typeof ticket.expiresAt === 'string'
  )
}
