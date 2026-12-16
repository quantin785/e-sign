/**
 * Client HTTP unique du front : c'est le SEUL endroit qui appelle `fetch`.
 *
 * - La session est dans un cookie `httpOnly` : on se contente d'envoyer les cookies
 *   (`credentials: 'include'`), le JavaScript ne voit jamais la session.
 * - Les écritures portent le jeton CSRF de Shield (cookie `XSRF-TOKEN` recopié
 *   dans l'en-tête `X-XSRF-TOKEN`).
 * - Toute erreur devient une `ApiError` avec un message en français.
 */

export const API_PREFIX = '/api'
export const LOGIN_PATH = '/login'
export const XSRF_COOKIE_NAME = 'XSRF-TOKEN'
export const XSRF_HEADER_NAME = 'X-XSRF-TOKEN'
export const NETWORK_ERROR_MESSAGE = 'Connexion impossible. Vérifiez votre réseau et réessayez.'
export const TOO_MANY_ATTEMPTS_MESSAGE = 'Trop de tentatives. Réessayez dans quelques minutes.'

/** Statuts HTTP utilisés par le front. `NETWORK_ERROR` (0) : aucune réponse du serveur. */
export const HTTP_STATUS = {
  NETWORK_ERROR: 0,
  NO_CONTENT: 204,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  UNPROCESSABLE_ENTITY: 422,
  TOO_MANY_REQUESTS: 429,
  /** Premier statut d'erreur serveur (5xx). */
  SERVER_ERROR: 500,
} as const

const SERVER_ERROR_MESSAGE = 'Le serveur rencontre un problème. Réessayez dans quelques instants.'
const DEFAULT_ERROR_MESSAGE = 'Une erreur est survenue. Réessayez.'

/** Messages affichés quand l'API ne fournit pas de `message`. */
const FALLBACK_MESSAGES: Record<number, string> = {
  [HTTP_STATUS.UNAUTHORIZED]: 'Votre session a expiré. Reconnectez-vous.',
  [HTTP_STATUS.FORBIDDEN]: "Vous n'avez pas le droit de faire cette action.",
  [HTTP_STATUS.NOT_FOUND]: 'Élément introuvable.',
  [HTTP_STATUS.UNPROCESSABLE_ENTITY]: 'Certaines informations sont invalides.',
  [HTTP_STATUS.TOO_MANY_REQUESTS]: TOO_MANY_ATTEMPTS_MESSAGE,
}

type FieldError = { field: string; message: string }

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export type RequestOptions = {
  body?: unknown
  /** `false` pour les appels qui gèrent eux-mêmes le 401 (`GET /me`, connexion, déconnexion). */
  shouldRedirectOnUnauthorized?: boolean
}

/** Erreur levée pour toute réponse non 2xx ou toute erreur réseau (statut 0). */
export class ApiError extends Error {
  readonly status: number
  /** Erreurs de validation par champ, ex. `{ email: "L'email est invalide." }`. */
  readonly fieldErrors: Record<string, string>
  /** `true` si le message vient de l'API, `false` s'il s'agit du message de repli. */
  readonly hasApiMessage: boolean

  constructor(status: number, message: string, fieldErrors: Record<string, string> = {}, hasApiMessage = false) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fieldErrors = fieldErrors
    this.hasApiMessage = hasApiMessage
  }
}

/**
 * Envoie une requête à l'API et renvoie le corps JSON de la réponse
 * (`undefined` si la réponse est vide, ex. 204).
 *
 * @param path chemin sans le préfixe, ex. `/me` pour `/api/me`
 * @throws ApiError si la réponse n'est pas 2xx ou si le réseau est indisponible
 */
export async function apiRequest<T = unknown>(method: HttpMethod, path: string, options: RequestOptions = {}): Promise<T> {
  const { body, shouldRedirectOnUnauthorized = true } = options
  const headers: Record<string, string> = { Accept: 'application/json' }

  if (method !== 'GET') {
    headers[XSRF_HEADER_NAME] = await getXsrfToken()
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  const response = await sendRequest(method, path, headers, body)
  const responseBody = await readJsonBody(response)

  if (response.ok) return responseBody as T

  if (response.status === HTTP_STATUS.UNAUTHORIZED && shouldRedirectOnUnauthorized) {
    redirectToLogin()
  }
  throw toApiError(response.status, responseBody)
}

/** `GET` sur l'API. */
export function apiGet<T = unknown>(path: string, options?: Omit<RequestOptions, 'body'>) {
  return apiRequest<T>('GET', path, options)
}

/** `POST` sur l'API (corps optionnel, envoyé en JSON). */
export function apiPost<T = unknown>(path: string, body?: unknown, options?: Omit<RequestOptions, 'body'>) {
  return apiRequest<T>('POST', path, { ...options, body })
}

/** `PUT` sur l'API (corps envoyé en JSON). */
export function apiPut<T = unknown>(path: string, body?: unknown, options?: Omit<RequestOptions, 'body'>) {
  return apiRequest<T>('PUT', path, { ...options, body })
}

/** `PATCH` sur l'API (corps envoyé en JSON). */
export function apiPatch<T = unknown>(path: string, body?: unknown, options?: Omit<RequestOptions, 'body'>) {
  return apiRequest<T>('PATCH', path, { ...options, body })
}

/** `DELETE` sur l'API. */
export function apiDelete<T = unknown>(path: string, options?: Omit<RequestOptions, 'body'>) {
  return apiRequest<T>('DELETE', path, options)
}

async function sendRequest(method: HttpMethod, path: string, headers: Record<string, string>, body: unknown) {
  try {
    return await fetch(API_PREFIX + path, {
      method,
      credentials: 'include',
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(HTTP_STATUS.NETWORK_ERROR, NETWORK_ERROR_MESSAGE)
  }
}

/**
 * Renvoie le jeton CSRF. S'il n'y a pas encore de cookie (première visite),
 * un `GET /api/health` le fait poser par Shield.
 */
async function getXsrfToken(): Promise<string> {
  const token = readCookie(XSRF_COOKIE_NAME)
  if (token !== null) return token

  await apiRequest('GET', '/health', { shouldRedirectOnUnauthorized: false })
  return readCookie(XSRF_COOKIE_NAME) ?? ''
}

function readCookie(name: string): string | null {
  const prefix = `${name}=`
  const cookie = document.cookie.split('; ').find((entry) => entry.startsWith(prefix))
  if (!cookie) return null

  const value = cookie.slice(prefix.length)
  if (value === '') return null
  // Shield encode la valeur du cookie : l'en-tête attend la valeur décodée.
  return decodeURIComponent(value)
}

/** Lit le corps en JSON ; un corps vide ou non JSON (page HTML d'un proxy) donne `undefined`. */
async function readJsonBody(response: Response): Promise<unknown> {
  if (response.status === HTTP_STATUS.NO_CONTENT) return undefined

  const text = await response.text()
  if (text === '') return undefined
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

function toApiError(status: number, body: unknown): ApiError {
  const apiMessage = readApiMessage(body)
  const message = apiMessage ?? getFallbackMessage(status)
  return new ApiError(status, message, readFieldErrors(body), apiMessage !== null)
}

function readApiMessage(body: unknown): string | null {
  if (typeof body !== 'object' || body === null) return null

  const message = (body as Partial<{ message: unknown }>).message
  return typeof message === 'string' && message.trim() !== '' ? message : null
}

function readFieldErrors(body: unknown): Record<string, string> {
  const errors = typeof body === 'object' && body !== null ? (body as { errors?: unknown }).errors : undefined
  if (!Array.isArray(errors)) return {}

  const fieldErrors: Record<string, string> = {}
  for (const error of errors as unknown[]) {
    if (isFieldError(error)) fieldErrors[error.field] = error.message
  }
  return fieldErrors
}

/** Une erreur de validation rattachée à un champ ; les erreurs sans `field` sont ignorées. */
function isFieldError(error: unknown): error is FieldError {
  if (typeof error !== 'object' || error === null) return false

  const { field, message } = error as Partial<Record<keyof FieldError, unknown>>
  return typeof field === 'string' && typeof message === 'string'
}

function getFallbackMessage(status: number): string {
  if (status >= HTTP_STATUS.SERVER_ERROR) return SERVER_ERROR_MESSAGE
  return FALLBACK_MESSAGES[status] ?? DEFAULT_ERROR_MESSAGE
}

/**
 * Session expirée : on recharge la page de connexion en gardant l'adresse courante,
 * pour y revenir après la connexion. Le rechargement complet remet l'état à zéro.
 */
function redirectToLogin() {
  const { pathname, search } = window.location
  // Anti-boucle : on est déjà sur la page de connexion.
  if (pathname === LOGIN_PATH) return

  window.location.assign(`${LOGIN_PATH}?redirect=${encodeURIComponent(pathname + search)}`)
}
