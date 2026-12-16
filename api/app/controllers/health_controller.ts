/**
 * État de l'API, pour le healthcheck Docker et le front.
 */
export default class HealthController {
  /**
   * GET /api/health → 200 { ok: true }, sans authentification.
   */
  async check() {
    return { ok: true }
  }
}
