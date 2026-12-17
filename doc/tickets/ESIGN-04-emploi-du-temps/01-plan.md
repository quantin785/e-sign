# ESIGN-04 — Emploi du temps du formateur

## Besoin

Zone B fournit l'emploi du temps du formateur et le détail de ses séances. Les données viennent de l'API, sans règle métier dans le front.

## Type

Feature verticale : API planning + écrans React + tests.

## Questions ouvertes

- Aucune. Hypothèse retenue : `from` et `to` sont optionnels dans la liste ; le front utilise la semaine courante par défaut.
- Hypothèse retenue : seule la grille/listes rendue responsive est nécessaire pour le MVP ; aucune dépendance calendrier n'est ajoutée.

## Règles métier concernées

- R1 : le formateur ne consulte que ses séances.
- R11 : les apprenants visibles sont ceux inscrits à la classe de la séance.
- R12 : séances passées et futures en lecture seule ; seule la séance en cours est sélectionnable pour une action.
- R2 : seul `Seance.isCurrent()` autorise le lien « Faire l'appel ».
- R6 : aucun accès aux écrans admin depuis le layout formateur.
- L'identité vient de `auth.user`, jamais du corps ou des paramètres.

## Critères d'acceptation

- [ ] `GET /api/planning/seances?from=&to=` renvoie les séances de l'utilisateur formateur ; un admin peut l'utiliser pour consulter toutes les séances.
- [ ] Les paramètres `from` et `to` sont des dates ISO, invalides ou dans le mauvais ordre : réponse 422.
- [ ] F1 voit S1, S3, S4, S5 et ne voit pas S2.
- [ ] `GET /api/planning/seances/:id` renvoie 403 pour une séance d'un autre formateur et pour un apprenant.
- [ ] Le détail contient classe, horaires, salle, formateur, statut courant et les inscrits ACTIVE avec leurs émargements lorsqu'ils existent.
- [ ] Seule une séance en cours affiche « Faire l'appel ».
- [ ] Les séances passées/futures sont lisibles sans bouton d'action.
- [ ] Le front affiche les états chargement, erreur réseau/API, liste vide et détail introuvable.
- [ ] Aucun `dangerouslySetInnerHTML` ni appel `fetch` hors du client API.

## Fichiers impactés

| Fichier | Action | Rôle |
|---|---|---|
| `api/start/routes/planning.ts` | modifier | enregistrer les routes Zone B |
| `api/app/controllers/planning_controller.ts` | créer | lire requête, autoriser, appeler le service, répondre |
| `api/app/services/planning_service.ts` | créer | filtrer les séances et construire le détail |
| `api/app/validators/planning_validator.ts` | créer | valider `from` et `to` |
| `api/tests/unit/planning/planning_service.spec.ts` | créer | règles de filtrage et détails |
| `api/tests/functional/planning/planning.spec.ts` | créer | routes HTTP, droits et réponses |
| `front/src/api/planning.ts` | créer | fonctions `listSeances`, `getSeance` |
| `front/src/pages/formateur/planning/PlanningPage.tsx` | créer | emploi du temps |
| `front/src/pages/formateur/planning/SeanceDetailPage.tsx` | créer | détail séance |
| `front/src/pages/formateur/planning/PlanningPage.test.tsx` | créer | affichages planning |
| `front/src/pages/formateur/planning/SeanceDetailPage.test.tsx` | créer | affichages détail |
| `front/src/routes/planning.tsx` | modifier | ajouter les routes `/formateur` et `/formateur/seances/:id` |
| `front/src/index.css` | modifier | styles propres au planning |

## Modèle de données

Aucun changement de modèle ni migration. Requêtes uniquement sur `Seance`, `Classroom`, `User`, `Enrollment`, `Emargement` déjà créés par ESIGN-01.

## Contrat propre ESIGN-04

Réponse liste : `{ seances: Seance[] }`.

Réponse détail : `{ seance: Seance, enrollments: { id: number, student: { id: number, firstName: string, lastName: string }, status: 'ACTIVE'|'LEFT'|'DONE', emargement: Emargement | null }[] }`.

Les types propres restent dans `front/src/api/planning.ts`, conformément à plan.md.

## Étapes

1. Ajouter les validations et tests rouges des routes/listage/détail.
2. Implémenter `PlanningService` et `PlanningController` avec policy `SeancePolicy.view` et `auth.user`.
3. Ajouter les routes API dans `planning.ts` sans modifier `start/routes.ts` ni le contrat commun.
4. Ajouter les fonctions front `listSeances` et `getSeance`.
5. Remplacer la page provisoire `/formateur` par l'emploi du temps responsive.
6. Ajouter `/formateur/seances/:id`, ses états de chargement/erreur et son lien conditionnel vers la page Zone A.
7. Ajouter les styles de maquette et les tests front ciblés.
8. Exécuter lint, build, tests API/front, puis écrire QA et review.

## Risques et points d'attention

- Ne pas calculer de règle métier côté front : seul `Seance.isCurrent()`/API décide du bouton.
- Précharger les relations nécessaires pour éviter les accès N+1.
- Ne jamais renvoyer la signature, l'IP ou le user agent d'un émargement.
- La clôture automatique et la page d'appel appartiennent à la Zone A ; ESIGN-04 fournit seulement le lien.
