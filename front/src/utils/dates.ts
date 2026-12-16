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

const timeFormatter = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
})

/** Date complète, ex. `jeudi 17 décembre 2026`. */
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

/** Plage horaire, ex. `09:30 – 11:00`. */
export function formatTimeRange(startIsoDate: string, endIsoDate: string): string {
  return formatTime(startIsoDate) + TIME_RANGE_SEPARATOR + formatTime(endIsoDate)
}
