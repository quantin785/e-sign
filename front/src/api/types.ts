/**
 * Types communs du contrat entre le front et l'API (plan.md, section 4).
 * À garder identiques à ce que renvoie l'API : les types propres à un domaine
 * sont déclarés dans le fichier de ce domaine (`api/admin.ts`, `api/seanceLive.ts`…).
 */

export type Role = 'ADMIN' | 'FORMATEUR' | 'APPRENANT'

export type User = { id: number; email: string; firstName: string; lastName: string; role: Role }

export type SeanceStatus = 'PLANNED' | 'OPEN' | 'CLOSED'

export type AttendanceStatus = 'PRESENT' | 'LATE' | 'ABSENT' | 'EXCUSED'

export type Seance = {
  id: number
  title: string
  startsAt: string
  endsAt: string
  location: string
  status: SeanceStatus
  classroom: { id: number; name: string }
  trainer: { id: number; firstName: string; lastName: string }
  rollCallValidatedAt: string | null
  closedAt: string | null
}

export type Emargement = {
  id: number
  student: { id: number; firstName: string; lastName: string }
  status: AttendanceStatus
  finalStatus: AttendanceStatus | null
  signedAt: string | null
  method: 'QR' | 'MANUAL' | null
  manualReason: string | null
}

/** Corps d'une erreur de l'API (401, 403, 404, 429, 5xx). */
export type ApiErrorBody = { message: string }

/** Corps d'une erreur de validation (422). */
export type ValidationErrorBody = { errors: { field: string; message: string }[] }

/** Réponse de `POST /auth/login` et de `GET /me`. */
export type UserResponse = { user: User }
