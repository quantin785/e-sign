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

/** Date au format français court, ex. `17/12/26`. */
export function formatDate(isoDate: string): string {
  return dateFormatter.format(new Date(isoDate))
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
