/**
 * Préparation commune à tous les tests Vitest du front.
 */
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// Fuseau volontairement loin de Paris : les dates doivent s'afficher à l'heure de Paris
// quel que soit le fuseau de la machine (poste, conteneur, CI).
process.env.TZ = 'America/New_York'

afterEach(() => {
  cleanup()
  document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
  sessionStorage.clear()
  window.history.pushState({}, '', '/')
})
