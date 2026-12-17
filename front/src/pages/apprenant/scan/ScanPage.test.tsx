import { StrictMode } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { RouterProvider, createMemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { routes } from '../../../App'
import { AuthProvider } from '../../../auth/AuthContext'
import type { Seance, User } from '../../../api/types'
import type { ScanResult, SignResult } from '../../../api/scan'
import {
  NETWORK_ERROR_MESSAGE,
  getRequestsTo,
  json,
  mockFetch,
  networkError,
  pendingReply,
  setXsrfCookie,
  studentUser,
  type Reply,
} from '../../../test/fixtures'
import { currentPath, renderApp, submitLoginForm } from '../../../test/renderApp'

const PAGE_URL = '/scan?seance=1&code=abc'
const ME_ROUTE = 'GET /api/me'
const SCAN_ROUTE = 'POST /api/scan'
const SIGN_ROUTE = 'POST /api/seances/1/sign'
const SEANCE_TITLE = 'Développement web'
const SIGNATURE_DATA_URL = 'data:image/png;base64,TEST'
const INVALID_QR_MESSAGE = "Ce QR n'est pas valide. Rescannez le QR affiché au tableau."
const CLOSED_DURING_SIGN_MESSAGE = "La séance a été clôturée. Votre signature n'a pas été enregistrée."
const SIGN_BUTTON = 'Valider ma présence'
const EMPTY_DRAWING_MESSAGE = 'Veuillez signer dans la zone prévue.'
const PAD_LABEL = 'Zone de signature'
/** Jour de la séance de test, à l'heure de Paris : « Aujourd'hui » ce jour-là. */
const SEANCE_DAY_NOW = new Date('2026-12-17T08:00:00.000Z')
const OTHER_DAY_NOW = new Date('2026-12-20T08:00:00.000Z')

const alice: User = { ...studentUser, firstName: 'Alice' }

const seance: Seance = {
  id: 1,
  title: SEANCE_TITLE,
  startsAt: '2026-12-17T09:00:00.000Z',
  endsAt: '2026-12-17T10:30:00.000Z',
  location: 'Salle B204',
  status: 'OPEN',
  classroom: { id: 1, name: 'Dev 2026' },
  trainer: { id: 2, firstName: 'Paul', lastName: 'Martin' },
  rollCallValidatedAt: '2026-12-17T09:02:00.000Z',
  closedAt: null,
}

const scanResult: ScanResult = { seance, signTicketExpiresAt: '2026-12-17T09:10:00.000Z' }

const signResult: SignResult = {
  seance,
  emargement: {
    id: 9,
    student: { id: alice.id, firstName: 'Alice', lastName: 'Bernard' },
    status: 'PRESENT',
    finalStatus: null,
    signedAt: '2026-12-17T09:05:00.000Z',
    method: 'QR',
    manualReason: null,
  },
}

/** Faux contexte 2D : jsdom n'a pas de canvas. */
const fakeContext = {
  beginPath: vi.fn(),
  moveTo: vi.fn(),
  lineTo: vi.fn(),
  stroke: vi.fn(),
  clearRect: vi.fn(),
  scale: vi.fn(),
}

/** Affiche la page avec l'apprenant connecté et les réponses simulées données. */
function openPage(routesToMock: Record<string, Reply | Reply[]>, url = PAGE_URL) {
  setXsrfCookie('tok')
  const fetchMock = mockFetch({ [ME_ROUTE]: json(200, { user: alice }), ...routesToMock })
  const router = renderApp(url)
  return { fetchMock, router }
}

/** Un tracé complet au pointeur (doigt ou souris) sur la zone de signature. */
function drawStroke(pointerType: 'touch' | 'mouse' = 'touch') {
  const pad = screen.getByLabelText(PAD_LABEL)
  const init = { pointerId: 1, pointerType, isPrimary: true }
  fireEvent.pointerDown(pad, { ...init, clientX: 10, clientY: 10, buttons: 1 })
  fireEvent.pointerMove(pad, { ...init, clientX: 40, clientY: 25, buttons: 1 })
  fireEvent.pointerUp(pad, { ...init, clientX: 40, clientY: 25 })
}

function signButton() {
  return screen.getByRole('button', { name: SIGN_BUTTON })
}

/** Attend l'écran de signature, trace, et clique sur « Valider ma présence ». */
async function drawAndSubmit() {
  await screen.findByText('Signez votre présence')
  drawStroke()
  await waitFor(() => expect(signButton()).toBeEnabled())
  fireEvent.click(signButton())
}

describe('ScanPage', () => {
  beforeEach(() => {
    // Seule la date est simulée : les minuteries réelles restent utilisables par waitFor.
    vi.useFakeTimers({ toFake: ['Date'], now: SEANCE_DAY_NOW })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      fakeContext as unknown as CanvasRenderingContext2D,
    )
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(SIGNATURE_DATA_URL)
    Object.values(fakeContext).forEach((mock) => mock.mockClear())
    // jsdom n'a pas la capture du pointeur.
    Element.prototype.setPointerCapture = vi.fn()
    Element.prototype.releasePointerCapture = vi.fn()
  })

  afterEach(() => {
    vi.useRealTimers()
    Reflect.deleteProperty(Element.prototype, 'setPointerCapture')
    Reflect.deleteProperty(Element.prototype, 'releasePointerCapture')
  })

  it('T49 — retour au scan après connexion, avec la vraie page : le scan part avec les paramètres de l’URL', async () => {
    setXsrfCookie('tok')
    const fetchMock = mockFetch({
      [ME_ROUTE]: json(401, {}),
      'POST /api/auth/login': json(200, { user: alice }),
      [SCAN_ROUTE]: json(200, scanResult),
    })
    const router = renderApp(PAGE_URL)

    await waitFor(() => expect(currentPath(router)).toBe('/login?redirect=%2Fscan%3Fseance%3D1%26code%3Dabc'))
    await submitLoginForm('a1@esign.fr', 'password')

    await waitFor(() => expect(currentPath(router)).toBe(PAGE_URL))
    expect(await screen.findByText('Signez votre présence')).toBeInTheDocument()
    const scanRequests = getRequestsTo(fetchMock, SCAN_ROUTE)
    expect(scanRequests).toHaveLength(1)
    expect(JSON.parse(scanRequests[0].body as string)).toEqual({ seanceId: 1, code: 'abc' })
  })

  it('T51 — le scan est lancé une seule fois, même avec le double montage de StrictMode', async () => {
    setXsrfCookie('tok')
    const scanResponse = pendingReply()
    const fetchMock = mockFetch({ [ME_ROUTE]: json(200, { user: alice }), [SCAN_ROUTE]: scanResponse.reply })
    const router = createMemoryRouter(routes, { initialEntries: [PAGE_URL] })

    render(
      <StrictMode>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </StrictMode>,
    )

    await waitFor(() => expect(getRequestsTo(fetchMock, SCAN_ROUTE)).toHaveLength(1))
    expect(screen.getByRole('status')).toBeInTheDocument()
    await scanResponse.resolveWith(json(200, scanResult))
    expect(await screen.findByText('Signez votre présence')).toBeInTheDocument()
    expect(getRequestsTo(fetchMock, SCAN_ROUTE)).toHaveLength(1)
  })

  it.each([
    '/scan?code=abc',
    '/scan?seance=1',
    '/scan?seance=abc&code=x',
    '/scan?seance=-1&code=x',
  ])('T52 — paramètre manquant ou non numérique (%s) : message sans appel à l’API', async (url) => {
    const { fetchMock } = openPage({}, url)

    expect(await screen.findByText(INVALID_QR_MESSAGE)).toBeInTheDocument()
    expect(getRequestsTo(fetchMock, SCAN_ROUTE)).toHaveLength(0)
    expect(screen.getByRole('link', { name: "Retour à l'accueil" })).toBeInTheDocument()
  })

  it("T53 — après un scan réussi, l'écran de signature de la maquette 1.2 s'affiche", async () => {
    openPage({ [SCAN_ROUTE]: json(200, scanResult) })

    expect(await screen.findByText('Signez votre présence')).toBeInTheDocument()
    expect(screen.getByText(/Bonjour Alice/)).toBeInTheDocument()
    expect(screen.getByText(SEANCE_TITLE)).toBeInTheDocument()
    expect(screen.getByText('En cours')).toBeInTheDocument()
    expect(screen.getByText("Aujourd'hui · 10:00 – 11:30")).toBeInTheDocument()
    expect(screen.getByText('Salle B204')).toBeInTheDocument()
    expect(screen.queryByText(/Salle Salle/)).not.toBeInTheDocument()
    expect(screen.getByText('Paul Martin · Dev 2026')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Votre signature' })).toBeInTheDocument()
    expect(screen.getByText('Signez avec le doigt')).toBeInTheDocument()
    expect(screen.getByLabelText(PAD_LABEL)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Effacer' })).toBeInTheDocument()
    expect(
      screen.getByText("Heure enregistrée par le serveur. Vous ne pouvez signer qu'une fois pour cette séance."),
    ).toBeInTheDocument()
    expect(signButton()).toBeInTheDocument()
    expect(screen.queryByText(/Position vérifiée/)).not.toBeInTheDocument()
  })

  it('T54 — tracé vide bloqué ; un tracé au pointeur (doigt ou souris) active « Valider » ; « Effacer » le désactive de nouveau', async () => {
    const { fetchMock } = openPage({ [SCAN_ROUTE]: json(200, scanResult) })
    await screen.findByText('Signez votre présence')
    const setPointerCapture = Element.prototype.setPointerCapture as ReturnType<typeof vi.fn>

    expect(signButton()).toBeDisabled()
    // Absent de la maquette : seule la description du bouton, pour les lecteurs d'écran, le porte.
    expect(signButton()).toHaveAccessibleDescription(EMPTY_DRAWING_MESSAGE)
    fireEvent.click(signButton())
    expect(getRequestsTo(fetchMock, SIGN_ROUTE)).toHaveLength(0)

    drawStroke('touch')
    expect(setPointerCapture).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(signButton()).toBeEnabled())
    expect(signButton()).not.toHaveAccessibleDescription()

    fireEvent.click(screen.getByRole('button', { name: 'Effacer' }))
    await waitFor(() => expect(signButton()).toBeDisabled())
    expect(fakeContext.clearRect).toHaveBeenCalled()

    drawStroke('mouse')
    expect(setPointerCapture).toHaveBeenCalledTimes(2)
    await waitFor(() => expect(signButton()).toBeEnabled())
    expect(getRequestsTo(fetchMock, SIGN_ROUTE)).toHaveLength(0)
  })

  it('T54b — un simple appui ou un trait minuscule ne compte pas comme une signature', async () => {
    openPage({ [SCAN_ROUTE]: json(200, scanResult) })
    await screen.findByText('Signez votre présence')
    const pad = screen.getByLabelText(PAD_LABEL)
    const init = { pointerId: 1, pointerType: 'touch', isPrimary: true }

    // Un appui sans bouger : un point, pas une signature.
    fireEvent.pointerDown(pad, { ...init, clientX: 10, clientY: 10, buttons: 1 })
    fireEvent.pointerUp(pad, { ...init, clientX: 10, clientY: 10 })
    expect(signButton()).toBeDisabled()

    // Un trait de 5 px : toujours trop court.
    fireEvent.pointerDown(pad, { ...init, clientX: 10, clientY: 10, buttons: 1 })
    fireEvent.pointerMove(pad, { ...init, clientX: 15, clientY: 10, buttons: 1 })
    fireEvent.pointerUp(pad, { ...init, clientX: 15, clientY: 10 })
    expect(signButton()).toBeDisabled()

    // Un vrai tracé active « Valider ».
    drawStroke('touch')
    await waitFor(() => expect(signButton()).toBeEnabled())
  })

  it('T55 — envoi : la signature du canvas part une seule fois, le bouton est désactivé pendant l’envoi', async () => {
    const signResponse = pendingReply()
    const { fetchMock } = openPage({ [SCAN_ROUTE]: json(200, scanResult), [SIGN_ROUTE]: signResponse.reply })
    await screen.findByText('Signez votre présence')
    drawStroke()
    await waitFor(() => expect(signButton()).toBeEnabled())

    fireEvent.click(signButton())
    fireEvent.click(signButton())

    await waitFor(() => expect(signButton()).toBeDisabled())
    const signRequests = getRequestsTo(fetchMock, SIGN_ROUTE)
    expect(signRequests).toHaveLength(1)
    expect(JSON.parse(signRequests[0].body as string)).toEqual({ signature: SIGNATURE_DATA_URL })
    await signResponse.resolveWith(json(200, signResult))
  })

  it("T56 — confirmation (maquette 1.3) : « Présence enregistrée », titre et heure de l'API en heure de Paris, lien vers /apprenant", async () => {
    openPage({ [SCAN_ROUTE]: json(200, scanResult), [SIGN_ROUTE]: json(200, signResult) })

    await drawAndSubmit()

    expect(await screen.findByText('Présence enregistrée')).toBeInTheDocument()
    expect(screen.getByText(`${SEANCE_TITLE} · signée à 10:05`)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voir mon planning' })).toHaveAttribute('href', '/apprenant')
    expect(screen.queryByLabelText(PAD_LABEL)).not.toBeInTheDocument()
  })

  it.each([
    [403, "Votre formateur ne vous a pas marqué présent à l'appel. Votre tentative lui a été signalée.", "Vous n'êtes pas marqué présent"],
    [409, 'Vous avez déjà signé cette séance à 10:05.', 'Déjà signé'],
    [422, "Ce QR n'est plus valide. Rescannez le QR affiché au tableau.", 'QR expiré'],
    [409, "Cette séance est clôturée : la signature n'est plus possible.", 'Séance clôturée'],
    [409, "La signature n'est pas ouverte pour cette séance.", 'Signature pas encore ouverte'],
    [403, "Vous n'êtes pas inscrit dans la classe de cette séance. Contactez votre formateur.", "Vous n'êtes pas inscrit"],
  ])('T57 — erreur %i de l’API au scan : titre « %s » propre au refus, message, sans carte ni zone de signature', async (status, message, title) => {
    openPage({ [SCAN_ROUTE]: json(status, { message }) })

    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
    expect(screen.getByText(message)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: "Retour à l'accueil" })).toBeInTheDocument()
    expect(screen.queryByText(SEANCE_TITLE)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(PAD_LABEL)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: SIGN_BUTTON })).not.toBeInTheDocument()
  })

  it("T57b — le refus « pas marqué présent » affiche le texte d'aide de la maquette 1.4, les autres non", async () => {
    openPage({
      [SCAN_ROUTE]: json(403, { message: "Votre formateur ne vous a pas marqué présent à l'appel. Votre tentative lui a été signalée." }),
    })

    expect(
      await screen.findByText('Vous êtes en salle ? Signalez-vous au formateur : il peut corriger l’appel.'),
    ).toBeInTheDocument()
  })

  it("T57c — message inconnu : titre par défaut « Signature impossible », sans texte d'aide", async () => {
    openPage({ [SCAN_ROUTE]: json(409, { message: 'Autre refus.' }) })

    expect(await screen.findByRole('heading', { name: 'Signature impossible' })).toBeInTheDocument()
    expect(screen.queryByText(/Vous êtes en salle/)).not.toBeInTheDocument()
  })

  it("T57d — date de la séance : « Aujourd'hui » le jour même, la date longue un autre jour", async () => {
    vi.setSystemTime(OTHER_DAY_NOW)
    openPage({ [SCAN_ROUTE]: json(200, scanResult) })

    expect(await screen.findByText('jeudi 17 décembre 2026 · 10:00 – 11:30')).toBeInTheDocument()
  })

  it("T58 — erreur métier à la signature (parcours 17) : écran d'erreur avec le message de l'API et la carte de la séance", async () => {
    openPage({
      [SCAN_ROUTE]: json(200, scanResult),
      [SIGN_ROUTE]: json(409, { message: CLOSED_DURING_SIGN_MESSAGE }),
    })

    await drawAndSubmit()

    expect(await screen.findByRole('heading', { name: 'Séance clôturée' })).toBeInTheDocument()
    expect(screen.getByText(CLOSED_DURING_SIGN_MESSAGE)).toBeInTheDocument()
    expect(screen.getByText(SEANCE_TITLE)).toBeInTheDocument()
    expect(screen.getByText("Aujourd'hui · 10:00 – 11:30 · Salle B204")).toBeInTheDocument()
    expect(screen.getByText('Formateur : Paul Martin')).toBeInTheDocument()
    expect(screen.queryByLabelText(PAD_LABEL)).not.toBeInTheDocument()
  })

  it("T59 — erreur 422 à la signature (tracé trop lourd) : l'apprenant reste sur l'écran de signature et peut renvoyer sans rescanner", async () => {
    const tooHeavy = 'Signature trop volumineuse, effacez et recommencez.'
    const { fetchMock } = openPage({
      [SCAN_ROUTE]: json(200, scanResult),
      [SIGN_ROUTE]: [json(422, { errors: [{ field: 'signature', message: tooHeavy }] }), json(200, signResult)],
    })

    await drawAndSubmit()

    expect(await screen.findByText(tooHeavy)).toBeInTheDocument()
    expect(screen.getByLabelText(PAD_LABEL)).toBeInTheDocument()
    expect(signButton()).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Effacer' }))
    drawStroke()
    await waitFor(() => expect(signButton()).toBeEnabled())
    fireEvent.click(signButton())

    expect(await screen.findByText('Présence enregistrée')).toBeInTheDocument()
    expect(getRequestsTo(fetchMock, SCAN_ROUTE)).toHaveLength(1)
    expect(getRequestsTo(fetchMock, SIGN_ROUTE)).toHaveLength(2)
  })

  it('T60 — erreur réseau au scan : message du client et bouton « Réessayer » qui relance le scan', async () => {
    const { fetchMock } = openPage({ [SCAN_ROUTE]: [networkError(), json(200, scanResult)] })

    expect(await screen.findByText(NETWORK_ERROR_MESSAGE)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))

    expect(await screen.findByText('Signez votre présence')).toBeInTheDocument()
    expect(getRequestsTo(fetchMock, SCAN_ROUTE)).toHaveLength(2)
  })
})
