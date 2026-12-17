import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../../api/client'
import { getAdminSeanceOptions, listAdminSeances, type AdminSeanceFilters, type AdminSeanceOptions } from '../../api/admin'
import type { Seance } from '../../api/types'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { LoadingIndicator } from '../../components/ui/LoadingIndicator'
import { SelectField } from '../../components/ui/SelectField'
import { TextField } from '../../components/ui/TextField'
import { formatNumericDate, formatTimeRange } from '../../utils/dates'

type SeanceFilterValues = {
  date: string
  classroomId: string
  trainerId: string
  status: NonNullable<AdminSeanceFilters['status']> | ''
}

const EMPTY_FILTERS: SeanceFilterValues = { date: '', classroomId: '', trainerId: '', status: '' }
const SEANCE_STATUSES: NonNullable<AdminSeanceFilters['status']>[] = ['PLANNED', 'OPEN', 'CLOSED']

function isSeanceStatus(value: string): value is NonNullable<AdminSeanceFilters['status']> {
  return SEANCE_STATUSES.some((status) => status === value)
}

/** Liste admin des séances avec filtres. */
export function AdminSeancesPage() {
  const [seances, setSeances] = useState<Seance[]>([])
  const [options, setOptions] = useState<AdminSeanceOptions>({ classrooms: [], trainers: [] })
  const [filters, setFilters] = useState<SeanceFilterValues>(EMPTY_FILTERS)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    async function loadPage() {
      try {
        const [seanceOptions, response] = await Promise.all([
          getAdminSeanceOptions(),
          listAdminSeances(),
        ])
        setOptions(seanceOptions)
        setSeances(response.seances)
      } catch (error) {
        setErrorMessage(error instanceof ApiError ? error.message : 'Impossible de charger les séances.')
      } finally {
        setIsLoading(false)
      }
    }

    void loadPage()
  }, [])

  async function loadSeances(activeFilters: AdminSeanceFilters = {}) {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const response = await listAdminSeances(activeFilters)
      setSeances(response.seances)
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : 'Impossible de charger les séances.')
    } finally {
      setIsLoading(false)
    }
  }

  function handleFilterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void loadSeances({
      date: filters.date || undefined,
      classroomId: filters.classroomId ? Number(filters.classroomId) : undefined,
      trainerId: filters.trainerId ? Number(filters.trainerId) : undefined,
      status: filters.status || undefined,
    })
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

      <form className="admin-seances-filters" onSubmit={handleFilterSubmit}>
        <TextField
          label="Date"
          type="date"
          value={filters.date}
          onChange={(event) => setFilters({ ...filters, date: event.target.value })}
        />
        <SelectField
          label="Classe"
          placeholder="Toutes les classes"
          value={filters.classroomId}
          options={options.classrooms.map(({ id, name }) => ({ value: String(id), label: name }))}
          onChange={(classroomId) => setFilters({ ...filters, classroomId })}
        />
        <SelectField
          label="Formateur"
          placeholder="Tous les formateurs"
          value={filters.trainerId}
          options={options.trainers.map(({ id, firstName, lastName }) => ({
            value: String(id),
            label: `${firstName} ${lastName}`,
          }))}
          onChange={(trainerId) => setFilters({ ...filters, trainerId })}
        />
        <SelectField
          label="Statut"
          placeholder="Tous les statuts"
          value={filters.status}
          options={[
            { value: 'PLANNED', label: 'Planifiée' },
            { value: 'OPEN', label: 'Ouverte' },
            { value: 'CLOSED', label: 'Clôturée' },
          ]}
          onChange={(status) => setFilters({ ...filters, status: isSeanceStatus(status) ? status : '' })}
        />
        <Button type="submit" disabled={isLoading}>Filtrer</Button>
        <Button
          type="button"
          variant="secondary"
          disabled={isLoading}
          onClick={() => {
            setFilters(EMPTY_FILTERS)
            void loadSeances()
          }}
        >
          Effacer
        </Button>
      </form>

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
              <span role="cell">{formatNumericDate(seance.startsAt)}</span>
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
