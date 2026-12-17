/**
 * Routes de l'espace administrateur (zone B), sous le layout admin (accès : admin).
 * Les chemins sont absolus et commencent par `/admin`.
 */
import type { RouteObject } from 'react-router'
import { AdminSeancesPage } from '../pages/admin/AdminSeancesPage'
import { AdminSeanceFormPage } from '../pages/admin/AdminSeanceFormPage'

export const adminRoutes: RouteObject[] = [
  { path: '/admin', element: <AdminSeancesPage /> },
  { path: '/admin/seances/new', element: <AdminSeanceFormPage /> },
  { path: '/admin/seances/:id/edit', element: <AdminSeanceFormPage /> },
]
