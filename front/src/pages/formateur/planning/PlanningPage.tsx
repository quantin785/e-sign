import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ApiError, NETWORK_ERROR_MESSAGE } from '../../../api/client'
import { listSeances } from '../../../api/planning'
import type { Seance } from '../../../api/types'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { LoadingIndicator } from '../../../components/ui/LoadingIndicator'
import { formatDate, formatTimeRange } from '../../../utils/dates'

/** Emploi du temps du formateur connecté. */
export function PlanningPage() {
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
      const response = await listSeances()
      setSeances(response.seances)
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : NETWORK_ERROR_MESSAGE)
    } finally {
      setIsLoading(false)
    }
  }

  if (isLoading) return <LoadingIndicator />

  return (
    <section className="planning-page">
      <h1 className="planning-page__title">Mon emploi du temps</h1>
      {errorMessage && (
        <div className="planning-page__error">
          <Alert tone="error">{errorMessage}</Alert>
          <Button type="button" onClick={() => void loadSeances()}>Réessayer</Button>
        </div>
      )}
      {!errorMessage && seances.length === 0 && (
        <p className="planning-page__empty">Aucune séance planifiée.</p>
      )}
      {!errorMessage && seances.length > 0 && (
        <div className="planning-page__list">
          {seances.map((seance) => (
            <PlanningSeanceCard key={seance.id} seance={seance} />
          ))}
        </div>
      )}
    </section>
  )
}

function PlanningSeanceCard({ seance }: { seance: Seance }) {
  return (
    <Link className="planning-card" to={`/formateur/seances/${seance.id}`}>
      <div>
        <span className="planning-card__date">{formatDate(seance.startsAt)}</span>
        <strong>{seance.title}</strong>
        <span>{seance.classroom.name} · {seance.location}</span>
        <span>{formatTimeRange(seance.startsAt, seance.endsAt)}</span>
      </div>
    </Link>
  )
}
