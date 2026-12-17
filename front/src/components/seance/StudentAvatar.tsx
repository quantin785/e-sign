import './seance.css'

/** Nombre de couleurs d'avatar définies dans seance.css (`student-avatar--0` à `--5`). */
const AVATAR_COLOR_COUNT = 6

type StudentAvatarProps = {
  student: { id: number; firstName: string; lastName: string }
}

/** Pastille ronde avec les initiales ; la couleur dépend de l'id, donc reste la même d'un affichage à l'autre. */
export function StudentAvatar({ student }: StudentAvatarProps) {
  const initials = `${student.firstName.charAt(0)}${student.lastName.charAt(0)}`.toUpperCase()
  return (
    <span className={`student-avatar student-avatar--${student.id % AVATAR_COLOR_COUNT}`} aria-hidden="true">
      {initials}
    </span>
  )
}
