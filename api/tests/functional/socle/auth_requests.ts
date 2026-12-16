import type { ApiClient } from '@japa/api-client'

export const INVALID_CREDENTIALS = { message: 'E-mail ou mot de passe incorrect.' }
export const DISABLED_ACCOUNT = { message: "Ce compte est désactivé. Contactez l'administration." }
export const NOT_LOGGED_IN = { message: 'Vous devez être connecté.' }
export const INVALID_CSRF = { message: 'Jeton de sécurité invalide. Rechargez la page.' }
export const ACCESS_DENIED = { message: 'Accès refusé.' }

/**
 * Clés exactes de l'utilisateur renvoyé par l'API (contrat de plan.md, section 4).
 */
export const API_USER_KEYS = ['email', 'firstName', 'id', 'lastName', 'role']

/**
 * POST /api/auth/login avec un jeton CSRF valide (client Japa).
 */
export function postLogin(client: ApiClient, email: string, password: string) {
  return client.post('/api/auth/login').json({ email, password }).withCsrfToken()
}
