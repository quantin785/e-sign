/**
 * Formatage des dates en français, toujours à l'heure de Paris.
 * Le fuseau est forcé : le résultat ne dépend pas du fuseau du poste ou du conteneur.
 * Les dates reçues sont des chaînes ISO de l'API (l'heure qui fait foi est celle du serveur).
 */

const LOCALE = 'fr-FR'
const TIME_ZONE = 'Europe/Paris'
const TIME_RANGE_SEPARATOR = ' – '

const dateFormatter = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

const numericDateFormatter = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: '2-digit',
})

const dateTimeLocalFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

const datePartsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

const dateTimePartsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

const weekdayFormatter = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  weekday: 'long',
})

const shortDateFormatter = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  day: 'numeric',
  month: 'short',
})

const dayFormatter = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  day: 'numeric',
})

const monthFormatter = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  month: 'long',
})

const yearFormatter = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  year: 'numeric',
})

const timeFormatter = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
})

type ParisDateParts = { year: number; month: number; day: number }
export type ParisWeekDay = ParisDateParts & { dateKey: string; date: Date }
export type ParisWeek = { days: ParisWeekDay[]; from: string; to: string; label: string }

function getParisDateParts(date: Date, formatter = datePartsFormatter): ParisDateParts {
  const parts = formatter.formatToParts(date)
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))

  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
  }
}

function createDateKey({ year, month, day }: ParisDateParts): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function addCalendarDays(date: ParisDateParts, amount: number): ParisDateParts {
  const shiftedDate = new Date(Date.UTC(date.year, date.month - 1, date.day + amount, 12))
  return {
    year: shiftedDate.getUTCFullYear(),
    month: shiftedDate.getUTCMonth() + 1,
    day: shiftedDate.getUTCDate(),
  }
}

function parisMidnight(date: ParisDateParts): Date {
  const utcNoon = new Date(Date.UTC(date.year, date.month - 1, date.day, 12))
  const parts = Object.fromEntries(
    dateTimePartsFormatter.formatToParts(utcNoon).map(({ type, value }) => [type, value])
  )
  const offset = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second)
  ) - utcNoon.getTime()

  return new Date(Date.UTC(date.year, date.month - 1, date.day) - offset)
}

/** Retourne les jours ouvrés et les bornes UTC de la semaine parisienne. */
export function getParisWeek(referenceDate: Date): ParisWeek {
  const referenceParts = getParisDateParts(referenceDate)
  const referenceAtNoon = new Date(
    Date.UTC(referenceParts.year, referenceParts.month - 1, referenceParts.day, 12)
  )
  const mondayOffset = (referenceAtNoon.getUTCDay() + 6) % 7
  const monday = addCalendarDays(referenceParts, -mondayOffset)
  const days = Array.from({ length: 5 }, (_, index) => {
    const parts = addCalendarDays(monday, index)
    const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12))
    return { ...parts, date, dateKey: createDateKey(parts) }
  })
  const saturday = addCalendarDays(monday, 5)
  const from = parisMidnight(monday)
  const to = new Date(parisMidnight(saturday).getTime() - 1)
  const firstDay = days[0].date
  const lastDay = days[days.length - 1].date
  const firstMonth = monthFormatter.format(firstDay)
  const lastMonth = monthFormatter.format(lastDay)
  const dayRange =
    firstMonth === lastMonth
      ? `${dayFormatter.format(firstDay)} au ${dayFormatter.format(lastDay)} ${lastMonth}`
      : `${shortDateFormatter.format(firstDay)} au ${shortDateFormatter.format(lastDay)}`
  const year =
    yearFormatter.format(firstDay) === yearFormatter.format(lastDay)
      ? ''
      : ` ${yearFormatter.format(firstDay)} – ${yearFormatter.format(lastDay)}`

  return { days, from: from.toISOString(), to: to.toISOString(), label: `Semaine du ${dayRange}${year}` }
}

/** Formate le jour de semaine pour l'en-tête du calendrier. */
export function formatWeekday(date: Date): string {
  return weekdayFormatter.format(date)
}

/** Formate le jour et le mois dans l'en-tête du calendrier. */
export function formatShortDate(date: Date): string {
  return shortDateFormatter.format(date)
}

/** Retourne le jour civil parisien d'un instant ISO, au format YYYY-MM-DD. */
export function getParisDateKey(date: Date): string {
  return createDateKey(getParisDateParts(date))
}

/** Date complète, ex. `jeudi 17 décembre 2026`. */
export function formatDate(isoDate: string): string {
  return dateFormatter.format(new Date(isoDate))
}

/** Date courte en chiffres, ex. `17/12/26` (listes compactes de l'admin). */
export function formatNumericDate(isoDate: string): string {
  return numericDateFormatter.format(new Date(isoDate))
}

/** Heure, ex. `09:30`. */
export function formatTime(isoDate: string): string {
  return timeFormatter.format(new Date(isoDate))
}

/** Date et heure, ex. `jeudi 17 décembre 2026 à 09:30`. */
export function formatDateTime(isoDate: string): string {
  return `${formatDate(isoDate)} à ${formatTime(isoDate)}`
}

/** Convertit une date ISO en valeur compatible avec `datetime-local`, à l'heure de Paris. */
export function toParisDateTimeLocal(isoDate: string): string {
  const parts = dateTimeLocalFormatter.formatToParts(new Date(isoDate))
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`
}

/** Plage horaire, ex. `09:30 – 11:00`. */
export function formatTimeRange(startIsoDate: string, endIsoDate: string): string {
  return formatTime(startIsoDate) + TIME_RANGE_SEPARATOR + formatTime(endIsoDate)
}
