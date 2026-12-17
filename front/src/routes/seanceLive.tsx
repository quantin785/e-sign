/**
 * Routes de la zone A (la séance en direct). Fichier rempli par les tickets de la zone A,
 * sans toucher à `App.tsx`. Les chemins sont absolus.
 */
import type { RouteObject } from 'react-router'
import { QrPage } from '../pages/formateur/seance/QrPage'
import { SeanceLivePage } from '../pages/formateur/seance/SeanceLivePage'
import { RollCallPage } from '../pages/formateur/seance/RollCallPage'
import { ScanPage } from '../pages/apprenant/scan/ScanPage'

/**
 * Pages du formateur, sous le layout formateur (accès : formateur et admin).
 * URLs du contrat : `/formateur/seances/:id/appel`, `/formateur/seances/:id/suivi`.
 */
export const seanceLiveTrainerRoutes: RouteObject[] = [
  { path: '/formateur/seances/:id/appel', element: <RollCallPage /> },
  { path: '/formateur/seances/:id/suivi', element: <SeanceLivePage /> },
]

/**
 * Pages plein écran, sans en-tête, pour le projecteur (accès : formateur et admin).
 * URL du contrat : `/formateur/seances/:id/qr`.
 */
export const seanceLiveFullscreenRoutes: RouteObject[] = [
  { path: '/formateur/seances/:id/qr', element: <QrPage /> },
]

/**
 * Pages de l'apprenant, sous le layout apprenant (accès : apprenant).
 * URL du contrat : `/scan`.
 */
export const seanceLiveStudentRoutes: RouteObject[] = [{ path: '/scan', element: <ScanPage /> }]
