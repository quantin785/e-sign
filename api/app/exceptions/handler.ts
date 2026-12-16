import { type HttpContext, ExceptionHandler } from '@adonisjs/core/http'
import { errors as vineErrors } from '@vinejs/vine'
import { errors as limiterErrors } from '@adonisjs/limiter'
import AppException from '#exceptions/app_exception'

/**
 * Messages français des erreurs du framework, selon leur statut HTTP
 * (leur message d'origine est en anglais et peut contenir un détail technique).
 */
const MESSAGES_BY_STATUS: Record<number, string> = {
  400: 'Requête invalide.',
  401: 'Vous devez être connecté.',
  403: 'Accès refusé.',
  404: 'Ressource introuvable.',
  405: 'Méthode non autorisée.',
  413: 'Requête trop volumineuse.',
  422: 'Données invalides.',
  429: 'Trop de tentatives. Réessayez dans quelques minutes.',
}

/**
 * Le refus CSRF est un 403 particulier : le front doit recharger la page.
 */
const CSRF_ERROR_CODE = 'E_BAD_CSRF_TOKEN'
const CSRF_ERROR_MESSAGE = 'Jeton de sécurité invalide. Rechargez la page.'

/**
 * Message d'une autre erreur 4xx, ou d'une erreur inattendue : jamais de détail technique.
 */
const DEFAULT_CLIENT_ERROR_MESSAGE = 'Requête invalide.'
const INTERNAL_ERROR_MESSAGE = 'Une erreur est survenue. Réessayez plus tard.'

const INTERNAL_ERROR_STATUS = 500

type ErrorWithDetails = { status?: unknown; code?: unknown }

/**
 * Statut HTTP porté par l'erreur ; 500 si elle n'en a pas (erreur inattendue).
 */
function statusOf(error: ErrorWithDetails) {
  const isHttpStatus = typeof error.status === 'number' && error.status >= 400
  return isHttpStatus ? (error.status as number) : INTERNAL_ERROR_STATUS
}

/**
 * Message en français à renvoyer au client pour cette erreur.
 * Seules les exceptions de l'application (AppException) montrent leur propre message.
 */
function messageOf(error: unknown, status: number) {
  if (status >= INTERNAL_ERROR_STATUS) return INTERNAL_ERROR_MESSAGE
  if (error instanceof AppException) return error.message
  if ((error as ErrorWithDetails).code === CSRF_ERROR_CODE) return CSRF_ERROR_MESSAGE
  return MESSAGES_BY_STATUS[status] ?? DEFAULT_CLIENT_ERROR_MESSAGE
}

/**
 * Convertit toute erreur en réponse JSON :
 * - validation : 422 { errors: [{ field, message }] } ;
 * - toute autre erreur : { message }, en français (429 avec l'en-tête Retry-After).
 * Les erreurs 500 sont écrites dans les logs (avec leur pile) par `report`, hérité.
 */
export default class HttpExceptionHandler extends ExceptionHandler {
  async handle(error: unknown, ctx: HttpContext) {
    if (error instanceof vineErrors.E_VALIDATION_ERROR) {
      return this.#renderValidationError(error, ctx)
    }
    if (error instanceof limiterErrors.E_TOO_MANY_REQUESTS) {
      ctx.response.header('Retry-After', error.response.availableIn)
    }

    const status = statusOf((error ?? {}) as ErrorWithDetails)
    return ctx.response.status(status).send({ message: messageOf(error, status) })
  }

  /**
   * 422 : une entrée par champ invalide, sans le nom technique de la règle VineJS.
   */
  #renderValidationError(
    error: InstanceType<typeof vineErrors.E_VALIDATION_ERROR>,
    ctx: HttpContext
  ) {
    const messages = error.messages as { field: string; message: string }[]
    const errors = messages.map(({ field, message }) => ({ field, message }))
    return ctx.response.status(error.status).send({ errors })
  }
}
