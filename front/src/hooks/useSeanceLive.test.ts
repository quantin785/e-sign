import { StrictMode } from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SeanceLive, SeanceLiveEvent } from '../api/seanceLive'
import { getRequestsTo, json, mockFetch, pendingReply } from '../test/fixtures'
import { FakeTransmit } from './fakeTransmit'
import { BRUNO_ID, CHLOE_ID, makeLiveState } from './liveStateFixture'
import { applyLiveEvent, countSignatures, mergeReloadedState, useSeanceLive } from './useSeanceLive'

// Le vrai client Transmit ouvre un flux réseau : on le remplace par un faux client.
vi.mock('@adonisjs/transmit-client', async () => {
  const { FakeTransmit: Fake } = await import('./fakeTransmit')
  return { Transmit: Fake }
})

const GET_LIVE = 'GET /api/seances/1/live'
const CHANNEL = 'seances/1'
const ACCESS_DENIED_MESSAGE = "Vous n'avez pas accès au suivi de cette séance."

const BRUNO_SIGNED = {
  type: 'SIGNED',
  studentId: BRUNO_ID,
  signedAt: '2026-12-17T09:12:00.000Z',
  method: 'QR',
} satisfies SeanceLiveEvent

function refusal(studentId: number, refusedAt: string): SeanceLiveEvent {
  return { type: 'SCAN_REFUSED', studentId, reason: 'NOT_MARKED_PRESENT', refusedAt }
}

/** État d'affichage de départ pour les fonctions pures : l'état de l'API, sans refus. */
function viewOf(live: SeanceLive) {
  return { live, refusals: new Map(), unknownRefusals: [] }
}

/** État de l'API où Bruno a signé (pendant une coupure, par exemple). */
function liveWithBrunoSigned() {
  const live = makeLiveState()
  live.students[1] = { ...live.students[1], signedAt: BRUNO_SIGNED.signedAt, method: 'QR' }
  return live
}

function lastTransmit() {
  const transmit = FakeTransmit.instances[FakeTransmit.instances.length - 1]
  if (!transmit) throw new Error("Aucun client Transmit créé : le suivi n'ouvre pas de flux.")
  return transmit
}

/** Le serveur confirme l'abonnement (premier abonnement ou réabonnement après une coupure). */
async function confirmSubscription(transmit = lastTransmit()) {
  await act(async () => {
    transmit.options.onSubscription?.(CHANNEL)
  })
}

function sendEvent(event: SeanceLiveEvent) {
  act(() => {
    lastTransmit().emit(CHANNEL, event)
  })
}

/** Monte le hook et le laisse charger l'état (une seule réponse par défaut). */
async function mountLoadedHook(replies = [json(200, makeLiveState())]) {
  const fetchMock = mockFetch({ [GET_LIVE]: replies })
  const hook = renderHook(() => useSeanceLive(1))
  await confirmSubscription()
  await waitFor(() => expect(hook.result.current.isLoading).toBe(false))
  return { ...hook, fetchMock }
}

describe('applyLiveEvent et countSignatures', () => {
  it("T33 — SIGNED : la ligne de l'apprenant reçoit signedAt et method, les autres lignes sont inchangées", () => {
    const state = viewOf(makeLiveState())
    const original = structuredClone(state)

    const next = applyLiveEvent(state, BRUNO_SIGNED)
    const unknown = applyLiveEvent(state, { ...BRUNO_SIGNED, studentId: 999 })

    const [alice, bruno, chloe, david] = next.live.students
    expect(bruno.signedAt).toBe(BRUNO_SIGNED.signedAt)
    expect(bruno.method).toBe('QR')
    expect(alice).toEqual(original.live.students[0])
    expect(chloe).toEqual(original.live.students[2])
    expect(david).toEqual(original.live.students[3])
    expect(state).toEqual(original)
    expect(unknown).toEqual(original)
  })

  it('T34 — SCAN_REFUSED pour un inscrit : le refus est gardé (le dernier par apprenant), et une signature ultérieure le remplace', () => {
    const first = refusal(CHLOE_ID, '2026-12-17T09:16:00.000Z')
    const second = refusal(CHLOE_ID, '2026-12-17T09:18:00.000Z')
    const signed: SeanceLiveEvent = { ...BRUNO_SIGNED, studentId: CHLOE_ID }

    const afterFirstRefusal = applyLiveEvent(viewOf(makeLiveState()), first)
    const afterRefusals = applyLiveEvent(afterFirstRefusal, second)
    const afterSignature = applyLiveEvent(afterRefusals, signed)

    expect(afterRefusals.refusals.size).toBe(1)
    expect(afterRefusals.refusals.get(CHLOE_ID)?.refusedAt).toBe('2026-12-17T09:18:00.000Z')
    expect(afterSignature.refusals.has(CHLOE_ID)).toBe(false)
    expect(afterSignature.live.students[2].signedAt).toBe(signed.signedAt)
  })

  it('T35 — SCAN_REFUSED pour un apprenant absent du tableau : le refus va dans unknownRefusals', () => {
    const state = viewOf(makeLiveState())
    const event: SeanceLiveEvent = {
      type: 'SCAN_REFUSED',
      studentId: 999,
      reason: 'NOT_ENROLLED',
      refusedAt: '2026-12-17T09:16:00.000Z',
    }

    const next = applyLiveEvent(state, event)

    expect(next.unknownRefusals).toHaveLength(1)
    expect(next.unknownRefusals[0]).toMatchObject({
      reason: 'NOT_ENROLLED',
      refusedAt: '2026-12-17T09:16:00.000Z',
    })
    expect(next.refusals.size).toBe(0)
    expect(next.live.students).toEqual(state.live.students)
    expect(JSON.stringify(next.unknownRefusals)).not.toMatch(/Alice|Bruno|Chloé|David/)
  })

  it('T36 — R4 formateur : countSignatures compte les lignes Présent ou Retard signées sur les lignes Présent ou Retard', () => {
    const { students } = makeLiveState()
    const absentOnly = students.filter((student) => student.status === 'ABSENT')
    const absentButSigned = [{ ...students[2], signedAt: '2026-12-17T09:30:00.000Z' }]

    const fixture = countSignatures(students)
    const withoutPresent = countSignatures(absentOnly)
    const inconsistent = countSignatures(absentButSigned)

    expect(fixture).toEqual({ signed: 1, total: 2 })
    expect(withoutPresent).toEqual({ signed: 0, total: 0 })
    expect(inconsistent).toEqual({ signed: 0, total: 0 })
  })
})

describe('useSeanceLive', () => {
  beforeEach(() => {
    FakeTransmit.reset()
  })

  it("T37 — chargement : le hook charge l'état dès le montage, une seule fois, sans attendre ni répéter la confirmation du premier abonnement", async () => {
    const pending = pendingReply()
    const fetchMock = mockFetch({ [GET_LIVE]: pending.reply })

    const { result } = renderHook(() => useSeanceLive(1))
    expect(result.current.isLoading).toBe(true)
    expect(getRequestsTo(fetchMock, GET_LIVE)).toHaveLength(1)
    await act(async () => {
      await pending.resolveWith(json(200, makeLiveState()))
    })

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    await confirmSubscription()
    expect(result.current.live).toEqual(makeLiveState())
    expect(getRequestsTo(fetchMock, GET_LIVE)).toHaveLength(1)
  })

  it('T38 — un événement SIGNED est appliqué sans nouvelle requête', async () => {
    const { result, fetchMock } = await mountLoadedHook()

    sendEvent(BRUNO_SIGNED)

    expect(result.current.live?.students[1].signedAt).toBe(BRUNO_SIGNED.signedAt)
    expect(getRequestsTo(fetchMock, GET_LIVE)).toHaveLength(1)
  })

  it('T39 — reconnexion : chaque nouvel abonnement recharge l\'état, et les refus déjà reçus restent', async () => {
    const { result, fetchMock } = await mountLoadedHook([
      json(200, makeLiveState()),
      json(200, liveWithBrunoSigned()),
    ])
    sendEvent(refusal(CHLOE_ID, '2026-12-17T09:16:00.000Z'))

    await confirmSubscription()

    await waitFor(() => expect(result.current.live?.students[1].signedAt).toBe(BRUNO_SIGNED.signedAt))
    expect(getRequestsTo(fetchMock, GET_LIVE)).toHaveLength(2)
    expect(result.current.refusals.get(CHLOE_ID)?.reason).toBe('NOT_MARKED_PRESENT')
  })

  it('T40 — un événement reçu pendant un rechargement est réappliqué par-dessus la réponse', async () => {
    const reload = pendingReply()
    const { result } = await mountLoadedHook([json(200, makeLiveState()), reload.reply])
    await confirmSubscription()

    sendEvent(BRUNO_SIGNED)
    sendEvent(refusal(CHLOE_ID, '2026-12-17T09:16:00.000Z'))
    await act(async () => {
      await reload.resolveWith(json(200, makeLiveState()))
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(result.current.live?.students[1].signedAt).toBe(BRUNO_SIGNED.signedAt)
    expect(result.current.refusals.get(CHLOE_ID)?.refusedAt).toBe('2026-12-17T09:16:00.000Z')
  })

  it('T41 — démontage : le hook se désabonne, ferme le flux et ne met plus rien à jour ; en StrictMode aucun flux ne reste ouvert', async () => {
    const pending = pendingReply()
    mockFetch({ [GET_LIVE]: pending.reply })
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { unmount } = renderHook(() => useSeanceLive(1), { wrapper: StrictMode })
    await confirmSubscription()

    unmount()
    await act(async () => {
      await pending.resolveWith(json(200, makeLiveState()))
      FakeTransmit.instances.forEach((transmit) => transmit.emit(CHANNEL, BRUNO_SIGNED))
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(FakeTransmit.instances.length).toBeGreaterThan(0)
    FakeTransmit.instances.forEach((transmit) => {
      expect(transmit.close).toHaveBeenCalledTimes(1)
      expect(transmit.subscriptions.get(CHANNEL)?.delete).toHaveBeenCalledTimes(1)
    })
    expect(consoleError).not.toHaveBeenCalled()
  })

  it("T42 — abonnement refusé (400) : le hook expose l'erreur d'accès et aucune liste", async () => {
    mockFetch({ [GET_LIVE]: pendingReply().reply })
    const { result } = renderHook(() => useSeanceLive(1))

    act(() => {
      lastTransmit().options.onSubscribeFailed?.(new Response(null, { status: 400 }))
    })

    expect(result.current.error).toBe(ACCESS_DENIED_MESSAGE)
    expect(result.current.live).toBeNull()
  })

  it("T43 — GET /live répond 403 : le hook expose le message de l'API et aucune liste", async () => {
    mockFetch({ [GET_LIVE]: json(403, { message: 'Accès refusé.' }) })
    const { result } = renderHook(() => useSeanceLive(1))

    await confirmSubscription()

    await waitFor(() => expect(result.current.error).toBe('Accès refusé.'))
    expect(result.current.live).toBeNull()
    expect(result.current.isLoading).toBe(false)
  })

  it('T44 — connexion : passe à « reconnexion » puis « perdue », et retry recrée le flux et recharge l\'état', async () => {
    const { result, fetchMock } = await mountLoadedHook([json(200, makeLiveState())])
    const firstTransmit = lastTransmit()
    const states = [result.current.connection]

    act(() => firstTransmit.options.onReconnectAttempt?.(1))
    states.push(result.current.connection)
    act(() => firstTransmit.options.onReconnectFailed?.())
    states.push(result.current.connection)
    act(() => result.current.retry())
    await confirmSubscription()
    await waitFor(() => expect(result.current.connection).toBe('connected'))
    states.push(result.current.connection)

    expect(states).toEqual(['connected', 'reconnecting', 'lost', 'connected'])
    expect(firstTransmit.close).toHaveBeenCalledTimes(1)
    expect(FakeTransmit.instances).toHaveLength(2)
    expect(getRequestsTo(fetchMock, GET_LIVE)).toHaveLength(2)
  })

  it("T45 — le flux ne s'ouvre pas : la liste s'affiche quand même, puis après le délai de garde la connexion est perdue et « Réessayer » recharge une seule fois", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const fetchMock = mockFetch({ [GET_LIVE]: [json(200, makeLiveState()), json(200, makeLiveState())] })
      const { result } = renderHook(() => useSeanceLive(1))
      await waitFor(() => expect(result.current.isLoading).toBe(false))

      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_000)
      })
      expect(result.current.connection).toBe('lost')
      act(() => result.current.retry())

      expect(getRequestsTo(fetchMock, GET_LIVE)).toHaveLength(2)
    } finally {
      vi.useRealTimers()
    }
  })

  it("T46 — le flux ne s'ouvre pas et la liste n'est pas chargée : la connexion devient « perdue » (le bouton Réessayer reste accessible)", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      mockFetch({ [GET_LIVE]: pendingReply().reply })
      const { result } = renderHook(() => useSeanceLive(1))

      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_000)
      })

      expect(result.current.isLoading).toBe(true)
      expect(result.current.connection).toBe('lost')
    } finally {
      vi.useRealTimers()
    }
  })

  it("T47 — un abonnement qui échoue en 500 donne « connexion perdue » et non une erreur d'accès", async () => {
    mockFetch({ [GET_LIVE]: json(200, makeLiveState()) })
    const { result } = renderHook(() => useSeanceLive(1))

    act(() => {
      lastTransmit().options.onSubscribeFailed?.(new Response(null, { status: 500 }))
    })

    expect(result.current.connection).toBe('lost')
    expect(result.current.error).toBeNull()
  })

  it("T48 — deux rechargements : la réponse du premier, arrivée en dernier, est ignorée", async () => {
    const first = pendingReply()
    const second = pendingReply()
    const { result } = await mountLoadedHook([json(200, makeLiveState()), first.reply, second.reply])
    await confirmSubscription()
    await confirmSubscription()

    await act(async () => {
      await second.resolveWith(json(200, liveWithBrunoSigned()))
      await first.resolveWith(json(200, makeLiveState()))
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(result.current.live?.students[1].signedAt).toBe(BRUNO_SIGNED.signedAt)
  })

  it("T49 — un événement reçu avant la première réponse n'est pas perdu", async () => {
    const pending = pendingReply()
    mockFetch({ [GET_LIVE]: pending.reply })
    const { result } = renderHook(() => useSeanceLive(1))

    sendEvent(refusal(CHLOE_ID, '2026-12-17T09:16:00.000Z'))
    await act(async () => {
      await pending.resolveWith(json(200, makeLiveState()))
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(result.current.refusals.get(CHLOE_ID)?.refusedAt).toBe('2026-12-17T09:16:00.000Z')
  })

  it("T50 — changement de séance : la connexion repart de « connecté »", async () => {
    mockFetch({ 'GET /api/seances/1/live': json(200, makeLiveState()), 'GET /api/seances/2/live': pendingReply().reply })
    const { result, rerender } = renderHook(({ id }) => useSeanceLive(id), { initialProps: { id: 1 } })
    act(() => lastTransmit().options.onReconnectFailed?.())
    expect(result.current.connection).toBe('lost')

    rerender({ id: 2 })

    expect(result.current.connection).toBe('connected')
  })
})

describe('mergeReloadedState', () => {
  it("T51 — garde les refus de la même séance, abandonne ceux d'une autre, et réapplique les événements mis de côté", () => {
    const withRefusal = applyLiveEvent(viewOf(makeLiveState()), refusal(CHLOE_ID, '2026-12-17T09:16:00.000Z'))
    const otherSeance = { ...makeLiveState(), seance: { ...makeLiveState().seance, id: 2 } }

    const same = mergeReloadedState(withRefusal, makeLiveState(), [BRUNO_SIGNED])
    const other = mergeReloadedState(withRefusal, otherSeance, [])

    expect(same.refusals.get(CHLOE_ID)?.reason).toBe('NOT_MARKED_PRESENT')
    expect(same.live.students[1].signedAt).toBe(BRUNO_SIGNED.signedAt)
    expect(other.refusals.size).toBe(0)
  })
})
