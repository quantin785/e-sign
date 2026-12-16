import env from '#start/env'
import app from '@adonisjs/core/services/app'
import { defineConfig } from '@adonisjs/shield'

const shieldConfig = defineConfig({
  /**
   * Configure CSP policies for your app. Refer documentation
   * to learn more.
   */
  csp: {
    /**
     * Enable the Content-Security-Policy header.
     */
    enabled: false,

    /**
     * Per-resource CSP directives.
     */
    directives: {},

    /**
     * Report violations without blocking resources.
     */
    reportOnly: false,
  },

  /**
   * Configure CSRF protection options. Refer documentation
   * to learn more.
   */
  csrf: {
    /**
     * Vérification CSRF sur toute écriture, y compris POST /api/auth/login
     * (empêche de connecter la victime au compte d'un attaquant).
     */
    enabled: true,

    /**
     * Aucune exception : toutes les écritures passent par le front.
     */
    exceptRoutes: [],

    /**
     * Cookie XSRF-TOKEN lisible par le JavaScript du front, qui le renvoie
     * dans l'en-tête X-XSRF-TOKEN.
     */
    enableXsrfCookie: true,

    /**
     * Mêmes réglages que le cookie de session (config/session.ts) : `Secure` selon
     * SESSION_COOKIE_SECURE, et même durée, sinon un onglet resté ouvert perdrait son jeton.
     */
    cookieOptions: {
      secure: env.get('SESSION_COOKIE_SECURE', app.inProduction),
      maxAge: '1d',
    },

    /**
     * HTTP methods protected by CSRF validation.
     */
    methods: ['POST', 'PUT', 'PATCH', 'DELETE'],
  },

  /**
   * Control how your website should be embedded inside
   * iframes.
   */
  xFrame: {
    /**
     * Enable the X-Frame-Options header.
     */
    enabled: true,

    /**
     * Block all framing attempts. Default value is DENY.
     */
    action: 'DENY',
  },

  /**
   * Force browser to always use HTTPS.
   */
  hsts: {
    /**
     * Enable the Strict-Transport-Security header.
     */
    enabled: true,

    /**
     * HSTS policy duration remembered by browsers.
     */
    maxAge: '180 days',
  },

  /**
   * Disable browsers from sniffing content types and rely only
   * on the response content-type header.
   */
  contentTypeSniffing: {
    /**
     * Enable X-Content-Type-Options: nosniff.
     */
    enabled: true,
  },
})

export default shieldConfig
