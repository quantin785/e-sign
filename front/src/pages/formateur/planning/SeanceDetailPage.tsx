import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError } from '../../../api/client'
import { getSeance, type PlanningEnrollment } from '../../../api/planning'
import type { Seance } from '../../../api/types'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { LoadingIndicator } from '../../../components/ui/LoadingIndicator'
import { formatDateTime, formatTimeRange } from '../../../utils/dates'

/** Détail d'une séance dans l'emploi du temps du formateur. */
export function SeanceDetailPage() {
  const { id } = useParams()
  const [seance, setSeance] = useState<Seance | null>(null)
  const [enrollments, setEnrollments] = useState<PlanningEnrollment[]>([])
  const [canAct, setCanAct] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    void loadSeance(Number(id))
  }, [id])

  async function loadSeance(seanceId: number) {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const response = await getSeance(seanceId)
      setSeance(response.seance)
      setEnrollments(response.enrollments)
      setCanAct(response.canAct)
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : 'Impossible de charger la séance.')
    } finally {
      setIsLoading(false)
    }
  }

  if (isLoading) return <LoadingIndicator />
  if (!seance) return <SeanceDetailError message={errorMessage} />

  return (
    <section className="seance-detail">
      <Link className="seance-detail__back" to="/formateur">← Mon emploi du temps</Link>
      <h1>{seance.title}</h1>
      <div className="seance-detail__summary">
        <p><strong>Classe :</strong> {seance.classroom.name}</p>
        <p><strong>Horaire :</strong> {formatDateTime(seance.startsAt)} · {formatTimeRange(seance.startsAt, seance.endsAt)}</p>
        <p><strong>Salle :</strong> {seance.location}</p>
        <p><strong>Formateur :</strong> {seance.trainer.firstName} {seance.trainer.lastName}</p>
      </div>
      {canAct && (
        <Link className="button button--primary" to={`/formateur/seances/${seance.id}/appel`}>
          Faire l'appel
        </Link>
      )}
      <h2>Apprenants ({enrollments.length})</h2>
      {enrollments.length === 0 ? (
        <p>Aucun apprenant inscrit.</p>
      ) : (
        <ul className="seance-detail__students">
          {enrollments.map((enrollment) => (
            <li key={enrollment.id}>{enrollment.student.firstName} {enrollment.student.lastName}</li>
          ))}
        </ul>
      )}
    </section>
  )
}

function SeanceDetailError({ message }: { message: string | null }) {
  return (
    <section className="centered-page">
      <Alert tone="error">{message ?? 'Séance introuvable.'}</Alert>
      <Link className="button button--secondary" to="/formateur">Retour à l'emploi du temps</Link>
    </section>
  )
}
