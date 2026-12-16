import { Navigate, Outlet, useLocation } from 'react-router'
import { LOGIN_PATH } from '../api/client'
import type { Role } from '../api/types'
import { LoadingIndicator } from '../components/ui/LoadingIndicator'
import { AccessDeniedPage } from '../pages/AccessDeniedPage'
import { useAuth } from './AuthContext'

type RequireRoleProps = {
  /** Rôles autorisés à voir les pages de ce groupe. */
  roles: Role[]
}

/**
 * Protège un groupe de routes selon le rôle de l'utilisateur connecté.
 * C'est un confort d'affichage : l'API reste seule juge des droits (403).
 */
export function RequireRole({ roles }: RequireRoleProps) {
  const { user, isLoading } = useAuth()
  const location = useLocation()

  // On attend la réponse de /api/me : sinon on redirigerait vers la connexion à tort.
  if (isLoading) return <LoadingIndicator />

  if (!user) {
    const requestedPath = location.pathname + location.search
    return <Navigate to={`${LOGIN_PATH}?redirect=${encodeURIComponent(requestedPath)}`} replace />
  }

  if (!roles.includes(user.role)) return <AccessDeniedPage />

  return <Outlet />
}
