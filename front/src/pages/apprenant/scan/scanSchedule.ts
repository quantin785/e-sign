import type { Seance } from '../../../api/types'
import { formatDate, formatTimeRange } from '../../../utils/dates'

const TODAY_LABEL = "Aujourd'hui"

/**
 * Jour de la séance et horaires : « Aujourd'hui · 09:00 – 12:30 » si la séance a lieu
 * aujourd'hui (jour de Paris), sinon la date longue : « jeudi 17 décembre 2026 · 09:00 – 12:30 ».
 */
export function formatSeanceSchedule(seance: Seance): string {
  const isToday = formatDate(seance.startsAt) === formatDate(new Date().toISOString())
  const day = isToday ? TODAY_LABEL : formatDate(seance.startsAt)
  return `${day} · ${formatTimeRange(seance.startsAt, seance.endsAt)}`
}
