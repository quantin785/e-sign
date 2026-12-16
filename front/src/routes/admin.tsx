/**
 * Routes de l'espace administrateur (zone B), sous le layout admin (accès : admin).
 * Les chemins sont absolus et commencent par `/admin`.
 */
import type { RouteObject } from 'react-router'
import { ComingSoonPage } from '../pages/ComingSoonPage'

export const adminRoutes: RouteObject[] = [
  // Page provisoire, remplacée par ESIGN-11.
  { path: '/admin', element: <ComingSoonPage title="Planning des séances" /> },
]
