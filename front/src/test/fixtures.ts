/**
 * Données et simulations partagées par les tests du front :
 * un utilisateur par rôle (conforme au contrat), un faux `fetch` et un faux `location.assign`.
 */
import { vi } from 'vitest'
import type { User } from '../api/types'

export const adminUser: User = {
  id: 1,
  email: 'admin@esign.fr',
  firstName: 'Sophie',
  lastName: 'Durand',
  role: 'ADMIN',
}

export const trainerUser: User = {
  id: 2,
  email: 'f1@esign.fr',
  firstName: 'Claire',
  lastName: 'Martin',
  role: 'FORMATEUR',
}

export const studentUser: User = {
  id: 3,
  email: 'a1@esign.fr',
  firstName: 'Lucas',
  lastName: 'Bernard',
  role: 'APPRENANT',
}

export const NETWORK_ERROR_MESSAGE = 'Connexion impossible. Vérifiez votre réseau et réessayez.'

/** Une réponse simulée : une fonction, pour créer un `Response` neuf à chaque appel. */
export type Reply = () => Response | Promise<Response>

/** Réponse JSON avec le statut donné. */
export function json(status: number, body: unknown): Reply {
  return () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
}

/** Réponse sans corps (204 par défaut). */
export function noContent(status = 204): Reply {
  return () => new Response(null, { status })
}

/** Erreur réseau : `fetch` est rejeté, comme quand le serveur est injoignable. */
export function networkError(): Reply {
  return () => Promise.reject(new TypeError('Failed to fetch'))
}

/**
 * Réponse qui reste en attente tant que le test n'appelle pas `resolveWith`.
 * Sert à observer l'interface pendant un chargement ou un envoi.
 */
export function pendingReply() {
  let resolveResponse: (response: Response) => void = () => {}
  const promise = new Promise<Response>((resolve) => {
    resolveResponse = resolve
  })

  return {
    reply: (() => promise) as Reply,
    resolveWith: (makeResponse: Reply) => Promise.resolve(makeResponse()).then(resolveResponse),
  }
}

/** Requête reçue par le faux `fetch`, sous une forme facile à vérifier. */
export type RecordedRequest = {
  method: string
  url: string
  headers: Headers
  body: unknown
  credentials: RequestCredentials | undefined
}

/**
 * Remplace `fetch` par une simulation.
 * Les clés sont `'MÉTHODE /api/chemin'` (sans query). Une liste de réponses est
 * consommée dans l'ordre, la dernière est ensuite répétée.
 * `GET /api/health` répond `200 { ok: true }` s'il n'est pas précisé ;
 * toute autre route non prévue répond 404, pour repérer un appel inattendu.
 */
export function mockFetch(routes: Record<string, Reply | Reply[]>) {
  const callCountByRoute = new Map<string, number>()

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const { method, url } = toRecordedRequest(input, init)
    const routeKey = `${method} ${url.split('?')[0]}`
    const replies = routes[routeKey] ?? defaultReply(routeKey)
    const replyList = Array.isArray(replies) ? replies : [replies]
    const callIndex = callCountByRoute.get(routeKey) ?? 0
    callCountByRoute.set(routeKey, callIndex + 1)

    return replyList[Math.min(callIndex, replyList.length - 1)]()
  })

  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function defaultReply(routeKey: string): Reply {
  if (routeKey === 'GET /api/health') return json(200, { ok: true })
  return json(404, { message: `Route non simulée : ${routeKey}` })
}

function toRecordedRequest(input: RequestInfo | URL, init?: RequestInit): RecordedRequest {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  return {
    method: (init?.method ?? 'GET').toUpperCase(),
    url,
    headers: new Headers(init?.headers),
    body: init?.body,
    credentials: init?.credentials,
  }
}

/** Liste des requêtes reçues par le faux `fetch`, dans l'ordre. */
export function getRequests(fetchMock: ReturnType<typeof mockFetch>): RecordedRequest[] {
  return fetchMock.mock.calls.map(([input, init]) => toRecordedRequest(input, init))
}

/** Requêtes reçues pour une route donnée, ex. `'POST /api/auth/login'`. */
export function getRequestsTo(fetchMock: ReturnType<typeof mockFetch>, routeKey: string) {
  return getRequests(fetchMock).filter(
    (request) => `${request.method} ${request.url.split('?')[0]}` === routeKey,
  )
}

/** Pose le cookie CSRF tel que Shield le ferait (valeur déjà encodée). */
export function setXsrfCookie(encodedValue: string) {
  document.cookie = `XSRF-TOKEN=${encodedValue}; path=/`
}

/**
 * jsdom n'implémente pas `location.assign` : on le remplace par un espion,
 * avec le chemin et la query courants voulus (ex. `/formateur/seances/3?onglet=appel`).
 */
export function stubLocation(pathAndQuery = '/') {
  window.history.pushState({}, '', pathAndQuery)
  const assign = vi.fn()
  vi.stubGlobal('location', { ...window.location, assign, replace: vi.fn() })
  return assign
}
