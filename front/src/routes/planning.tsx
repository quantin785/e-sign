/**
 * Routes de l'emploi du temps formateur (zone B), sous le layout formateur
 * (accès : formateur et admin). Les chemins sont absolus.
 * URLs du contrat : `/formateur`, `/formateur/seances/:id`.
 */
import type { RouteObject } from 'react-router'
import { ComingSoonPage } from '../pages/ComingSoonPage'

export const planningRoutes: RouteObject[] = [
  // Page provisoire, remplacée par ESIGN-04.
  { path: '/formateur', element: <ComingSoonPage title="Mon emploi du temps" /> },
]
