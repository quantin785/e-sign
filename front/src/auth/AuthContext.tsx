/**
 * Utilisateur connecté, partagé par toute l'application.
 *
 * Au démarrage, on demande à l'API qui est connecté (`GET /api/me`) : la session est dans
 * un cookie `httpOnly` illisible par le JavaScript, et rien n'est stocké dans le navigateur.
 */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { getCurrentUser, login as apiLogin, logout as apiLogout } from '../api/auth'
import { ApiError, NETWORK_ERROR_MESSAGE } from '../api/client'
import type { User } from '../api/types'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'

type AuthContextValue = {
  /** Utilisateur connecté, ou `null` sans session. */
  user: User | null
  /** Vrai tant que `GET /api/me` n'a pas répondu : ne rien décider avant. */
  isLoading: boolean
  /** Message si l'utilisateur courant n'a pas pu être chargé (réseau, serveur). */
  loadError: string | null
  /** Ouvre une session ; lève une `ApiError` en cas d'échec. */
  login: (email: string, password: string) => Promise<User>
  /** Ferme la session ; l'utilisateur est vidé même si l'API échoue. */
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

/** Fournit l'utilisateur connecté à toute l'application. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const loadCurrentUser = useCallback(() => {
    getCurrentUser()
      .then((currentUser) => setUser(currentUser))
      .catch((error: unknown) => setLoadError(error instanceof ApiError ? error.message : NETWORK_ERROR_MESSAGE))
      .finally(() => setIsLoading(false))
  }, [])

  useEffect(() => {
    loadCurrentUser()
  }, [loadCurrentUser])

  function handleRetry() {
    setIsLoading(true)
    setLoadError(null)
    loadCurrentUser()
  }

  const login = useCallback(async (email: string, password: string) => {
    const loggedUser = await apiLogin(email, password)
    setUser(loggedUser)
    return loggedUser
  }, [])

  const logout = useCallback(async () => {
    try {
      await apiLogout()
    } catch {
      // Session déjà expirée (401) ou réseau coupé : côté interface, on se déconnecte quand même.
    } finally {
      setUser(null)
    }
  }, [])

  if (loadError) {
    return <LoadErrorScreen message={loadError} onRetry={handleRetry} />
  }

  return (
    <AuthContext.Provider value={{ user, isLoading, loadError, login, logout }}>{children}</AuthContext.Provider>
  )
}

/** Accès à l'utilisateur connecté et aux actions de connexion (dans un `AuthProvider`). */
// oxlint-disable-next-line react/only-export-components -- le hook va avec son fournisseur
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth doit être utilisé dans un AuthProvider.')
  return context
}

function LoadErrorScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <main className="centered-page">
      <Alert tone="error">{message}</Alert>
      <Button onClick={onRetry}>Réessayer</Button>
    </main>
  )
}
