import { Link } from 'react-router'

/** Page affichée pour une adresse inconnue. */
export function NotFoundPage() {
  return (
    <main className="centered-page">
      <h1>Page introuvable.</h1>
      <Link to="/">Retour à l'accueil</Link>
    </main>
  )
}
