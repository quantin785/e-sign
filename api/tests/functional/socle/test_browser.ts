import env from '#start/env'

/**
 * Nom du cookie de session d'Adonis (config/session.ts).
 */
export const SESSION_COOKIE = 'adonis-session'

/**
 * Nom du cookie qui porte le jeton CSRF, lu par le front.
 */
export const XSRF_COOKIE = 'XSRF-TOKEN'

/**
 * Réponse simplifiée d'une requête du navigateur de test.
 */
export type BrowserResponse = {
  status: number
  headers: Headers
  body: any
}

/**
 * Options d'une requête d'écriture.
 * `xsrfToken` : absent = jeton lu dans le cookie XSRF-TOKEN (comme le front),
 * `null` = aucun en-tête, chaîne = valeur envoyée telle quelle.
 */
type WriteOptions = {
  xsrfToken?: string | null
}

/**
 * Retrouve la ligne `Set-Cookie` brute d'un cookie (avec ses attributs).
 * Accepte l'en-tête tel que le donne le client Japa (chaîne, tableau ou absent).
 */
export function findSetCookie(
  setCookies: string | string[] | undefined,
  name: string
): string | undefined {
  const lines = typeof setCookies === 'string' ? [setCookies] : (setCookies ?? [])
  return lines.find((line) => line.startsWith(`${name}=`))
}

/**
 * Petit navigateur pour suivre une VRAIE session d'une requête à l'autre.
 *
 * Le client Japa ne convient pas ici : son plugin de session remplace le cookie
 * de session à chaque requête et détruit la session à la fin de chaque requête.
 * Ce navigateur garde les cookies bruts reçus et les renvoie, comme un vrai
 * navigateur, et recopie le cookie XSRF-TOKEN dans l'en-tête X-XSRF-TOKEN.
 */
export class TestBrowser {
  #cookies = new Map<string, string>()

  /**
   * Crée un navigateur qui possède déjà ces cookies (valeurs brutes).
   */
  static withCookies(cookies: Record<string, string>) {
    const browser = new TestBrowser()
    Object.entries(cookies).forEach(([name, value]) => browser.#cookies.set(name, value))
    return browser
  }

  /**
   * Valeur brute d'un cookie reçu, ou `undefined`.
   */
  cookie(name: string) {
    return this.#cookies.get(name)
  }

  /**
   * Copie de tous les cookies reçus (valeurs brutes), à passer à `withCookies`.
   */
  cookies(): Record<string, string> {
    return Object.fromEntries(this.#cookies)
  }

  async get(path: string): Promise<BrowserResponse> {
    return this.#send('GET', path, {})
  }

  async post(path: string, body: object = {}, options: WriteOptions = {}) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    const xsrfToken = options.xsrfToken === undefined ? this.cookie(XSRF_COOKIE) : options.xsrfToken
    if (xsrfToken) headers['X-XSRF-TOKEN'] = xsrfToken

    return this.#send('POST', path, headers, JSON.stringify(body))
  }

  /**
   * Ouvre une session anonyme (comme le front au chargement : GET /api/me),
   * puis se connecte avec le formulaire de connexion.
   */
  async login(email: string, password: string) {
    await this.get('/api/me')
    return this.post('/api/auth/login', { email, password })
  }

  async #send(method: string, path: string, headers: Record<string, string>, body?: string) {
    const response = await fetch(`http://${env.get('HOST')}:${env.get('PORT')}${path}`, {
      method,
      body,
      headers: { ...headers, Cookie: this.#cookieHeader() },
    })
    this.#storeCookies(response.headers.getSetCookie())

    const isJson = response.headers.get('content-type')?.includes('application/json')
    const responseBody = isJson ? await response.json() : await response.text()
    return { status: response.status, headers: response.headers, body: responseBody }
  }

  #cookieHeader() {
    return [...this.#cookies].map(([name, value]) => `${name}=${value}`).join('; ')
  }

  /**
   * Garde la dernière valeur de chaque cookie ; un cookie vidé par le serveur est oublié.
   */
  #storeCookies(setCookies: string[]) {
    setCookies.forEach((line) => {
      const [nameAndValue] = line.split(';')
      const separatorIndex = nameAndValue.indexOf('=')
      const name = nameAndValue.slice(0, separatorIndex)
      const value = nameAndValue.slice(separatorIndex + 1)

      if (value === '') {
        this.#cookies.delete(name)
        return
      }
      this.#cookies.set(name, value)
    })
  }
}
