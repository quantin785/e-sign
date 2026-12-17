import { Outlet } from 'react-router'
import { AppHeader, type NavigationLink } from './AppHeader'

// Les tickets de la zone B ajoutent ici les liens de leurs nouvelles pages.
const NAVIGATION_LINKS: NavigationLink[] = [{ to: '/formateur', label: 'Emploi du temps' }]

/** Mise en page de l'espace formateur (et admin) : en-tête et navigation, puis la page courante. */
export function TrainerLayout() {
  return (
    <>
      <AppHeader navigationLinks={NAVIGATION_LINKS} />
      <main className="app-main app-main--wide">
        <Outlet />
      </main>
    </>
  )
}
