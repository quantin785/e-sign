import { describe, expect, it } from 'vitest'
import { formatDate, formatDateTime, formatTime, formatTimeRange } from './dates'

// La machine de test est réglée sur New York (src/test/setup.ts) : les résultats
// attendus sont ceux de Paris, ce qui prouve que le fuseau de la machine est ignoré.
describe('utils/dates', () => {
  it("T20 — heure d'hiver : 08:30 UTC s'affiche jeudi 17 décembre 2026 à 09:30", () => {
    const instant = '2026-12-17T08:30:00Z'

    const date = formatDate(instant)
    const time = formatTime(instant)

    expect(date).toBe('jeudi 17 décembre 2026')
    expect(time).toBe('09:30')
  })

  it("T21 — heure d'été : 08:30 UTC s'affiche 10:30", () => {
    const time = formatTime('2026-07-01T08:30:00Z')

    expect(time).toBe('10:30')
  })

  it('T22 — le jour est celui de Paris, pas celui de la machine', () => {
    const instant = '2026-12-16T23:30:00Z'

    const date = formatDate(instant)
    const time = formatTime(instant)

    expect(date).toBe('jeudi 17 décembre 2026')
    expect(time).toBe('00:30')
  })

  it("T23 — changement d'heure du 29 mars 2026 : 00:30 UTC donne 01:30, 01:30 UTC donne 03:30", () => {
    const beforeChange = formatTime('2026-03-29T00:30:00Z')
    const afterChange = formatTime('2026-03-29T01:30:00Z')

    expect(beforeChange).toBe('01:30')
    expect(afterChange).toBe('03:30')
  })

  it('T24 — formatDateTime contient la date et l’heure de Paris', () => {
    const dateTime = formatDateTime('2026-12-17T08:30:00Z')

    expect(dateTime).toContain('jeudi 17 décembre 2026')
    expect(dateTime).toContain('09:30')
  })

  it('T24 — formatTimeRange contient le début puis la fin', () => {
    const range = formatTimeRange('2026-12-17T08:30:00Z', '2026-12-17T10:00:00Z')

    expect(range).toMatch(/09:30.*11:00/)
  })
})
