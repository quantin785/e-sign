import type { ApiClient } from '@japa/api-client'
import type User from '#models/user'

/**
 * Routes du scan et de la signature (contrat de plan.md et ESIGN-07).
 * Les messages attendus sont dans `tests/unit/scan/scan_fixtures.ts`.
 */
export const SCAN_URL = '/api/scan'

/** Clé de la session où le serveur range le ticket de signature. */
export const SIGN_TICKET_KEY = 'signTicket'

export function signUrl(seanceId: number | string) {
  return `/api/seances/${seanceId}/sign`
}

/**
 * POST du scan avec un jeton CSRF valide. Sans `user`, la requête est anonyme.
 * `ticket` est placé dans la session avant la requête (téléphone qui a déjà scanné).
 */
export function postScan(client: ApiClient, body: object, user?: User, ticket?: unknown) {
  const request = client.post(SCAN_URL).json(body).withCsrfToken()
  if (ticket) request.withSession({ [SIGN_TICKET_KEY]: ticket })
  return user ? request.loginAs(user) : request
}

/**
 * POST de la signature avec un jeton CSRF valide. Sans `user`, la requête est anonyme.
 * `ticket` est placé dans la session avant la requête.
 */
export function postSign(
  client: ApiClient,
  seanceId: number | string,
  body: object,
  user?: User,
  ticket?: unknown
) {
  const request = client.post(signUrl(seanceId)).json(body).withCsrfToken()
  if (ticket) request.withSession({ [SIGN_TICKET_KEY]: ticket })
  return user ? request.loginAs(user) : request
}
