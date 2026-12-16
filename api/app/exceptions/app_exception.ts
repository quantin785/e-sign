import { Exception } from '@adonisjs/core/exceptions'

/**
 * Erreur métier de l'application : son message, en français, est renvoyé tel quel
 * au client par app/exceptions/handler.ts. Les exceptions des deux zones en héritent,
 * avec un `static status` (4xx) et un `static message`.
 */
export default class AppException extends Exception {}
