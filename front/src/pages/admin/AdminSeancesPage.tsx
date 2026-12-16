import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../../api/client'
import { listAdminSeances } from '../../api/admin'
import type { Seance } from '../../api/types'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { LoadingIndicator } from '../../components/ui/LoadingIndicator'
import { formatDate, formatTimeRange } from '../../utils/dates'

/** Liste admin des séances avec filtres. */
export function AdminSeancesPage() {
  const [seances, setSeances] = useState<Seance[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    void loadSeances()
  }, [])

  async function loadSeances() {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const response = await listAdminSeances()
      setSeances(response.seances)
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : 'Impossible de charger les séances.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <section className="admin-seances-page">
      <div className="admin-seances-page__header">
        <div>
          <h1>Planning des séances</h1>
          <p>{seances.length} séance{seances.length > 1 ? 's' : ''}</p>
        </div>
        <Link className="button button--primary" to="/admin/seances/new">Créer une séance</Link>
      </div>

      {isLoading ? <LoadingIndicator /> : null}
      {errorMessage ? (
        <div className="admin-seances-page__error">
          <Alert tone="error">{errorMessage}</Alert>
          <Button type="button" onClick={() => void loadSeances()}>Réessayer</Button>
        </div>
      ) : null}
      {!isLoading && !errorMessage && seances.length === 0 ? (
        <p>Aucune séance ne correspond aux filtres.</p>
      ) : null}
      {!isLoading && !errorMessage && seances.length > 0 ? (
        <div className="admin-seances-table" role="table" aria-label="Séances">
          <div className="admin-seances-table__row admin-seances-table__header" role="row">
            <span role="columnheader">Date</span>
            <span role="columnheader">Horaire</span>
            <span role="columnheader">Séance</span>
            <span role="columnheader">Classe</span>
            <span role="columnheader">Formateur</span>
            <span role="columnheader">Statut</span>
          </div>
          {seances.map((seance) => (
            <Link className="admin-seances-table__row" role="row" key={seance.id} to={`/admin/seances/${seance.id}/edit`}>
              <span role="cell">{formatDate(seance.startsAt)}</span>
              <span role="cell">{formatTimeRange(seance.startsAt, seance.endsAt)}</span>
              <strong role="cell">{seance.title}</strong>
              <span role="cell">{seance.classroom.name}</span>
              <span role="cell">{seance.trainer.firstName} {seance.trainer.lastName}</span>
              <span role="cell"><AdminSeanceStatus status={seance.status} /></span>
            </Link>
          ))}
        </div>
      ) : null}
    </section>
  )
}

function AdminSeanceStatus({ status }: { status: Seance['status'] }) {
  if (status === 'OPEN') return <span className="admin-status admin-status--open">Ouverte</span>
  if (status === 'CLOSED') return <span className="admin-status admin-status--closed">Clôturée</span>
  return <span className="admin-status admin-status--planned">Planifiée</span>
}
