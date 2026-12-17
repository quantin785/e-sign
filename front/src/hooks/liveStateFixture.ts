/**
 * État « suivi en direct » commun aux tests du suivi (ESIGN-08) : le hook et la page.
 * Séance 1 « Développement web », 10:00 – 11:30 à Paris, appel validé à 10:02, salle B204.
 */
import type { SeanceLive } from '../api/seanceLive'

export const ALICE_ID = 11
export const BRUNO_ID = 12
export const CHLOE_ID = 13
export const DAVID_ID = 14

export const ALICE_SIGNED_AT = '2026-12-17T09:05:00.000Z'

/** Alice (Présent) a signé ; Bruno (Retard) n'a pas signé ; Chloé est Absente et David Excusé. */
export function makeLiveState(): SeanceLive {
  return {
    seance: {
      id: 1,
      title: 'Développement web',
      startsAt: '2026-12-17T09:00:00.000Z',
      endsAt: '2026-12-17T10:30:00.000Z',
      location: 'B204',
      status: 'OPEN',
      classroom: { id: 1, name: 'DWWM-2026' },
      trainer: { id: 2, firstName: 'Claire', lastName: 'Martin' },
      rollCallValidatedAt: '2026-12-17T09:02:00.000Z',
      closedAt: null,
    },
    students: [
      {
        id: ALICE_ID,
        firstName: 'Alice',
        lastName: 'Adam',
        status: 'PRESENT',
        signedAt: ALICE_SIGNED_AT,
        method: 'QR',
      },
      {
        id: BRUNO_ID,
        firstName: 'Bruno',
        lastName: 'Bernard',
        status: 'LATE',
        signedAt: null,
        method: null,
      },
      {
        id: CHLOE_ID,
        firstName: 'Chloé',
        lastName: 'Chevalier',
        status: 'ABSENT',
        signedAt: null,
        method: null,
      },
      {
        id: DAVID_ID,
        firstName: 'David',
        lastName: 'Durand',
        status: 'EXCUSED',
        signedAt: null,
        method: null,
      },
    ],
  }
}
