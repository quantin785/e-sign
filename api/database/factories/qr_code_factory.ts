import { DateTime } from 'luxon'
import factory from '@adonisjs/lucid/factories'
import QrCode from '#models/qr_code'

/**
 * QR de test. `seanceId` et `createdBy` sont à fournir avec `merge`.
 */
export const QrCodeFactory = factory
  .define(QrCode, async ({ faker }) => {
    return {
      secret: faker.string.alphanumeric(32),
      expiresAt: DateTime.now().plus({ hours: 2 }),
    }
  })
  .build()
