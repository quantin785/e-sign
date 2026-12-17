import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { ApiError, NETWORK_ERROR_MESSAGE } from '../../../api/client'
import { listSeances, type PlanningSeance } from '../../../api/planning'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { LoadingIndicator } from '../../../components/ui/LoadingIndicator'
import {
  formatShortDate,
  formatTimeRange,
  formatWeekday,
  getParisDateKey,
  getParisWeek,
} from '../../../utils/dates'

const DAY_START_MINUTES = 9 * 60
const DAY_END_MINUTES = 18 * 60
const PIXELS_PER_HOUR = 88
const MIN_EVENT_HEIGHT = 44
const HOURS = Array.from({ length: 9 }, (_, index) => index + 9)

/** Emploi du temps hebdomadaire du formateur connecté. */
export function PlanningPage() {
  const [seances, setSeances] = useState<PlanningSeance[]>([])
  const [selectedWeek, setSelectedWeek] = useState(() => new Date())
  const [todayKey] = useState(() => getParisDateKey(new Date()))
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const week = useMemo(() => getParisWeek(selectedWeek), [selectedWeek])
  const seancesByDate = useMemo(
    () =>
      new Map(
        week.days.map((day) => [
          day.dateKey,
          seances.filter((seance) => getParisDateKey(new Date(seance.startsAt)) === day.dateKey),
        ])
      ),
    [seances, week]
  )

  useEffect(() => {
    void loadSeances(week.from, week.to)
  }, [week.from, week.to])

  async function loadSeances(from: string, to: string) {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const response = await listSeances({ from, to })
      setSeances(response.seances)
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : NETWORK_ERROR_MESSAGE)
    } finally {
      setIsLoading(false)
    }
  }

  function moveWeek(amount: number) {
    const monday = week.days[0]
    setSelectedWeek(new Date(Date.UTC(monday.year, monday.month - 1, monday.day + amount * 7, 12)))
  }

  return (
    <section className="planning-page">
      <header className="planning-page__header">
        <div>
          <h1 className="planning-page__title">Mon emploi du temps</h1>
          <p className="planning-page__week-label">{week.label}</p>
        </div>
        <nav className="planning-week-navigation" aria-label="Navigation entre les semaines">
          <Button
            variant="secondary"
            className="planning-week-navigation__arrow"
            aria-label="Semaine précédente"
            onClick={() => moveWeek(-1)}
          >
            ‹
          </Button>
          <Button variant="secondary" onClick={() => setSelectedWeek(new Date())}>
            Aujourd'hui
          </Button>
          <Button
            variant="secondary"
            className="planning-week-navigation__arrow"
            aria-label="Semaine suivante"
            onClick={() => moveWeek(1)}
          >
            ›
          </Button>
        </nav>
      </header>

      <div className="planning-guidance">
        <p>Seule la séance en cours est sélectionnable : cliquez dessus pour faire l'appel.</p>
        <div className="planning-legend" aria-label="Légende des séances">
          <span><i className="planning-legend__swatch planning-legend__swatch--current" />En cours</span>
          <span><i className="planning-legend__swatch" />À venir</span>
        </div>
      </div>

      {errorMessage ? (
        <div className="planning-page__error">
          <Alert tone="error">{errorMessage}</Alert>
          <Button type="button" onClick={() => void loadSeances(week.from, week.to)}>
            Réessayer
          </Button>
        </div>
      ) : null}
      {isLoading ? <LoadingIndicator /> : null}
      {!isLoading && !errorMessage ? (
        <>
          {seances.length === 0 ? (
            <p className="planning-page__empty">Aucune séance planifiée cette semaine.</p>
          ) : null}
          <WeeklyCalendar days={week.days} todayKey={todayKey} seancesByDate={seancesByDate} />
        </>
      ) : null}
    </section>
  )
}

function WeeklyCalendar({
  days,
  todayKey,
  seancesByDate,
}: {
  days: ReturnType<typeof getParisWeek>['days']
  todayKey: string
  seancesByDate: Map<string, PlanningSeance[]>
}) {
  return (
    <div className="planning-calendar" role="table" aria-label="Emploi du temps de la semaine">
      <div className="planning-calendar__header" role="row">
        <div className="planning-calendar__corner" role="columnheader" />
        {days.map((day) => (
          <div
            className={`planning-calendar__day-heading${day.dateKey === todayKey ? ' is-today' : ''}`}
            role="columnheader"
            key={day.dateKey}
          >
            <span>{formatWeekday(day.date)}</span>
            <strong>{formatShortDate(day.date)}</strong>
          </div>
        ))}
      </div>
      <div className="planning-calendar__body" role="row">
        <div className="planning-calendar__times" aria-hidden="true">
          {HOURS.map((hour) => <span key={hour}>{String(hour).padStart(2, '0')}:00</span>)}
        </div>
        {days.map((day) => (
          <div
            className={`planning-calendar__day${day.dateKey === todayKey ? ' is-today' : ''}`}
            role="cell"
            key={day.dateKey}
          >
            <span className="planning-calendar__mobile-heading">
              {formatWeekday(day.date)} {formatShortDate(day.date)}
            </span>
            {(seancesByDate.get(day.dateKey) ?? []).map((seance) => (
              <PlanningEvent key={seance.id} seance={seance} />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

function PlanningEvent({ seance }: { seance: PlanningSeance }) {
  const className = [
    'planning-event',
    seance.canAct ? 'planning-event--current' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <article className={className} style={getEventStyle(seance)}>
      <Link className="planning-event__details" to={`/formateur/seances/${seance.id}`}>
        <span className="planning-event__time">{formatTimeRange(seance.startsAt, seance.endsAt)}</span>
        {seance.canAct ? <span className="planning-event__status">En cours</span> : null}
        <strong>{seance.title}</strong>
        <span>{seance.classroom.name} · {seance.location}</span>
      </Link>
      {seance.canAct ? (
        <Link className="planning-event__action" to={`/formateur/seances/${seance.id}/appel`}>
          Faire l'appel <span aria-hidden="true">→</span>
        </Link>
      ) : null}
    </article>
  )
}

function getEventStyle(seance: PlanningSeance): CSSProperties {
  const [startHour, startMinute] = seanceTime(seance.startsAt)
  const [endHour, endMinute] = seanceTime(seance.endsAt)
  const start = Math.max(DAY_START_MINUTES, Math.min(DAY_END_MINUTES, startHour * 60 + startMinute))
  const end = Math.max(start, Math.min(DAY_END_MINUTES, endHour * 60 + endMinute))
  const top = ((start - DAY_START_MINUTES) / 60) * PIXELS_PER_HOUR
  const height = Math.max(MIN_EVENT_HEIGHT, ((end - start) / 60) * PIXELS_PER_HOUR)

  return { top: `${top}px`, height: `${height}px` }
}

function seanceTime(isoDate: string): [number, number] {
  const [hour, minute] = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .format(new Date(isoDate))
    .split(':')
    .map(Number)

  return [hour, minute]
}
