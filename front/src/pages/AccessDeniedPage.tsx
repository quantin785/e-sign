import { Link } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { getHomePathForRole } from '../auth/roleHome'

/** Page affichée quand l'utilisateur ouvre l'espace d'un autre rôle. */
export function AccessDeniedPage() {
  const { user } = useAuth()

  return (
    <main className="centered-page">
      <h1>Accès refusé.</h1>
      <p>Cette page n'est pas disponible pour votre compte.</p>
      {user && <Link to={getHomePathForRole(user.role)}>Retour à mon espace</Link>}
    </main>
  )
}
