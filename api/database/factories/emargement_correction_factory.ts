import factory from '@adonisjs/lucid/factories'
import EmargementCorrection from '#models/emargement_correction'

/**
 * Corrections de test : passage de `ABSENT` à `LATE` avec un motif.
 * `emargementId` et `changedBy` sont à fournir avec `merge`.
 */
export const EmargementCorrectionFactory = factory
  .define(EmargementCorrection, async () => {
    return {
      field: 'status' as const,
      oldValue: 'ABSENT' as const,
      newValue: 'LATE' as const,
      reason: "Arrivé après l'appel",
    }
  })
  .build()
