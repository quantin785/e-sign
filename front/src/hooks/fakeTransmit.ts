/**
 * Faux client Transmit pour les tests du suivi en direct (ESIGN-08).
 * Il remplace `Transmit` de `@adonisjs/transmit-client` avec :
 *
 *   vi.mock('@adonisjs/transmit-client', async () => {
 *     const { FakeTransmit } = await import('../hooks/fakeTransmit')
 *     return { Transmit: FakeTransmit }
 *   })
 *
 * Aucun réseau : le test déclenche à la main les événements du vrai client
 * (`instance.options.onSubscription('seances/1')`, `instance.emit('seances/1', event)`).
 */
import { vi } from 'vitest'

type MessageHandler = (message: unknown) => void

/** Options que le code de l'application passe au constructeur de `Transmit`. */
export type FakeTransmitOptions = {
  baseUrl: string
  uidGenerator?: () => string
  onSubscription?: (channel: string) => void
  onSubscribeFailed?: (response: Response) => void
  onReconnectAttempt?: (attempt: number) => void
  onReconnectFailed?: () => void
}

/** Abonnement à un canal : ce que `transmit.subscription(canal)` renvoie. */
export class FakeSubscription {
  create = vi.fn(async () => {})
  delete = vi.fn(async () => {})
  /** Fonctions de désabonnement renvoyées par `onMessage`, pour vérifier le nettoyage. */
  stopListening: Array<ReturnType<typeof vi.fn>> = []
  #handlers = new Set<MessageHandler>()

  onMessage = vi.fn((handler: MessageHandler) => {
    this.#handlers.add(handler)
    const stop = vi.fn(() => {
      this.#handlers.delete(handler)
    })
    this.stopListening.push(stop)
    return stop
  })

  /** Livre un message aux handlers encore enregistrés. */
  deliver(message: unknown) {
    this.#handlers.forEach((handler) => handler(message))
  }
}

export class FakeTransmit {
  /** Un client par `new Transmit(...)`, dans l'ordre de création (vidé par `reset`). */
  static instances: FakeTransmit[] = []

  static reset() {
    FakeTransmit.instances = []
  }

  /** Un abonnement par canal demandé. */
  subscriptions = new Map<string, FakeSubscription>()
  close = vi.fn()
  on = vi.fn()
  off = vi.fn()

  options: FakeTransmitOptions

  constructor(options: FakeTransmitOptions) {
    this.options = options
    FakeTransmit.instances.push(this)
  }

  subscription = vi.fn((channel: string) => {
    const existing = this.subscriptions.get(channel)
    if (existing) return existing
    const created = new FakeSubscription()
    this.subscriptions.set(channel, created)
    return created
  })

  /** Simule un événement reçu du serveur sur un canal. */
  emit(channel: string, message: unknown) {
    this.subscriptions.get(channel)?.deliver(message)
  }
}
