import env from '#start/env'
import app from '@adonisjs/core/services/app'
import { defineConfig, stores } from '@adonisjs/session'

const sessionConfig = defineConfig({
  enabled: true,

  /**
   * Nom du cookie qui porte l'identifiant de session.
   */
  cookieName: 'adonis-session',

  /**
   * Le cookie survit à la fermeture du navigateur (durée : `age`).
   */
  clearWithBrowser: false,

  /**
   * Durée de vie d'une session sans activité : un jour, prolongée à chaque requête.
   */
  age: '1d',

  cookie: {
    path: '/',

    /**
     * Le JavaScript de la page ne peut pas lire le cookie de session
     * (une faille XSS ne peut pas voler la session).
     */
    httpOnly: true,

    /**
     * Cookie envoyé seulement en HTTPS. Désactivé en dev (HTTP) ; voir .env.example.
     */
    secure: env.get('SESSION_COOKIE_SECURE', app.inProduction),

    /**
     * Pas envoyé par les requêtes d'écriture venant d'un autre site.
     */
    sameSite: 'lax',
  },

  /**
   * `database` : la session est détruite côté serveur à la déconnexion.
   * `memory` : pour les tests (exigé par `loginAs`).
   */
  store: env.get('SESSION_DRIVER', 'database'),

  stores: {
    cookie: stores.cookie(),
    database: stores.database(),
  },
})

export default sessionConfig
