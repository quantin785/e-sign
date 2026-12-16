import { useCallback, useEffect, useState } from 'react'
import { deactivateAdminUser, listAdminUsers, type AdminUser } from '../../api/admin'
import { ApiError } from '../../api/client'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { LoadingIndicator } from '../../components/ui/LoadingIndicator'

/** Liste admin des utilisateurs. */
export function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([])
  const [search, setSearch] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const loadUsers = useCallback(async () => {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const response = await listAdminUsers({ search: search || undefined })
      setUsers(response.users)
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : 'Impossible de charger les utilisateurs.')
    } finally {
      setIsLoading(false)
    }
  }, [search])

  useEffect(() => {
    void listAdminUsers({ search: search || undefined })
      .then((response) => setUsers(response.users))
      .catch((error: unknown) => setErrorMessage(error instanceof ApiError ? error.message : 'Impossible de charger les utilisateurs.'))
      .finally(() => setIsLoading(false))
  }, [search])

  async function handleDeactivate(user: AdminUser) {
    if (!window.confirm(`Désactiver ${user.firstName} ${user.lastName} ?`)) return
    try {
      await deactivateAdminUser(user.id)
      await loadUsers()
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : 'Désactivation impossible.')
    }
  }

  return (
    <section className="admin-users-page">
      <div className="admin-users-page__header">
        <h1>Utilisateurs</h1>
      </div>
      <div className="admin-users-page__search">
        <label htmlFor="admin-user-search">Rechercher un nom ou un email</label>
        <input id="admin-user-search" value={search} onChange={(event) => setSearch(event.target.value)} />
        <Button type="button" onClick={() => void loadUsers()}>Rechercher</Button>
      </div>
      {isLoading ? <LoadingIndicator /> : null}
      {errorMessage ? <Alert tone="error">{errorMessage}</Alert> : null}
      {!isLoading && !errorMessage && users.length === 0 ? <p>Aucun utilisateur trouvé.</p> : null}
      {!isLoading && !errorMessage && users.length > 0 ? (
        <div className="admin-users-list">
          {users.map((user) => (
            <article className="admin-user-row" key={user.id}>
              <strong>{user.firstName} {user.lastName}</strong>
              <span>{user.email}</span>
              <span>{user.role}</span>
              <span className={user.isActive ? 'admin-status--active' : 'admin-status--inactive'}>
                {user.isActive ? 'Actif' : 'Inactif'}
              </span>
              {user.isActive ? (
                <Button type="button" variant="secondary" onClick={() => void handleDeactivate(user)}>Désactiver</Button>
              ) : null}
            </article>
          ))}
        </div>
      ) : null}
    </section>
  )
}
