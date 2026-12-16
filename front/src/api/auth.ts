/**
 * Appels d'authentification : connexion, déconnexion et utilisateur courant.
 * Aucun de ces appels ne redirige sur 401 : c'est l'interface qui décide quoi afficher.
 */
import { ApiError, HTTP_STATUS, apiGet, apiPost } from './client'
import type { User, UserResponse } from './types'

/**
 * Ouvre une session avec l'email et le mot de passe.
 * @returns l'utilisateur connecté
 * @throws ApiError 401 (identifiants incorrects, compte désactivé), 429 (trop d'essais)
 */
export async function login(email: string, password: string): Promise<User> {
  const response = await apiPost<UserResponse>('/auth/login', { email, password }, { shouldRedirectOnUnauthorized: false })
  return response.user
}

/** Ferme la session côté serveur. */
export async function logout(): Promise<void> {
  await apiPost('/auth/logout', undefined, { shouldRedirectOnUnauthorized: false })
}

/**
 * Renvoie l'utilisateur de la session, ou `null` s'il n'y a pas de session (401).
 * @throws ApiError pour toute autre erreur (réseau, serveur)
 */
export async function getCurrentUser(): Promise<User | null> {
  try {
    const response = await apiGet<UserResponse>('/me', { shouldRedirectOnUnauthorized: false })
    return response.user
  } catch (error) {
    if (error instanceof ApiError && error.status === HTTP_STATUS.UNAUTHORIZED) return null
    throw error
  }
}
