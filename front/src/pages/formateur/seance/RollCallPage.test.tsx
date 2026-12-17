import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AttendanceStatus, Seance } from '../../../api/types'
import type { RollCall, RollCallStudent } from '../../../api/seanceLive'
import {
  NETWORK_ERROR_MESSAGE,
  adminUser,
  getRequests,
  getRequestsTo,
  json,
  mockFetch,
  networkError,
  pendingReply,
  setXsrfCookie,
  studentUser,
  trainerUser,
  type Reply,
} from '../../../test/fixtures'
import { currentPath, renderApp, type AppRouter } from '../../../test/renderApp'

// Après la validation, la page de suivi s'ouvre : elle ne doit pas ouvrir de vrai flux réseau.
vi.mock('@adonisjs/transmit-client', async () => {
  const { FakeTransmit } = await import('../../../hooks/fakeTransmit')
  return { Transmit: FakeTransmit }
})

const PAGE_URL = '/formateur/seances/1/appel'
const ROLL_CALL_ROUTE = '/api/seances/1/roll-call'
const GET_ROLL_CALL = `GET ${ROLL_CALL_ROUTE}`
const PUT_ROLL_CALL = `PUT ${ROLL_CALL_ROUTE}`
const POST_VALIDATE = `POST ${ROLL_CALL_ROUTE}/validate`
const ME_ROUTE = 'GET /api/me'

const STATUS_LABELS = ['Présent', 'Retard', 'Absent', 'Excusé'] as const
type StatusLabel = (typeof STATUS_LABELS)[number]

const MISSING_STATUS_MESSAGE = 'Il manque le statut de 2 apprenant(s).'

/** 09:00 – 10:30 à Paris, le jeudi 17 décembre 2026. */
const baseSeance: Seance = {
  id: 1,
  title: 'Algorithmique',
  startsAt: '2026-12-17T08:00:00.000Z',
  endsAt: '2026-12-17T09:30:00.000Z',
  location: 'Salle 12',
  status: 'PLANNED',
  classroom: { id: 1, name: 'DWWM-2026' },
  trainer: { id: 2, firstName: 'Claire', lastName: 'Martin' },
  rollCallValidatedAt: null,
  closedAt: null,
}

function student(id: number, lastName: string, status: AttendanceStatus | null = null): RollCallStudent {
  return { id, firstName: `Prénom${id}`, lastName, status }
}

/** Trois inscrits sans statut. */
function threeStudents() {
  return [student(11, 'Adam'), student(12, 'Bernard'), student(13, 'Chevalier')]
}

function makeRollCall(
  students: RollCallStudent[],
  seanceChanges: Partial<Seance> = {},
  isEditable = true,
): RollCall {
  return { seance: { ...baseSeance, ...seanceChanges }, students, isEditable }
}

/** Même liste avec les statuts donnés (dans l'ordre), pour simuler la réponse de l'API. */
function withStatuses(students: RollCallStudent[], statuses: (AttendanceStatus | null)[]) {
  return students.map((item, index) => ({ ...item, status: statuses[index] }))
}

/** Appel validé à 13:42 UTC, soit 14:42 à Paris. */
function validatedRollCall(students: RollCallStudent[]) {
  return makeRollCall(
    students,
    { status: 'OPEN', rollCallValidatedAt: '2026-12-17T13:42:00.000Z' },
    false,
  )
}

/** Simule l'API et affiche la page ; `routes` complète ou remplace les réponses par défaut. */
function mockApi(rollCall: RollCall, routes: Record<string, Reply | Reply[]> = {}) {
  setXsrfCookie('tok')
  return mockFetch({
    [ME_ROUTE]: json(200, { user: trainerUser }),
    [GET_ROLL_CALL]: json(200, rollCall),
    [PUT_ROLL_CALL]: json(200, rollCall),
    [POST_VALIDATE]: json(200, validatedRollCall(rollCall.students)),
    ...routes,
  })
}

/** Router de la dernière page ouverte, pour lire le chemin courant après une redirection. */
let router: AppRouter

async function openPage(rollCall: RollCall, routes: Record<string, Reply | Reply[]> = {}) {
  const fetchMock = mockApi(rollCall, routes)
  router = renderApp(PAGE_URL)
  await screen.findByRole('heading', { name: `Appel · ${rollCall.seance.title}` })
  return fetchMock
}

/** Boutons d'un statut, un par inscrit, dans l'ordre de la liste. */
function statusButtons(label: StatusLabel) {
  return screen.getAllByRole('button', { name: new RegExp(`^${label}`) })
}

function chooseStatus(label: StatusLabel, studentIndex: number) {
  fireEvent.click(statusButtons(label)[studentIndex])
}

function clickButton(name: string | RegExp) {
  fireEvent.click(screen.getByRole('button', { name }))
}

const VALIDATE_BUTTON = /valider l.appel/i

/** Ouvre la confirmation (si besoin) puis clique sur « Confirmer ». */
function confirmRollCall() {
  if (!screen.queryByRole('button', { name: 'Confirmer' })) clickButton(VALIDATE_BUTTON)
  clickButton('Confirmer')
}

function expectCounter(label: string, value: number) {
  expect(screen.getByText(label).parentElement).toHaveTextContent(new RegExp(`(^|\\D)${value}(\\D|$)`))
}

function expectPressed(label: StatusLabel, studentIndex: number, isPressed: boolean) {
  expect(statusButtons(label)[studentIndex]).toHaveAttribute('aria-pressed', String(isPressed))
}

/** Écritures de l'appel. La création du QR est exclue : elle vient de la page du QR, ouverte après la validation. */
function writeRequests(fetchMock: ReturnType<typeof mockFetch>) {
  return getRequests(fetchMock).filter((request) => request.method !== 'GET' && !request.url.endsWith('/qr'))
}

/** Après la validation, le formateur arrive sur la page de suivi : QR et signatures en direct (étape 2). */
async function expectSuiviPage() {
  await waitFor(() => expect(currentPath(router)).toBe('/formateur/seances/1/suivi'))
}

describe('RollCallPage : affichage', () => {
  it('T86 — affiche « Appel · titre », la date, l’horaire, la salle et la classe', async () => {
    await openPage(makeRollCall(threeStudents()))

    expect(screen.getAllByText(/jeudi 17 décembre 2026/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/09:00/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/10:30/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Salle 12/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/DWWM-2026/).length).toBeGreaterThan(0)
  })

  it('T87 — les compteurs reflètent les données', async () => {
    const students = [
      student(11, 'Adam', 'PRESENT'),
      student(12, 'Bernard', 'LATE'),
      student(13, 'Chevalier', 'ABSENT'),
      student(14, 'Dupont', null),
    ]

    await openPage(makeRollCall(students))

    expectCounter('Présents', 1)
    expectCounter('En retard', 1)
    expectCounter('Absents', 1)
    expectCounter('Excusés', 0)
    expect(screen.getByText('Sans statut : 1')).toBeInTheDocument()
    expectCounter('Inscrits', 4)
  })

  it('T88 — chaque inscrit a quatre boutons de statut, aria-pressed false sans statut', async () => {
    await openPage(makeRollCall(threeStudents()))

    STATUS_LABELS.forEach((label) => {
      const buttons = statusButtons(label)
      expect(buttons).toHaveLength(3)
      buttons.forEach((button) => expect(button).toHaveAttribute('aria-pressed', 'false'))
    })
    expect(screen.getByText(/Adam/)).toBeInTheDocument()
    expect(screen.getByText(/Bernard/)).toBeInTheDocument()
    expect(screen.getByText(/Chevalier/)).toBeInTheDocument()
  })

  it('T89 — les statuts déjà enregistrés sont pré-sélectionnés', async () => {
    const students = [student(11, 'Adam', 'LATE'), student(12, 'Bernard', 'EXCUSED'), student(13, 'Chevalier')]

    await openPage(makeRollCall(students))

    expectPressed('Retard', 0, true)
    expectPressed('Excusé', 1, true)
    STATUS_LABELS.forEach((label) => expectPressed(label, 2, false))
    expectPressed('Présent', 0, false)
  })

  it('T90 — choisir un statut met à jour le bouton pressé et les compteurs, sans requête', async () => {
    const fetchMock = await openPage(makeRollCall(threeStudents()))
    const requestCountAfterLoad = fetchMock.mock.calls.length

    chooseStatus('Absent', 0)
    chooseStatus('Présent', 0)

    expectPressed('Présent', 0, true)
    expectPressed('Absent', 0, false)
    expectCounter('Présents', 1)
    expectCounter('Absents', 0)
    expect(screen.getByText('Sans statut : 2')).toBeInTheDocument()
    expect(fetchMock.mock.calls).toHaveLength(requestCountAfterLoad)
  })

  it('T91 — « Tous présents » ne touche que les apprenants sans statut, sans requête', async () => {
    const students = [
      student(11, 'Adam', 'ABSENT'),
      student(12, 'Bernard', 'LATE'),
      student(13, 'Chevalier'),
      student(14, 'Dupont'),
    ]
    const fetchMock = await openPage(makeRollCall(students))
    const requestCountAfterLoad = fetchMock.mock.calls.length

    clickButton('Tous présents')

    expectPressed('Absent', 0, true)
    expectPressed('Retard', 1, true)
    expectPressed('Présent', 0, false)
    expectPressed('Présent', 1, false)
    expectPressed('Présent', 2, true)
    expectPressed('Présent', 3, true)
    expect(fetchMock.mock.calls).toHaveLength(requestCountAfterLoad)
  })
})

describe('RollCallPage : confirmation et envoi', () => {
  it('T92 — « Valider l’appel » ouvre la confirmation avec l’avertissement, sans requête d’écriture', async () => {
    const fetchMock = await openPage(makeRollCall(threeStudents()))
    chooseStatus('Présent', 0)
    chooseStatus('Retard', 1)

    clickButton(VALIDATE_BUTTON)

    expect(screen.getByRole('button', { name: 'Confirmer' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeInTheDocument()
    expect(screen.getAllByText(/correction/i).length).toBeGreaterThan(0)
    expect(writeRequests(fetchMock)).toHaveLength(0)
  })

  it('T93 — « Annuler » ferme la confirmation sans requête et garde la saisie', async () => {
    const fetchMock = await openPage(makeRollCall(threeStudents()))
    chooseStatus('Présent', 0)
    clickButton(VALIDATE_BUTTON)

    clickButton('Annuler')

    expect(screen.queryByRole('button', { name: 'Confirmer' })).not.toBeInTheDocument()
    expect(writeRequests(fetchMock)).toHaveLength(0)
    expectPressed('Présent', 0, true)
  })

  it('T94 — « Confirmer » envoie le PUT puis le POST, avec X-XSRF-TOKEN et sans champ d’auteur', async () => {
    const students = threeStudents()
    const fetchMock = await openPage(makeRollCall(students))
    chooseStatus('Présent', 0)
    chooseStatus('Retard', 1)
    chooseStatus('Excusé', 2)
    clickButton(VALIDATE_BUTTON)

    clickButton('Confirmer')

    await expectSuiviPage()
    const writes = writeRequests(fetchMock)
    expect(writes.map((request) => `${request.method} ${request.url}`)).toEqual([
      `PUT ${ROLL_CALL_ROUTE}`,
      `POST ${ROLL_CALL_ROUTE}/validate`,
    ])
    expect(JSON.parse(writes[0].body as string)).toEqual({
      entries: [
        { studentId: 11, status: 'PRESENT' },
        { studentId: 12, status: 'LATE' },
        { studentId: 13, status: 'EXCUSED' },
      ],
    })
    writes.forEach((request) => {
      expect(request.headers.get('X-XSRF-TOKEN')).toBe('tok')
      expect(request.credentials).toBe('include')
    })
  })

  it('T95 — sans aucun statut à envoyer, le PUT est sauté et seul le POST part', async () => {
    const fetchMock = await openPage(makeRollCall(threeStudents()), {
      [POST_VALIDATE]: json(422, { message: MISSING_STATUS_MESSAGE }),
    })
    clickButton(VALIDATE_BUTTON)

    clickButton('Confirmer')

    await screen.findByText(MISSING_STATUS_MESSAGE)
    expect(getRequestsTo(fetchMock, PUT_ROLL_CALL)).toHaveLength(0)
    expect(getRequestsTo(fetchMock, POST_VALIDATE)).toHaveLength(1)
  })

  it('T96 — pendant l’envoi, les boutons sont désactivés et un double clic n’envoie qu’une requête', async () => {
    const students = threeStudents()
    const pendingPut = pendingReply()
    const fetchMock = await openPage(makeRollCall(students), { [PUT_ROLL_CALL]: pendingPut.reply })
    chooseStatus('Présent', 0)
    clickButton(VALIDATE_BUTTON)

    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))

    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirmer' })).toBeDisabled())
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Tous présents' })).toBeDisabled()
    STATUS_LABELS.forEach((label) => statusButtons(label).forEach((button) => expect(button).toBeDisabled()))
    expect(getRequestsTo(fetchMock, PUT_ROLL_CALL)).toHaveLength(1)

    await pendingPut.resolveWith(json(200, makeRollCall(students)))
    await expectSuiviPage()
    expect(getRequestsTo(fetchMock, POST_VALIDATE)).toHaveLength(1)
  })

  it('T97 — succès : l’appel est validé puis la page de suivi s’ouvre', async () => {
    const students = threeStudents()
    const fetchMock = await openPage(makeRollCall(students))
    chooseStatus('Présent', 0)
    chooseStatus('Présent', 1)
    chooseStatus('Absent', 2)

    clickButton(VALIDATE_BUTTON)
    clickButton('Confirmer')

    await expectSuiviPage()
    expect(getRequestsTo(fetchMock, POST_VALIDATE)).toHaveLength(1)
    expect(screen.queryByRole('button', { name: VALIDATE_BUTTON })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Tous présents' })).not.toBeInTheDocument()
  })

  it('T98 — erreur 422 : message de l’API dans une Alert, saisie conservée, page de nouveau active', async () => {
    await openPage(makeRollCall(threeStudents()), {
      [POST_VALIDATE]: json(422, { message: MISSING_STATUS_MESSAGE }),
    })
    chooseStatus('Présent', 0)
    chooseStatus('Absent', 1)

    clickButton(VALIDATE_BUTTON)
    clickButton('Confirmer')

    expect(await screen.findByRole('alert')).toHaveTextContent(MISSING_STATUS_MESSAGE)
    expectPressed('Présent', 0, true)
    expectPressed('Absent', 1, true)
    statusButtons('Présent').forEach((button) => expect(button).toBeEnabled())
  })

  it('T99 — erreurs 409, 403 et réseau sur le PUT : message dans une Alert, saisie conservée, pas de POST', async () => {
    const failures: { reply: Reply; message: string }[] = [
      { reply: json(409, { message: "L'appel est déjà validé." }), message: "L'appel est déjà validé." },
      { reply: json(403, { message: 'Accès refusé.' }), message: 'Accès refusé.' },
      { reply: networkError(), message: NETWORK_ERROR_MESSAGE },
    ]

    for (const failure of failures) {
      const fetchMock = await openPage(makeRollCall(threeStudents()), { [PUT_ROLL_CALL]: failure.reply })
      chooseStatus('Retard', 0)

      clickButton(VALIDATE_BUTTON)
      clickButton('Confirmer')

      expect(await screen.findByRole('alert')).toHaveTextContent(failure.message)
      expectPressed('Retard', 0, true)
      expect(getRequestsTo(fetchMock, POST_VALIDATE)).toHaveLength(0)
      cleanup()
    }
  })

  it('T100 — PUT réussi puis POST en échec : la page reste modifiable et un nouveau « Confirmer » relance', async () => {
    const students = threeStudents()
    const validated = validatedRollCall(withStatuses(students, ['PRESENT', 'PRESENT', 'PRESENT']))
    const fetchMock = await openPage(makeRollCall(students), {
      [POST_VALIDATE]: [json(422, { message: MISSING_STATUS_MESSAGE }), json(200, validated)],
    })
    clickButton('Tous présents')

    confirmRollCall()
    expect(await screen.findByRole('alert')).toHaveTextContent(MISSING_STATUS_MESSAGE)
    confirmRollCall()

    await expectSuiviPage()
    expect(getRequestsTo(fetchMock, POST_VALIDATE)).toHaveLength(2)
  })
})

describe('RollCallPage : lecture seule, erreurs de chargement et droits', () => {
  it('T101 — isEditable faux au chargement : lecture seule avec le message adapté', async () => {
    const students = withStatuses(threeStudents(), ['PRESENT', 'LATE', 'ABSENT'])
    const cases = [
      { rollCall: validatedRollCall(students), message: /déjà validé/i },
      { rollCall: makeRollCall(students, { status: 'CLOSED' }, false), message: /clôturée/i },
      {
        rollCall: makeRollCall(students, {}, false),
        message: /L.appel n.est possible que pendant la séance en cours/,
      },
    ]

    for (const { rollCall, message } of cases) {
      await openPage(rollCall)

      expect(screen.getAllByText(message).length).toBeGreaterThan(0)
      STATUS_LABELS.forEach((label) => statusButtons(label).forEach((button) => expect(button).toBeDisabled()))
      expect(screen.queryByRole('button', { name: VALIDATE_BUTTON })).not.toBeInTheDocument()
      expectPressed('Retard', 1, true)
      expect(screen.getByText(/Adam/)).toBeInTheDocument()
      cleanup()
    }
  })

  it('T102 — 403 ou 404 au chargement : message d’erreur et aucune liste', async () => {
    const failures = [
      { reply: json(403, { message: 'Accès refusé.' }), message: 'Accès refusé.' },
      { reply: json(404, { message: 'Ressource introuvable.' }), message: 'Ressource introuvable.' },
    ]

    for (const failure of failures) {
      setXsrfCookie('tok')
      mockFetch({ [ME_ROUTE]: json(200, { user: trainerUser }), [GET_ROLL_CALL]: failure.reply })
      renderApp(PAGE_URL)

      expect(await screen.findByRole('alert')).toHaveTextContent(failure.message)
      expect(screen.queryByText(/Adam/)).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: VALIDATE_BUTTON })).not.toBeInTheDocument()
      cleanup()
    }
  })

  it('T103 — un indicateur de chargement s’affiche avant la réponse, puis la liste', async () => {
    const pendingGet = pendingReply()
    const fetchMock = mockApi(makeRollCall(threeStudents()), { [GET_ROLL_CALL]: pendingGet.reply })
    renderApp(PAGE_URL)

    await waitFor(() => expect(getRequestsTo(fetchMock, GET_ROLL_CALL)).toHaveLength(1))

    expect(screen.getByText('Chargement…')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Présent/ })).not.toBeInTheDocument()
    await pendingGet.resolveWith(json(200, makeRollCall(threeStudents())))
    expect(await screen.findByText(/Adam/)).toBeInTheDocument()
    expect(screen.queryByText('Chargement…')).not.toBeInTheDocument()
  })

  it('T104 — le lien « ← Mon emploi du temps » pointe vers /formateur', async () => {
    await openPage(makeRollCall(threeStudents()))

    const link = screen.getByRole('link', { name: /Mon emploi du temps/ })

    expect(link).toHaveAttribute('href', '/formateur')
  })

  it('T105 — formateur et admin voient la page ; un apprenant voit « Accès refusé. » sans appel à l’API', async () => {
    const rollCall = makeRollCall(threeStudents())

    for (const user of [trainerUser, adminUser]) {
      mockFetch({ [ME_ROUTE]: json(200, { user }), [GET_ROLL_CALL]: json(200, rollCall) })
      renderApp(PAGE_URL)
      expect(await screen.findByRole('heading', { name: 'Appel · Algorithmique' })).toBeInTheDocument()
      cleanup()
    }
    const fetchMock = mockFetch({
      [ME_ROUTE]: json(200, { user: studentUser }),
      [GET_ROLL_CALL]: json(200, rollCall),
    })
    renderApp(PAGE_URL)

    expect(await screen.findByText('Accès refusé.')).toBeInTheDocument()
    expect(getRequestsTo(fetchMock, GET_ROLL_CALL)).toHaveLength(0)
  })

  it('T107 — XSS : un nom contenant du HTML est affiché en texte', async () => {
    const htmlName = '<img src=x onerror=alert(1)>'
    const students = [student(11, htmlName), student(12, 'Bernard')]

    await openPage(makeRollCall(students))

    expect(screen.getByText(htmlName, { exact: false })).toBeInTheDocument()
    expect(document.querySelector('img')).toBeNull()
  })
})

describe('RollCallPage : lien « Afficher le QR »', () => {
  const QR_LINK_NAME = /Afficher le QR/

  it('T57 (ex-T55) — appel déjà validé au chargement (séance OPEN) : lien vers la page de suivi', async () => {
    await openPage(validatedRollCall(threeStudents()))

    const link = screen.getByRole('link', { name: QR_LINK_NAME })

    expect(link).toHaveAttribute('href', '/formateur/seances/1/suivi')
  })

  it('T56 — juste après la confirmation, on arrive sur la page de suivi sans recharger', async () => {
    await openPage(makeRollCall(withStatuses(threeStudents(), ['PRESENT', 'PRESENT', 'PRESENT'])))
    const linkBeforeValidation = screen.queryByRole('link', { name: QR_LINK_NAME })

    clickButton(VALIDATE_BUTTON)
    clickButton('Confirmer')

    await expectSuiviPage()
    expect(linkBeforeValidation).not.toBeInTheDocument()
  })

  it('T57 — pas de lien si l’appel n’est pas validé, ni si la séance est CLOSED', async () => {
    await openPage(makeRollCall(threeStudents()))
    const linkWhenNotValidated = screen.queryByRole('link', { name: QR_LINK_NAME })
    cleanup()

    await openPage(
      makeRollCall(
        threeStudents(),
        { status: 'CLOSED', rollCallValidatedAt: '2026-12-17T13:42:00.000Z' },
        false,
      ),
    )

    expect(linkWhenNotValidated).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: QR_LINK_NAME })).not.toBeInTheDocument()
  })
})
