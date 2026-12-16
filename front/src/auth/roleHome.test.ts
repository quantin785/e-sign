import { describe, expect, it } from 'vitest'
import { getHomePathForRole } from './roleHome'

describe('auth/roleHome — getHomePathForRole', () => {
  it.each([
    ['ADMIN', '/admin'],
    ['FORMATEUR', '/formateur'],
    ['APPRENANT', '/apprenant'],
  ] as const)('T19 — le rôle %s a pour accueil %s', (role, expectedPath) => {
    const path = getHomePathForRole(role)

    expect(path).toBe(expectedPath)
  })
})
