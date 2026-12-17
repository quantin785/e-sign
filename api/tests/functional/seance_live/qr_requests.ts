import type { ApiClient } from '@japa/api-client'
import type User from '#models/user'

/**
 * Routes et messages du QR tournant (contrat de plan.md et ESIGN-06).
 */
export const ROLL_CALL_NOT_VALIDATED = { message: "Validez l'appel avant d'afficher le QR." }
export const QR_NOT_CREATED = { message: "Le QR de cette séance n'a pas encore été affiché." }

/** Les six clés de `QrDisplay`, dans l'ordre alphabétique. */
export const QR_DISPLAY_KEYS = [
  'code',
  'expiresAt',
  'rotationSeconds',
  'scanPath',
  'seanceId',
  'secondsRemaining',
]

export function qrUrl(seanceId: number | string) {
  return `/api/seances/${seanceId}/qr`
}

export function currentQrUrl(seanceId: number | string) {
  return `${qrUrl(seanceId)}/current`
}

/** POST d'affichage du QR avec un jeton CSRF valide ; sans `user`, la requête est anonyme. */
export function postQr(
  client: ApiClient,
  seanceId: number | string,
  user?: User,
  body: object = {}
) {
  const request = client.post(qrUrl(seanceId)).json(body).withCsrfToken()
  return user ? request.loginAs(user) : request
}

/** GET du code courant ; sans `user`, la requête est anonyme. */
export function getCurrentQr(client: ApiClient, seanceId: number | string, user?: User) {
  const request = client.get(currentQrUrl(seanceId))
  return user ? request.loginAs(user) : request
}
