import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { QrDisplay, RollCall } from '../../../api/seanceLive'
import {
  NETWORK_ERROR_MESSAGE,
  adminUser,
  getRequestsTo,
  json,
  mockFetch,
  networkError,
  pendingReply,
  setXsrfCookie,
  trainerUser,
  type Reply,
} from '../../../test/fixtures'
import { renderApp } from '../../../test/renderApp'

// L'image du QR est simulée : la donnée renvoyée permet de retrouver l'URL encodée.
const toDataUrlMock = vi.hoisted(() => vi.fn())
vi.mock('qrcode', () => ({
  default: { toDataURL: toDataUrlMock },
  toDataURL: toDataUrlMock,
}))

const PAGE_URL = '/formateur/seances/1/qr'
const POST_QR = 'POST /api/seances/1/qr'
const GET_QR = 'GET /api/seances/1/qr/current'
const GET_ROLL_CALL = 'GET /api/seances/1/roll-call'
const ME_ROUTE = 'GET /api/me'
const SEANCE_TITLE = 'Algorithmique'
const RETRY_DELAY_MS = 5000

function makeRollCall(): RollCall {
  return {
    seance: {
      id: 1,
      title: SEANCE_TITLE,
      startsAt: '2026-12-17T08:00:00.000Z',
      endsAt: '2026-12-17T10:00:00.000Z',
      location: 'Salle 12',
      status: 'OPEN',
      classroom: { id: 1, name: 'Classe A' },
      trainer: { id: 2, firstName: 'Tina', lastName: 'Trainer' },
      rollCallValidatedAt: '2026-12-17T08:05:00.000Z',
      closedAt: null,
    },
    students: [],
    isEditable: false,
  }
}

function makeQr(changes: Partial<QrDisplay> = {}): QrDisplay {
  return {
    seanceId: 1,
    code: 'abc',
    scanPath: '/scan?seance=1&code=abc',
    rotationSeconds: 30,
    secondsRemaining: 30,
    expiresAt: '2026-12-17T11:30:00.000Z',
    ...changes,
  }
}

/** URL que le QR doit encoder : l'origine de la page + le chemin donné par l'API. */
function scanUrl(code: string) {
  return `${window.location.origin}/scan?seance=1&code=${code}`
}

/** Les timers sont simulés : on les fait avancer à la main et on laisse React se mettre à jour. */
async function advance(milliseconds: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds)
  })
}

/** Affiche la page, avec le formateur connecté, et laisse passer les premières réponses. */
async function openPage(routes: Record<string, Reply | Reply[]>, user = trainerUser) {
  setXsrfCookie('tok')
  const fetchMock = mockFetch({ [ME_ROUTE]: json(200, { user }), [GET_ROLL_CALL]: json(200, makeRollCall()), ...routes })
  renderApp(PAGE_URL)
  await advance(0)
  await advance(0)
  return fetchMock
}

function qrImage() {
  return screen.queryByAltText('QR code de la séance')
}

describe('QrPage', () => {
  const originalRequestFullscreen = document.documentElement.requestFullscreen

  beforeEach(() => {
    vi.useFakeTimers()
    toDataUrlMock.mockImplementation(
      async (url: string) => `data:image/png;base64,${encodeURIComponent(url)}`,
    )
  })

  afterEach(() => {
    vi.useRealTimers()
    toDataUrlMock.mockReset()
    document.documentElement.requestFullscreen = originalRequestFullscreen
  })

  it('T49 — le QR encode origin + scanPath, avec compte à rebours, barre et « Valide jusqu’à 12:30 »', async () => {
    await openPage({ [POST_QR]: json(200, makeQr()) })

    expect(qrImage()).toBeInTheDocument()
    expect(toDataUrlMock.mock.calls.map(([url]) => url)).toContain(scanUrl('abc'))
    expect(screen.getByText(/Nouveau code dans 30 s/)).toBeInTheDocument()
    const progressBar = screen.getByRole('progressbar')
    expect(progressBar).toHaveAttribute('aria-valuemax', '30')
    expect(progressBar).toHaveAttribute('aria-valuenow', '30')
    expect(screen.getByText(/Valide jusqu.à 12:30/)).toBeInTheDocument()
  })

  it('affiche le titre de la séance et sa ligne « date · horaire · salle · classe »', async () => {
    await openPage({ [POST_QR]: json(200, makeQr()) })

    expect(screen.getByRole('heading', { level: 1, name: SEANCE_TITLE })).toBeInTheDocument()
    expect(screen.getByText(/Salle 12 · Classe A/)).toBeInTheDocument()
  })

  it('garde un titre de repli et un QR fonctionnel si le chargement de la séance échoue', async () => {
    await openPage({
      [POST_QR]: json(200, makeQr()),
      [GET_ROLL_CALL]: json(500, { message: 'Erreur serveur.' }),
    })

    expect(screen.getByRole('heading', { level: 1, name: 'QR de la séance' })).toBeInTheDocument()
    expect(qrImage()).toBeInTheDocument()
  })

  it('T50 — au changement de fenêtre, le compte à rebours diminue et le QR encode le nouveau code', async () => {
    await openPage({
      [POST_QR]: json(200, makeQr({ secondsRemaining: 3 })),
      [GET_QR]: json(
        200,
        makeQr({ code: 'def', scanPath: '/scan?seance=1&code=def', secondsRemaining: 30 })
      ),
    })

    await advance(1000)

    expect(screen.getByText(/Nouveau code dans 2 s/)).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2')

    await advance(2500)

    expect(toDataUrlMock.mock.calls.map(([url]) => url)).toContain(scanUrl('def'))
    expect(qrImage()?.getAttribute('src')).toContain(encodeURIComponent(scanUrl('def')))
    expect(screen.getByText(/Nouveau code dans 30 s/)).toBeInTheDocument()
  })

  it.each([403, 404, 409])(
    'T51 — sur %i : message de l’API, lien « Retour à l’appel », aucun QR',
    async (status) => {
      await openPage({
        [POST_QR]: json(status, { message: 'Message de l’API.' }),
      })

      expect(screen.getByRole('alert')).toHaveTextContent('Message de l’API.')
      const backLink = screen.getByRole('link', { name: /Retour à l.appel/ })
      expect(backLink).toHaveAttribute('href', '/formateur/seances/1/appel')
      expect(qrImage()).not.toBeInTheDocument()
      expect(screen.queryByText(/Nouveau code dans/)).not.toBeInTheDocument()
    },
  )

  it('T52 — sur une erreur réseau : message en français sans QR, puis le QR après l’essai suivant', async () => {
    await openPage({ [POST_QR]: [networkError(), json(200, makeQr())] })

    expect(screen.getByText(NETWORK_ERROR_MESSAGE)).toBeInTheDocument()
    expect(qrImage()).not.toBeInTheDocument()

    await advance(RETRY_DELAY_MS)

    expect(qrImage()).toBeInTheDocument()
    expect(screen.queryByText(NETWORK_ERROR_MESSAGE)).not.toBeInTheDocument()
  })

  it('T53 — chargement, puis « Plein écran » appelle requestFullscreen une fois', async () => {
    const requestFullscreen = vi.fn()
    document.documentElement.requestFullscreen = requestFullscreen
    const pendingPost = pendingReply()
    await openPage({ [POST_QR]: pendingPost.reply })
    // Avant la réponse : indicateur de chargement, pas encore de QR.
    expect(screen.getByText(/Chargement/)).toBeInTheDocument()
    expect(qrImage()).not.toBeInTheDocument()

    await act(async () => {
      await pendingPost.resolveWith(json(200, makeQr()))
    })
    await advance(0)
    fireEvent.click(screen.getByRole('button', { name: /Plein écran/ }))

    expect(requestFullscreen).toHaveBeenCalledTimes(1)
  })

  it('T53 — variante : sans l’API Fullscreen, le bouton « Plein écran » n’est pas proposé', async () => {
    Reflect.deleteProperty(document.documentElement, 'requestFullscreen')
    await openPage({ [POST_QR]: json(200, makeQr()) })

    expect(qrImage()).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Plein écran/ })).not.toBeInTheDocument()
  })

  it.each([
    ['FORMATEUR', trainerUser],
    ['ADMIN', adminUser],
  ])('T54 — routage réel : %s voit la page QR plein écran, sans en-tête', async (_role, user) => {
    const fetchMock = await openPage({ [POST_QR]: json(200, makeQr()) }, user)

    expect(qrImage()).toBeInTheDocument()
    expect(getRequestsTo(fetchMock, POST_QR)).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /Déconnexion/ })).not.toBeInTheDocument()
  })
})
