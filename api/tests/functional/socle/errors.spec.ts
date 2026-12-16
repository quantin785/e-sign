import { test } from '@japa/runner'

test.group('Format des erreurs', () => {
  test('F20 — Format des erreurs : route inconnue → 404 { message } en JSON, même sans Accept: application/json', async ({
    client,
    assert,
  }) => {
    const response = await client.get('/api/inexistant').header('Accept', 'text/html')

    response.assertStatus(404)
    assert.include(response.header('content-type'), 'application/json')
    assert.deepEqual(Object.keys(response.body()), ['message'])
    assert.isString(response.body().message)
    assert.isNotEmpty(response.body().message)
  })

  test('F21 — Format des erreurs : erreur inattendue → 500 { message } en JSON', async ({
    client,
    assert,
  }) => {
    // Route de test déclarée dans tests/bootstrap.ts, qui lève une Error('détail interne').
    const response = await client.get('/__test/boom').header('Accept', 'text/html')

    response.assertStatus(500)
    assert.include(response.header('content-type'), 'application/json')
    assert.property(response.body(), 'message')
    assert.isString(response.body().message)
  })
})
