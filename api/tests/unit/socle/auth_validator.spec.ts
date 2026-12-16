import { test } from '@japa/runner'
import { loginValidator } from '#validators/auth_validator'

test.group('loginValidator', () => {
  test("U11 — Connexion : l'e-mail est normalisé (espaces retirés, minuscules)", async ({
    assert,
  }) => {
    const input = { email: '  Admin@ESIGN.Test ', password: '  p ' }

    const output = await loginValidator.validate(input)

    assert.equal(output.email, 'admin@esign.test')
    // Le mot de passe est vérifié tel quel : aucune normalisation.
    assert.equal(output.password, '  p ')
  })
})
