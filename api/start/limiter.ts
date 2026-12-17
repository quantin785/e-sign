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

/** Scans tolérés par minute et par apprenant (R9). */
export const SCAN_MAX_PER_MINUTE = 5

/** Signatures tolérées par minute et par apprenant (renvois après une erreur de tracé). */
export const SIGN_MAX_PER_MINUTE = 10

/**
 * Scan du QR : 5 requêtes par minute et par apprenant, refusées ou non (429 au-delà).
 * À placer après `middleware.auth()` : la clé est toujours un utilisateur connecté.
 */
export const scanThrottle = limiter.define('scan', (ctx) => {
  return limiter
    .allowRequests(SCAN_MAX_PER_MINUTE)
    .every('1 minute')
    .usingKey(`scan_${ctx.auth.getUserOrFail().id}`)
})

/**
 * Signature : 10 requêtes par minute et par apprenant (429 au-delà).
 * À placer après `middleware.auth()` : la clé est toujours un utilisateur connecté.
 */
export const signThrottle = limiter.define('sign', (ctx) => {
  return limiter
    .allowRequests(SIGN_MAX_PER_MINUTE)
    .every('1 minute')
    .usingKey(`sign_${ctx.auth.getUserOrFail().id}`)
})
