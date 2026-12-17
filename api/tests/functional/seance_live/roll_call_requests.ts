import env from '#start/env'
import type { ApiClient } from '@japa/api-client'
import type User from '#models/user'
import { XSRF_COOKIE } from '../socle/test_browser.js'
import type { TestBrowser } from '../socle/test_browser.js'

/**
 * Messages renvoyés par l'API (contrat de plan.md et ESIGN-05).
 */
export const NOT_FOUND = { message: 'Ressource introuvable.' }
export const SEANCE_CLOSED = { message: 'La séance est clôturée.' }
export const ALREADY_VALIDATED = {
  message: "L'appel est déjà validé. Pour changer un statut, faites une correction.",
}
export const STUDENT_NOT_ENROLLED = {
  message: "Un des apprenants n'est pas inscrit dans la classe de cette séance.",
}

export function rollCallUrl(seanceId: number | string) {
  return `/api/seances/${seanceId}/roll-call`
}

export function validateUrl(seanceId: number | string) {
  return `${rollCallUrl(seanceId)}/validate`
}

/** GET du suivi de l'appel ; sans `user`, la requête est anonyme. */
export function getRollCall(client: ApiClient, seanceId: number | string, user?: User) {
  const request = client.get(rollCallUrl(seanceId))
  return user ? request.loginAs(user) : request
}

export function liveUrl(seanceId: number | string) {
  return `/api/seances/${seanceId}/live`
}

/** GET du suivi en direct (ESIGN-08) ; sans `user`, la requête est anonyme. */
export function getLive(client: ApiClient, seanceId: number | string, user?: User) {
  const request = client.get(liveUrl(seanceId))
  return user ? request.loginAs(user) : request
}

/** PUT des statuts avec un jeton CSRF valide ; sans `user`, la requête est anonyme. */
export function putRollCall(
  client: ApiClient,
  seanceId: number | string,
  body: object,
  user?: User
) {
  const request = client.put(rollCallUrl(seanceId)).json(body).withCsrfToken()
  return user ? request.loginAs(user) : request
}

/** POST de validation avec un jeton CSRF valide ; sans `user`, la requête est anonyme. */
export function postValidate(
  client: ApiClient,
  seanceId: number | string,
  user?: User,
  body: object = {}
) {
  const request = client.post(validateUrl(seanceId)).json(body).withCsrfToken()
  return user ? request.loginAs(user) : request
}

/**
 * PUT envoyé par un vrai navigateur de test (session par cookie).
 * `xsrfToken` comme pour TestBrowser : absent = jeton du cookie, `null` = aucun en-tête.
 * TestBrowser n'a pas de méthode PUT : on réutilise ses cookies.
 */
export async function putAsBrowser(
  browser: TestBrowser,
  path: string,
  body: object,
  xsrfToken?: string | null
) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Cookie': Object.entries(browser.cookies())
      .map(([name, value]) => `${name}=${value}`)
      .join('; '),
  }
  const token = xsrfToken === undefined ? browser.cookie(XSRF_COOKIE) : xsrfToken
  if (token) headers['X-XSRF-TOKEN'] = token

  const response = await fetch(`http://${env.get('HOST')}:${env.get('PORT')}${path}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(body),
  })
  return { status: response.status, body: await response.json() }
}
