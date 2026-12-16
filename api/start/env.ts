/*
|--------------------------------------------------------------------------
| Environment variables service
|--------------------------------------------------------------------------
|
| Toutes les variables d'environnement sont validées ici, au démarrage.
| Le reste du code les lit avec `env.get(...)`, depuis les fichiers de config.
| La liste complète (sans secret) est dans `.env.example`.
|
*/

import { Env } from '@adonisjs/core/env'

/**
 * Longueur minimale de APP_KEY (clé de chiffrement des cookies et des sessions).
 */
const APP_KEY_MIN_LENGTH = 32

/**
 * Valide APP_KEY : requise, masquée dans les logs, assez longue.
 */
function appKeySchema(key: string, value?: string) {
  const appKey = Env.schema.secret()(key, value)
  if (appKey.release().length < APP_KEY_MIN_LENGTH) {
    throw new Error(`${key} doit contenir au moins ${APP_KEY_MIN_LENGTH} caractères`)
  }
  return appKey
}

export default await Env.create(new URL('../', import.meta.url), {
  // Node
  NODE_ENV: Env.schema.enum(['development', 'production', 'test'] as const),
  PORT: Env.schema.number(),
  HOST: Env.schema.string({ format: 'host' }),
  LOG_LEVEL: Env.schema.string(),

  // App
  APP_KEY: appKeySchema,
  APP_URL: Env.schema.string.optional({ format: 'url', tld: false }),

  // Session : `database` par défaut, `memory` pour les tests (config/session.ts)
  SESSION_DRIVER: Env.schema.enum.optional(['cookie', 'memory', 'database'] as const),
  // Cookie de session `Secure` : par défaut vrai en production seulement
  SESSION_COOKIE_SECURE: Env.schema.boolean.optional(),

  // Database
  DB_HOST: Env.schema.string({ format: 'host' }),
  DB_PORT: Env.schema.number(),
  DB_USER: Env.schema.string(),
  DB_PASSWORD: Env.schema.string.optional(),
  DB_DATABASE: Env.schema.string(),

  // QR tournant : durée d'un code (utilisée par ESIGN-06, 30 s par défaut)
  QR_ROTATION_SECONDS: Env.schema.number.optional(),
  // Déclarée par le compose mais pas utilisée par l'API (décision D9 de plan.md)
  QR_EXTEND_MINUTES: Env.schema.number.optional(),
})
