import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { getRollCall, updateRollCall, validateRollCall } from '../../../api/seanceLive'
import type { RollCall, RollCallEntry, RollCallStudent } from '../../../api/seanceLive'
import { ApiError } from '../../../api/client'
import type { AttendanceStatus } from '../../../api/types'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { LoadingIndicator } from '../../../components/ui/LoadingIndicator'
import { AttendanceStatusPicker } from '../../../components/seance/AttendanceStatusPicker'
import { RollCallConfirmation } from '../../../components/seance/RollCallConfirmation'
import { RollCallSummary } from '../../../components/seance/RollCallSummary'
import type { RollCallCounts } from '../../../components/seance/RollCallSummary'
import '../../../components/seance/seance.css'
import { formatDate, formatTime, formatTimeRange } from '../../../utils/dates'

/** Statuts choisis à l'écran, par identifiant d'apprenant (`null` : pas de statut). */
type StatusByStudentId = Record<number, AttendanceStatus | null>

const GENERIC_ERROR_MESSAGE = 'Une erreur est survenue. Réessayez.'
const NOT_CURRENT_MESSAGE = "L'appel n'est possible que pendant la séance en cours."

function toStatusByStudentId(students: RollCallStudent[]): StatusByStudentId {
  return Object.fromEntries(students.map((student) => [student.id, student.status]))
}

function countStatuses(students: RollCallStudent[], statuses: StatusByStudentId): RollCallCounts {
  const countOf = (status: AttendanceStatus) => students.filter((student) => statuses[student.id] === status).length
  const present = countOf('PRESENT')
  const late = countOf('LATE')
  const absent = countOf('ABSENT')
  const excused = countOf('EXCUSED')
  const enrolled = students.length
  return { present, late, absent, excused, enrolled, withoutStatus: enrolled - (present + late + absent + excused) }
}

/** Statuts saisis, au format de l'API ; les apprenants sans statut sont ignorés. */
function toEntries(students: RollCallStudent[], statuses: StatusByStudentId): RollCallEntry[] {
  const entries: RollCallEntry[] = []
  for (const student of students) {
    const status = statuses[student.id]
    if (status) entries.push({ studentId: student.id, status })
  }
  return entries
}

/** Pourquoi l'écran est en lecture seule (le serveur a déjà décidé via `isEditable`). */
function readOnlyMessage(rollCall: RollCall) {
  if (rollCall.seance.status === 'CLOSED') return 'La séance est clôturée : l’appel ne peut plus être modifié.'
  if (rollCall.seance.rollCallValidatedAt) {
    return "L'appel est déjà validé. Pour changer un statut, faites une correction."
  }
  return NOT_CURRENT_MESSAGE
}

/**
 * Appel d'une séance : le formateur donne un statut à chaque inscrit, puis valide.
 * Les statuts restent en mémoire pendant la saisie ; ils sont envoyés en une fois à la confirmation.
 * Le front n'applique aucune règle métier : c'est le serveur qui refuse un appel incomplet.
 */
export function RollCallPage() {
  const seanceId = Number(useParams().id)
  const [rollCall, setRollCall] = useState<RollCall | null>(null)
  const [statuses, setStatuses] = useState<StatusByStudentId>({})
  const [loadError, setLoadError] = useState<string | null>(null)
  const [sendError, setSendError] = useState<string | null>(null)
  const [isConfirming, setIsConfirming] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [hasJustValidated, setHasJustValidated] = useState(false)

  useEffect(() => {
    let isCancelled = false
    getRollCall(seanceId)
      .then((loaded) => {
        if (isCancelled) return
        setRollCall(loaded)
        setStatuses(toStatusByStudentId(loaded.students))
      })
      .catch((error: unknown) => {
        if (!isCancelled) setLoadError(errorMessageOf(error))
      })
    return () => {
      isCancelled = true
    }
  }, [seanceId])

  if (loadError) return <RollCallLoadError message={loadError} />
  if (!rollCall) return <LoadingIndicator />

  const { seance, students } = rollCall
  const isEditable = rollCall.isEditable
  const counts = countStatuses(students, statuses)

  function chooseStatus(studentId: number, status: AttendanceStatus) {
    setStatuses((current) => ({ ...current, [studentId]: status }))
  }

  function markEveryoneWithoutStatusPresent() {
    setStatuses((current) => {
      const next = { ...current }
      students.forEach((student) => {
        if (!next[student.id]) next[student.id] = 'PRESENT'
      })
      return next
    })
  }

  /** Envoie les statuts saisis (s'il y en a), puis valide l'appel. */
  async function confirmRollCall() {
    setIsSending(true)
    setSendError(null)
    try {
      const entries = toEntries(students, statuses)
      if (entries.length > 0) await updateRollCall(seanceId, entries)
      const validated = await validateRollCall(seanceId)
      setRollCall(validated)
      setStatuses(toStatusByStudentId(validated.students))
      setHasJustValidated(true)
    } catch (error) {
      setSendError(errorMessageOf(error))
    } finally {
      setIsSending(false)
      setIsConfirming(false)
    }
  }

  return (
    <section className="page roll-call">
      <p className="roll-call__links">
        <Link to="/formateur">← Mon emploi du temps</Link>
      </p>
      <h1 className="page__title">Appel · {seance.title}</h1>
      <p className="page__subtitle">
        {formatDate(seance.startsAt)} · {formatTimeRange(seance.startsAt, seance.endsAt)} · {seance.location} ·{' '}
        {seance.classroom.name}
      </p>

      {hasJustValidated && seance.rollCallValidatedAt && (
        <Alert tone="success">Appel validé à {formatTime(seance.rollCallValidatedAt)}</Alert>
      )}
      {!isEditable && !hasJustValidated && <Alert tone="info">{readOnlyMessage(rollCall)}</Alert>}
      {sendError && <Alert tone="error">{sendError}</Alert>}

      {isConfirming ? (
        <RollCallConfirmation
          counts={counts}
          isSending={isSending}
          onConfirm={confirmRollCall}
          onCancel={() => setIsConfirming(false)}
        />
      ) : (
        <RollCallSummary counts={counts} />
      )}

      {isEditable && (
        <div className="roll-call__toolbar">
          <Button variant="secondary" onClick={markEveryoneWithoutStatusPresent} disabled={isSending}>
            Tous présents
          </Button>
          {!isConfirming && <Button onClick={() => setIsConfirming(true)}>Valider l'appel</Button>}
        </div>
      )}

      <ul className="roll-call__list">
        {students.map((student) => (
          <li key={student.id} className="roll-call__row">
            <span className="roll-call__name">
              {student.firstName} {student.lastName}
            </span>
            <AttendanceStatusPicker
              value={statuses[student.id] ?? null}
              onChange={(status) => chooseStatus(student.id, status)}
              disabled={!isEditable || isSending}
              groupLabel={`Statut de ${student.firstName} ${student.lastName}`}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}

function RollCallLoadError({ message }: { message: string }) {
  return (
    <section className="page roll-call">
      <p className="roll-call__links">
        <Link to="/formateur">← Mon emploi du temps</Link>
      </p>
      <Alert tone="error">{message}</Alert>
    </section>
  )
}

function errorMessageOf(error: unknown) {
  return error instanceof ApiError ? error.message : GENERIC_ERROR_MESSAGE
}
