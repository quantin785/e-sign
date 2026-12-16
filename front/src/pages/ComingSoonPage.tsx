type ComingSoonPageProps = {
  /** Titre de l'écran à venir, ex. « Mon emploi du temps ». */
  title: string
}

/** Page provisoire d'un écran pas encore développé. */
export function ComingSoonPage({ title }: ComingSoonPageProps) {
  return (
    <section className="page">
      <h1 className="page__title">{title}</h1>
      <p className="page__subtitle">Bientôt disponible</p>
    </section>
  )
}
