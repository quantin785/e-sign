/**
 * Monte l'application réelle (routes de `App.tsx` + `AuthProvider`) dans un router mémoire,
 * pour tester le routage, les layouts et la page de connexion comme dans le navigateur.
 */
import { fireEvent, render, screen } from '@testing-library/react'
import { RouterProvider, createMemoryRouter } from 'react-router'
import { routes } from '../App'
import { AuthProvider } from '../auth/AuthContext'

export type AppRouter = ReturnType<typeof createMemoryRouter>

/** Ouvre l'application sur l'URL donnée (chemin + query) et renvoie le router. */
export function renderApp(initialEntry: string): AppRouter {
  const router = createMemoryRouter(routes, { initialEntries: [initialEntry] })
  render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  )
  return router
}

/** Emplacement courant du router : chemin + query, ex. `/login?redirect=%2Fadmin`. */
export function currentPath(router: AppRouter) {
  return router.state.location.pathname + router.state.location.search
}

/** Champs et bouton du formulaire de connexion (à appeler quand le formulaire est affiché). */
export function getLoginForm() {
  const emailInput = screen.getByLabelText(/e-?mail/i)
  const passwordInput = screen.getByLabelText(/mot de passe/i)
  const submitButton = screen.getByRole('button', { name: /se connecter|connexion/i })
  return { emailInput, passwordInput, submitButton }
}

/** Attend le formulaire de connexion, le remplit et l'envoie. */
export async function submitLoginForm(email: string, password: string) {
  await screen.findByLabelText(/mot de passe/i)
  const { emailInput, passwordInput, submitButton } = getLoginForm()
  fireEvent.change(emailInput, { target: { value: email } })
  fireEvent.change(passwordInput, { target: { value: password } })
  fireEvent.click(submitButton)
}
