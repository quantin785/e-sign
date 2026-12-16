import { describe, expect, it } from 'vitest'
import { getSafeRedirect } from './redirect'

describe('utils/redirect — getSafeRedirect', () => {
  it.each(['/scan?seance=1&code=abc', '/formateur/seances/3?onglet=appel', '/admin', '/apprenant/historique'])(
    'T17 — accepte le chemin interne %s tel quel',
    (path) => {
      const result = getSafeRedirect(path)

      expect(result).toBe(path)
    },
  )

  it.each([
    null,
    undefined,
    '',
    'https://evil.com',
    'http://evil.com/admin',
    '//evil.com',
    '/\\evil.com',
    '\\\\evil.com',
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    'evil.com',
    'admin',
    ' //evil.com',
    '/\t/evil.com',
  ])('T18 — refuse la valeur externe, vide ou douteuse %j', (value) => {
    const result = getSafeRedirect(value)

    expect(result).toBeNull()
  })
})
