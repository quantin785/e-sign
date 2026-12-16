# Handoff : `docs/plan-de-dev`

| | |
|---|---|
| Type | documentation |
| État | **fusionnée** dans `develop` (PR #13) |

## Ce que la branche apporte

Le fichier [`plan.md`](../../../../plan.md) : plan de développement à **deux développeurs** jusqu'au jeudi 17 décembre 2026, qui sert aussi au suivi.

- **Deux zones indépendantes**, pour que personne n'attende l'autre :
  - **Dev A**, qui a les agents les plus puissants : la séance en direct (appel, QR tournant, scan et signature, suivi en direct, corrections, clôture) ;
  - **Dev B** : consultation et gestion (emploi du temps formateur, espace admin, historique apprenant, export, PWA, déploiement).
- **Socle en parallèle** : ESIGN-01 (API, Dev A) et ESIGN-02 (front et Docker, Dev B), reliés par un **contrat d'API** écrit à l'avance (section 4).
- **Règles anti-conflit** (section 3) : chaque fichier a un seul propriétaire ; les fichiers communs sont écrits une fois dans le socle ; plus aucune migration après ESIGN-01 ; le seed contient tous les états utiles aux deux zones.
- **18 tickets** avec branche, prompt prêt pour `/ticket-workflow`, règles couvertes et démo de bout en bout (section 6).
- **Jalons** : J2 (parcours cœur démontrable) est la priorité absolue.
- **Décisions D1 à D6** (section 5) et liste des parcours écartés (contradictions avec les règles ou trop coûteux).
- **Suivi** : un tableau et un journal par développeur, pour ne jamais modifier les mêmes lignes.

## Suite

Les décisions D7 à D9 et le tableau des maquettes arrivent par `docs/decisions-et-maquettes`.
