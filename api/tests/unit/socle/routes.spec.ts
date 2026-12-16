import { test } from '@japa/runner'
import router from '@adonisjs/core/services/router'

test.group('Structure des routes', () => {
  test('U33 — Contrat API : l’API ne déclare que les 4 routes du socle (les 5 fichiers de zone sont vides)', ({
    assert,
  }) => {
    // Sans effet si le serveur de test a déjà enregistré les routes.
    router.commit()

    const apiRoutes = Object.values(router.toJSON())
      .flat()
      .filter((route) => route.pattern.startsWith('/api'))
      .map(
        (route) =>
          `${route.methods.filter((method) => method !== 'HEAD').join(',')} ${route.pattern}`
      )
      .sort()

    // Les routes de tests/bootstrap.ts sont sous /__test, hors de /api.
    assert.deepEqual(apiRoutes, [
      'GET /api/health',
      'GET /api/me',
      'POST /api/auth/login',
      'POST /api/auth/logout',
    ])
  })
})
