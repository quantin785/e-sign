import { test } from '@japa/runner'
import { parseRotationSeconds, rotationSeconds } from '#config/qr'

test.group('config/qr : QR_ROTATION_SECONDS', () => {
  test('T1 — une valeur entière positive est acceptée ; l’absence de valeur donne 30', ({
    assert,
  }) => {
    const values = [undefined, 30, 1, 45]

    const results = values.map((value) => parseRotationSeconds(value))

    assert.deepEqual(results, [30, 30, 1, 45])
    assert.equal(rotationSeconds, 30)
  })

  test('T2 — une valeur nulle, négative ou non entière est refusée au démarrage', ({ assert }) => {
    const invalidValues = [0, -30, 1.5, Number.NaN]

    invalidValues.forEach((value) => {
      assert.throws(() => parseRotationSeconds(value), /QR_ROTATION_SECONDS/)
    })
  })
})
