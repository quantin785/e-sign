/** Routes de l'emploi du temps formateur (Zone B). */
import type { RouteObject } from 'react-router'
import { PlanningPage } from '../pages/formateur/planning/PlanningPage'
import { SeanceDetailPage } from '../pages/formateur/planning/SeanceDetailPage'

export const planningRoutes: RouteObject[] = [
  { path: '/formateur', element: <PlanningPage /> },
  { path: '/formateur/seances/:id', element: <SeanceDetailPage /> },
]
