import { defineConfig, stores } from '@adonisjs/limiter'

/**
 * Store mémoire : une seule instance de l'API, aucune table à créer.
 * Limite assumée : compteurs perdus au redémarrage.
 */
const limiterConfig = defineConfig({
  default: 'memory',
  stores: {
    memory: stores.memory({}),
  },
})

export default limiterConfig

declare module '@adonisjs/limiter/types' {
  export interface LimitersList extends InferLimiters<typeof limiterConfig> {}
}
