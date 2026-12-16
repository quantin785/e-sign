import { useState, type FormEvent } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { ApiError, HTTP_STATUS, NETWORK_ERROR_MESSAGE, TOO_MANY_ATTEMPTS_MESSAGE } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { getHomePathForRole } from '../auth/roleHome'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { LoadingIndicator } from '../components/ui/LoadingIndicator'
import { TextField } from '../components/ui/TextField'
import { getSafeRedirect } from '../utils/redirect'

const WRONG_CREDENTIALS_MESSAGE = 'Identifiants incorrects.'
const SCAN_PATH = '/scan'

/**
 * Page de connexion (email et mot de passe).
 * Une fois connecté, l'utilisateur va vers `?redirect=` si c'est un chemin interne sûr
 * (ex. retour au scan), sinon vers l'accueil de son rôle.
 */
export function LoginPage() {
  const { user, isLoading, login } = useAuth()
  const [searchParams] = useSearchParams()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const safeRedirect = getSafeRedirect(searchParams.get('redirect'))

  if (isLoading) return <LoadingIndicator />

  // Déjà connecté, ou connexion réussie : la mise à jour de `user` déclenche la redirection.
  if (user) return <Navigate to={safeRedirect ?? getHomePathForRole(user.role)} replace />

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    // Évite un double envoi (double clic ou touche Entrée répétée).
    if (isSubmitting) return

    setIsSubmitting(true)
    setErrorMessage(null)
    try {
      await login(email, password)
    } catch (error) {
      setErrorMessage(getLoginErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="login">
      <LoginPresentation />
      <main className="login__panel">
        <form className="login__card" onSubmit={handleSubmit}>
          <p className="brand login__brand-mobile">Émargement</p>
          {safeRedirect?.startsWith(SCAN_PATH) && (
            <Alert tone="info">Connectez-vous pour signer. Vous reviendrez directement à la signature.</Alert>
          )}
          <h1 className="login__title">Connexion</h1>
          <p className="login__subtitle">Formateurs, administrateurs et apprenants</p>

          <TextField
            label="Adresse email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <TextField
            label="Mot de passe"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />

          {errorMessage && <Alert tone="error">{errorMessage}</Alert>}

          <Button type="submit" className="button--full" disabled={isSubmitting}>
            {isSubmitting ? 'Connexion…' : 'Se connecter'}
          </Button>

          <p className="login__help">Mot de passe oublié : contactez l'administration.</p>
        </form>
      </main>
    </div>
  )
}

/** Message affiché sous le formulaire selon l'erreur de connexion. */
function getLoginErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return NETWORK_ERROR_MESSAGE
  if (error.status === HTTP_STATUS.UNAUTHORIZED && !error.hasApiMessage) return WRONG_CREDENTIALS_MESSAGE
  if (error.status === HTTP_STATUS.TOO_MANY_REQUESTS) return TOO_MANY_ATTEMPTS_MESSAGE
  return error.message
}

/** Panneau de présentation (visible sur grand écran seulement), d'après la maquette. */
function LoginPresentation() {
  return (
    <aside className="login__presentation">
      <p className="brand brand--inverted">Émargement</p>
      <div>
        <p className="login__headline">L'appel, le QR, la signature. Rien de plus.</p>
        <p>Faites l'appel, affichez le QR au tableau, suivez les signatures en direct et clôturez la séance en un clic.</p>
      </div>
      <ul className="login__features">
        <li>Signature vérifiée par l'appel</li>
        <li>Feuilles d'émargement exportables</li>
        <li>Aucune application à installer pour les apprenants</li>
      </ul>
    </aside>
  )
}
