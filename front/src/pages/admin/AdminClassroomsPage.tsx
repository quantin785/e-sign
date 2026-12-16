import { useEffect, useState } from 'react'
import { listAdminClassrooms, listAdminEnrollments, type AdminClassroom, type AdminEnrollment } from '../../api/admin'
import { ApiError } from '../../api/client'
import { Alert } from '../../components/ui/Alert'
import { LoadingIndicator } from '../../components/ui/LoadingIndicator'

/** Liste admin des classes et inscriptions de la sélection. */
export function AdminClassroomsPage() {
  const [classrooms, setClassrooms] = useState<AdminClassroom[]>([])
  const [selectedClassroom, setSelectedClassroom] = useState<AdminClassroom | null>(null)
  const [enrollments, setEnrollments] = useState<AdminEnrollment[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    void loadClassrooms()
  }, [])

  async function loadClassrooms() {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const response = await listAdminClassrooms()
      setClassrooms(response.classrooms)
      if (response.classrooms.length > 0) await selectClassroom(response.classrooms[0])
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : 'Impossible de charger les classes.')
    } finally {
      setIsLoading(false)
    }
  }

  async function selectClassroom(classroom: AdminClassroom) {
    setSelectedClassroom(classroom)
    try {
      const response = await listAdminEnrollments(classroom.id)
      setEnrollments(response.enrollments)
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : 'Impossible de charger les inscriptions.')
    }
  }

  if (isLoading) return <LoadingIndicator />

  return (
    <section className="admin-classrooms-page">
      <h1>Classes</h1>
      {errorMessage ? <Alert tone="error">{errorMessage}</Alert> : null}
      {classrooms.length === 0 ? <p>Aucune classe enregistrée.</p> : null}
      {classrooms.length > 0 ? (
        <div className="admin-classrooms-layout">
          <aside className="admin-classrooms-list">
            {classrooms.map((classroom) => (
              <button
                type="button"
                key={classroom.id}
                className="admin-classroom-card"
                onClick={() => void selectClassroom(classroom)}
              >
                <strong>{classroom.name}</strong>
                <span>{classroom.isArchived ? 'Archivée' : 'Active'}</span>
              </button>
            ))}
          </aside>
          <div className="admin-classrooms-detail">
            {selectedClassroom ? <h2>{selectedClassroom.name}</h2> : null}
            {enrollments.length === 0 ? <p>Aucune inscription</p> : (
              <ul>
                {enrollments.map((enrollment) => (
                  <li key={enrollment.id}>{enrollment.user.firstName} {enrollment.user.lastName} — {enrollment.status}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </section>
  )
}
