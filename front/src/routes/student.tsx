/**
 * Routes de l'espace apprenant (zone B), sous le layout apprenant (accès : apprenant).
 * Les chemins sont absolus. URLs du contrat : `/apprenant`, `/apprenant/historique`.
 */
import type { RouteObject } from 'react-router'
import { ComingSoonPage } from '../pages/ComingSoonPage'
import { HistoryPage } from '../pages/apprenant/historique/HistoryPage'

export const studentRoutes: RouteObject[] = [
  { path: '/apprenant', element: <ComingSoonPage title="Mon espace" /> },
  { path: '/apprenant/historique', element: <HistoryPage /> },
]
