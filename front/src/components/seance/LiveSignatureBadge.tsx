import type { LiveStudent } from '../../api/seanceLive'
import { isSignableStatus } from '../../hooks/useSeanceLive'
import type { Refusal } from '../../hooks/useSeanceLive'
import { formatTime } from '../../utils/dates'
import './seance.css'

type LiveSignatureBadgeProps = {
  student: LiveStudent
  /** Dernier scan refusé reçu pour cet apprenant, s'il y en a un. */
  refusal?: Refusal
}

/** Badge de la colonne Signature : signé, scan refusé, en attente, ou non concerné. */
export function LiveSignatureBadge({ student, refusal }: LiveSignatureBadgeProps) {
  if (student.signedAt) return <Badge tone="signed">Signé à {formatTime(student.signedAt)}</Badge>
  if (refusal) return <Badge tone="refused">Scan refusé à {formatTime(refusal.refusedAt)}</Badge>
  if (isSignableStatus(student.status)) {
    return <Badge tone="waiting">En attente</Badge>
  }
  return <Badge tone="none">Non concerné</Badge>
}

type BadgeTone = 'signed' | 'refused' | 'waiting' | 'none'

function Badge({ tone, children }: { tone: BadgeTone; children: React.ReactNode }) {
  return <span className={`live-badge live-badge--${tone}`}>{children}</span>
}
