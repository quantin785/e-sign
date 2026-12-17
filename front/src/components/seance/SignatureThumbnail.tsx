import './seance.css'

/** Seules les images PNG en data URL sont affichées : jamais une URL venue d'ailleurs. */
const PNG_DATA_URL_PREFIX = 'data:image/png;base64,'

type SignatureThumbnailProps = {
  /** Data URL de la signature, ou `null` tant qu'elle n'est pas chargée (ou en cas d'échec). */
  image: string | null
  studentName: string
}

/** Vignette de la signature d'un apprenant, sur fond blanc. N'appelle jamais l'API. */
export function SignatureThumbnail({ image, studentName }: SignatureThumbnailProps) {
  if (!image || !image.startsWith(PNG_DATA_URL_PREFIX)) return null
  return <img className="signature-thumbnail" src={image} alt={`Signature de ${studentName}`} />
}
