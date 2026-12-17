import { useEffect, useRef, useState } from 'react'
import { getSignature } from '../api/seanceLive'
import type { LiveStudent } from '../api/seanceLive'

/**
 * Images de signature des lignes signées, chargées une fois par apprenant (à l'affichage,
 * puis quand un événement SIGNED fait passer une ligne à « signé »).
 * Une requête part par ligne signée (30 pour une classe complète : limite assumée pour le MVP).
 * Un échec est ignoré et jamais retenté avant un rechargement de la page : la ligne garde son
 * badge « Signé à HH:MM ».
 *
 * @returns les images par id d'apprenant (celles de cette séance seulement)
 */
export function useSignatureImages(seanceId: number, students: LiveStudent[] | undefined) {
  const [images, setImages] = useState<Map<string, string>>(new Map())
  const requestedKeys = useRef(new Set<string>())

  useEffect(() => {
    if (!students) return
    students
      .filter((student) => student.signedAt !== null)
      .forEach((student) => {
        const key = `${seanceId}:${student.id}`
        if (requestedKeys.current.has(key)) return
        requestedKeys.current.add(key)
        getSignature(seanceId, student.id)
          .then(({ signature }) => setImages((previous) => new Map(previous).set(key, signature)))
          .catch(() => {})
      })
  }, [seanceId, students])

  const imageOf = (studentId: number) => images.get(`${seanceId}:${studentId}`) ?? null
  return { imageOf }
}
