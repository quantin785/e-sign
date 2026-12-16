import factory from '@adonisjs/lucid/factories'
import Emargement from '#models/emargement'

/**
 * Émargements de test : apprenant marqué `PRESENT` à l'appel, pas encore signé.
 * `seanceId` et `userId` sont à fournir avec `merge`.
 */
export const EmargementFactory = factory
  .define(Emargement, async () => {
    return {
      status: 'PRESENT' as const,
      finalStatus: null,
      signedAt: null,
      signature: null,
      method: null,
    }
  })
  .build()
