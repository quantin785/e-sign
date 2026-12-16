import { NavLink, useNavigate } from 'react-router'
import { LOGIN_PATH } from '../api/client'
import type { Role, User } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { Button } from '../components/ui/Button'

/** Lien de la navigation d'un espace. */
export type NavigationLink = { to: string; label: string }

const ROLE_LABELS: Record<Role, string> = {
  ADMIN: 'Administrateur',
  FORMATEUR: 'Formateur',
  APPRENANT: 'Apprenant',
}

/**
 * En-tête commun aux trois espaces : nom de l'application, navigation du rôle,
 * utilisateur connecté et bouton « Déconnexion ».
 */
export function AppHeader({ navigationLinks }: { navigationLinks: NavigationLink[] }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  async function handleLogout() {
    await logout()
    navigate(LOGIN_PATH, { replace: true })
  }

  return (
    <header className="app-header">
      <p className="brand">Émargement</p>
      <nav className="app-header__nav" aria-label="Navigation principale">
        {navigationLinks.map((link) => (
          <NavLink key={link.to} to={link.to} end className="app-header__link">
            {link.label}
          </NavLink>
        ))}
      </nav>
      {user && <UserBadge user={user} />}
      <Button variant="secondary" onClick={handleLogout}>
        Déconnexion
      </Button>
    </header>
  )
}

function UserBadge({ user }: { user: User }) {
  const initials = user.firstName.charAt(0) + user.lastName.charAt(0)

  return (
    <div className="user-badge">
      <div className="user-badge__text">
        <span className="user-badge__name">
          {user.firstName} {user.lastName}
        </span>
        <span className="user-badge__role">{ROLE_LABELS[user.role]}</span>
      </div>
      <span className="user-badge__initials" aria-hidden="true">
        {initials}
      </span>
    </div>
  )
}
