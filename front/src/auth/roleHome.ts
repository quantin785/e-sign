import type { Role } from '../api/types'

const HOME_PATH_BY_ROLE: Record<Role, string> = {
  ADMIN: '/admin',
  FORMATEUR: '/formateur',
  APPRENANT: '/apprenant',
}

/** Chemin de l'accueil de l'espace d'un rôle, ex. `/formateur`. */
export function getHomePathForRole(role: Role): string {
  return HOME_PATH_BY_ROLE[role]
}
