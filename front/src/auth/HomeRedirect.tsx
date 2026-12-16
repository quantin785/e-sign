import { Navigate } from 'react-router'
import { LOGIN_PATH } from '../api/client'
import { LoadingIndicator } from '../components/ui/LoadingIndicator'
import { useAuth } from './AuthContext'
import { getHomePathForRole } from './roleHome'

/** Route `/` : envoie vers l'accueil du rôle connecté, ou vers la connexion sans session. */
export function HomeRedirect() {
  const { user, isLoading } = useAuth()

  if (isLoading) return <LoadingIndicator />
  return <Navigate to={user ? getHomePathForRole(user.role) : LOGIN_PATH} replace />
}
