/*
|--------------------------------------------------------------------------
| HTTP kernel file
|--------------------------------------------------------------------------
|
| Enregistre les middlewares du serveur et du routeur.
|
*/

import router from '@adonisjs/core/services/router'
import server from '@adonisjs/core/services/server'

/**
 * Transforme toute erreur en réponse JSON { message } ou { errors }.
 */
server.errorHandler(() => import('#exceptions/handler'))

/**
 * Middlewares de toutes les requêtes, même sans route (404).
 * Le premier force les réponses d'erreur en JSON, quel que soit l'en-tête Accept.
 */
server.use([
  () => import('#middleware/force_json_response_middleware'),
  () => import('#middleware/container_bindings_middleware'),
  () => import('@adonisjs/cors/cors_middleware'),
])

/**
 * Middlewares des requêtes qui correspondent à une route :
 * corps de la requête, session, CSRF (Shield), authentification, droits (Bouncer).
 */
router.use([
  () => import('@adonisjs/core/bodyparser_middleware'),
  () => import('@adonisjs/session/session_middleware'),
  () => import('@adonisjs/shield/shield_middleware'),
  () => import('@adonisjs/auth/initialize_auth_middleware'),
  () => import('#middleware/initialize_bouncer_middleware'),
])

/**
 * Middlewares nommés, à poser sur les routes.
 * `auth` : utilisateur connecté et compte actif, sinon 401.
 */
export const middleware = router.named({
  auth: () => import('#middleware/auth_middleware'),
})
