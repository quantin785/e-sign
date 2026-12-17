import env from '#start/env'

/**
 * Durée d'un code QR par défaut, en secondes : le code affiché au tableau change à ce rythme.
 */
const DEFAULT_ROTATION_SECONDS = 30

/**
 * Valide la durée lue dans QR_ROTATION_SECONDS (30 s si la variable est absente).
 *
 * @throws Error si la valeur n'est pas un entier strictement positif
 */
export function parseRotationSeconds(value?: number): number {
  if (value === undefined) return DEFAULT_ROTATION_SECONDS
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error('QR_ROTATION_SECONDS doit être un nombre entier de secondes supérieur à 0')
  }
  return value
}

/**
 * Durée d'un code QR, lue une seule fois au démarrage.
 */
export const rotationSeconds = parseRotationSeconds(env.get('QR_ROTATION_SECONDS'))
