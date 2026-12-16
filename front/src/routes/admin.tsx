/**
 * Routes de l'espace administrateur (zone B), sous le layout admin (accès : admin).
 * Les chemins sont absolus et commencent par `/admin`.
 */
import type { RouteObject } from 'react-router'
import { ComingSoonPage } from '../pages/ComingSoonPage'
import { AdminUsersPage } from '../pages/admin/AdminUsersPage'
import { AdminClassroomsPage } from '../pages/admin/AdminClassroomsPage'

export const adminRoutes: RouteObject[] = [
  { path: '/admin', element: <ComingSoonPage title="Planning des séances" /> },
  { path: '/admin/users', element: <AdminUsersPage /> },
  { path: '/admin/classes', element: <AdminClassroomsPage /> },
  { path: '/admin/classes/:id', element: <AdminClassroomsPage /> },
]
