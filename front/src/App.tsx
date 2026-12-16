/**
 * Toutes les routes de l'application, regroupées par espace.
 *
 * Chaque groupe est une route sans chemin : protection par rôle, puis layout.
 * Les pages viennent des fichiers de `routes/` (un par zone) : ajouter une route
 * dans l'un d'eux suffit, ce fichier ne change plus.
 */
import type { RouteObject } from 'react-router'
import { LOGIN_PATH } from './api/client'
import { HomeRedirect } from './auth/HomeRedirect'
import { RequireRole } from './auth/RequireRole'
import { AdminLayout } from './layouts/AdminLayout'
import { StudentLayout } from './layouts/StudentLayout'
import { TrainerLayout } from './layouts/TrainerLayout'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { adminRoutes } from './routes/admin'
import { planningRoutes } from './routes/planning'
import { seanceLiveFullscreenRoutes, seanceLiveStudentRoutes, seanceLiveTrainerRoutes } from './routes/seanceLive'
import { studentRoutes } from './routes/student'

export const routes: RouteObject[] = [
  { path: LOGIN_PATH, element: <LoginPage /> },
  { path: '/', element: <HomeRedirect /> },
  {
    element: <RequireRole roles={['FORMATEUR', 'ADMIN']} />,
    children: [{ element: <TrainerLayout />, children: [...planningRoutes, ...seanceLiveTrainerRoutes] }],
  },
  {
    // Plein écran du QR (projecteur) : mêmes droits que l'espace formateur, sans layout.
    element: <RequireRole roles={['FORMATEUR', 'ADMIN']} />,
    children: seanceLiveFullscreenRoutes,
  },
  {
    element: <RequireRole roles={['ADMIN']} />,
    children: [{ element: <AdminLayout />, children: adminRoutes }],
  },
  {
    element: <RequireRole roles={['APPRENANT']} />,
    children: [{ element: <StudentLayout />, children: [...studentRoutes, ...seanceLiveStudentRoutes] }],
  },
  { path: '*', element: <NotFoundPage /> },
]
