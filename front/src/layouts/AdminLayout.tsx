import { Outlet } from 'react-router'
import { AppHeader, type NavigationLink } from './AppHeader'

// Les tickets de la zone B ajoutent ici les liens de leurs nouvelles pages.
const NAVIGATION_LINKS: NavigationLink[] = [{ to: '/admin', label: 'Planning' }]

/** Mise en page de l'espace administrateur : en-tête et navigation, puis la page courante. */
export function AdminLayout() {
  return (
    <>
      <AppHeader navigationLinks={NAVIGATION_LINKS} />
      <main className="app-main">
        <Outlet />
      </main>
    </>
  )
}
