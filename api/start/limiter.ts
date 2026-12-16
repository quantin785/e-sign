/*
|--------------------------------------------------------------------------
| Limiteurs anti-abus
|--------------------------------------------------------------------------
|
| Compteurs en mémoire (config/limiter.ts) : une seule instance de l'API.
|
*/

import limiter from '@adonisjs/limiter/services/main'

/**
 * Nombre d'échecs de connexion tolérés dans la fenêtre, pour un même e-mail + IP.
 */
export const LOGIN_MAX_FAILURES = 5

/**
 * Connexion : 5 échecs en 1 minute bloquent ce couple e-mail + IP pendant 5 minutes.
 * Utilisé par AuthService avec `penalize` : seuls les échecs comptent,
 * et une connexion réussie remet le compteur à zéro.
 */
export const loginThrottle = limiter.use({
  requests: LOGIN_MAX_FAILURES,
  duration: '1 minute',
  blockDuration: '5 minutes',
})
