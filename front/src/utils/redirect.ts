/**
 * Caractères qui rendent un chemin douteux : la barre oblique inverse (que les navigateurs
 * traitent comme `/`, donc `/\evil.com` mène ailleurs) et les blancs (les navigateurs
 * suppriment la tabulation ou le retour à la ligne : `/\t/evil.com` devient `//evil.com`).
 */
const SUSPICIOUS_CHARACTERS = /[\\\s]/

/**
 * Valide l'adresse de retour après la connexion (paramètre `redirect` de l'URL).
 * Seul un chemin interne (`/…`) est accepté, pour éviter une redirection ouverte
 * vers un autre site (`//evil.com`, `https://…`, `javascript:…`).
 *
 * @returns le chemin inchangé s'il est sûr, sinon `null`
 */
export function getSafeRedirect(value: string | null | undefined): string | null {
  if (!value) return null
  if (!value.startsWith('/')) return null
  if (value.startsWith('//')) return null
  if (SUSPICIOUS_CHARACTERS.test(value)) return null
  return value
}
