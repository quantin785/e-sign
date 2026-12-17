import { useEffect, useState } from 'react'
import { getStudentHistory, type StudentHistoryItem } from '../../../api/student'
import { ApiError } from '../../../api/client'
import type { AttendanceStatus } from '../../../api/types'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { LoadingIndicator } from '../../../components/ui/LoadingIndicator'
import { formatDate, formatTime } from '../../../utils/dates'

/** Historique personnel de l'apprenant. */
export function HistoryPage() {
  const [history, setHistory] = useState<StudentHistoryItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    void loadHistory()
  }, [])

  async function loadHistory() {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const response = await getStudentHistory()
      setHistory(response.history)
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : 'Impossible de charger votre historique.')
    } finally {
      setIsLoading(false)
    }
  }

  if (isLoading) return <LoadingIndicator />

  return (
    <section className="student-history-page">
      <h1>Mon historique</h1>
      {errorMessage ? (
        <div className="student-history-page__error">
          <Alert tone="error">{errorMessage}</Alert>
          <Button type="button" onClick={() => void loadHistory()}>Réessayer</Button>
        </div>
      ) : null}
      {!errorMessage && history.length === 0 ? <p>Aucun historique</p> : null}
      {!errorMessage && history.length > 0 ? (
        <div className="student-history-list">
          {history.map((item) => (
            <article className="student-history-card" key={item.emargementId}>
              <div>
                <strong>{item.seance.title}</strong>
                <span>{formatDate(item.seance.startsAt)} · {formatTime(item.seance.startsAt)}</span>
              </div>
              <HistoryStatus item={item} />
            </article>
          ))}
        </div>
      ) : null}
    </section>
  )
}

function HistoryStatus({ item }: { item: StudentHistoryItem }) {
  if (item.seance.status !== 'CLOSED') {
    return <span className="student-history-status student-history-status--open">En cours</span>
  }
  return <span className="student-history-status">{formatAttendanceStatus(item.finalStatus ?? item.status)}</span>
}

function formatAttendanceStatus(status: AttendanceStatus) {
  const labels: Record<AttendanceStatus, string> = {
    PRESENT: 'Présent',
    LATE: 'En retard',
    ABSENT: 'Absent',
    EXCUSED: 'Absent justifié',
  }
  return labels[status]
}
