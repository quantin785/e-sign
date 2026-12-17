import type { LiveStudent } from '../../api/seanceLive'
import type { Refusal } from '../../hooks/useSeanceLive'
import { attendanceLabels } from './attendanceLabels'
import { LiveSignatureBadge } from './LiveSignatureBadge'
import { SignatureThumbnail } from './SignatureThumbnail'
import { StudentAvatar } from './StudentAvatar'
import './seance.css'

type LiveSignatureTableProps = {
  students: LiveStudent[]
  refusals: Map<number, Refusal>
  /** Image de signature d'un apprenant, ou `null` si elle n'est pas (encore) chargée. */
  imageOf: (studentId: number) => string | null
}

/** Tableau Apprenant / Appel / Signature de la page de suivi. */
export function LiveSignatureTable({ students, refusals, imageOf }: LiveSignatureTableProps) {
  return (
    <table className="live-table">
      <thead>
        <tr>
          <th>Apprenant</th>
          <th>Appel</th>
          <th>Signature</th>
        </tr>
      </thead>
      <tbody>
        {students.map((student) => (
          <tr key={student.id}>
            <td>
              <div className="live-table__student">
                <StudentAvatar student={student} />
                <span className="live-table__name">
                  {student.firstName} {student.lastName}
                </span>
              </div>
            </td>
            <td>
              {student.status && (
                <span className={`live-call live-call--${student.status.toLowerCase()}`}>
                  {attendanceLabels[student.status]}
                </span>
              )}
            </td>
            <td>
              <div className="live-table__signature">
                <SignatureThumbnail
                  image={imageOf(student.id)}
                  studentName={`${student.firstName} ${student.lastName}`}
                />
                <LiveSignatureBadge student={student} refusal={refusals.get(student.id)} />
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
