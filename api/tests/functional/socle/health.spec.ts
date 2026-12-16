import { test } from '@japa/runner'

test.group('GET /api/health', () => {
  test('F17 — Santé de l’API : GET /api/health sans authentification', async ({ client }) => {
    const response = await client.get('/api/health')

    response.assertStatus(200)
    response.assertBody({ ok: true })
  })
})
