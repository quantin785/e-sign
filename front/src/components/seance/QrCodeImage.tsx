import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Alert } from '../ui/Alert'

/** Largeur de l'image générée, en pixels : assez grande pour rester nette au projecteur. */
const QR_IMAGE_WIDTH = 800
/** Marge blanche autour du QR, en modules (la plus petite qui reste lisible par les téléphones). */
const QR_MARGIN = 1

type QrCodeImageProps = {
  /** URL complète à encoder dans le QR. */
  url: string
}

/** Image du QR, générée dans le navigateur à partir de l'URL (aucun appel à l'API). */
export function QrCodeImage({ url }: QrCodeImageProps) {
  const [imageSource, setImageSource] = useState<string | null>(null)
  const [hasFailed, setHasFailed] = useState(false)

  useEffect(() => {
    let isActive = true
    QRCode.toDataURL(url, { margin: QR_MARGIN, width: QR_IMAGE_WIDTH })
      .then((dataUrl) => {
        if (!isActive) return
        setImageSource(dataUrl)
        setHasFailed(false)
      })
      .catch(() => {
        if (isActive) setHasFailed(true)
      })
    return () => {
      isActive = false
    }
  }, [url])

  if (hasFailed) return <Alert tone="error">Impossible de générer le QR code. Rechargez la page.</Alert>
  if (!imageSource) return null
  return <img className="qr-page__image" src={imageSource} alt="QR code de la séance" />
}
