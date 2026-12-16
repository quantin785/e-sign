/**
 * Routes de l'espace apprenant (zone B), sous le layout apprenant (accès : apprenant).
 * Les chemins sont absolus. URLs du contrat : `/apprenant`, `/apprenant/historique`.
 */
import type { RouteObject } from 'react-router'
import { ComingSoonPage } from '../pages/ComingSoonPage'

export const studentRoutes: RouteObject[] = [
  // Page provisoire, remplacée par ESIGN-14.
  { path: '/apprenant', element: <ComingSoonPage title="Mon espace" /> },
]
