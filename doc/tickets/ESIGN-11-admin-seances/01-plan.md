# ESIGN-11 — Planning admin

## Besoin

Permettre à un administrateur de consulter, créer, modifier et supprimer les séances. Le ticket couvre l’API et les écrans admin nécessaires au MVP, avec validation des droits, des données et des chevauchements.

## Type

Feature verticale : API REST Zone B + front React admin + tests.

## Questions ouvertes

- Aucune question bloquante selon les sources du projet.
- Hypothèse retenue : la répétition hebdomadaire optionnelle de la maquette est hors périmètre MVP.
- Hypothèse retenue : la suppression physique est autorisée uniquement pour une séance `PLANNED` ; les séances `OPEN` ou `CLOSED` sont refusées.

## Règles métier concernées

- R1/R3 admin : seules les requêtes de comptes `ADMIN` accèdent aux routes.
- R3 : formateur actif avec rôle `FORMATEUR`, classe existante et non archivée.
- Fin après début.
- Aucun chevauchement avec une autre séance du même formateur, création et modification incluses.
- `OPEN`/`CLOSED` interdit à la suppression.
- Liste filtrable par date, classe, formateur et statut.
- `auth.user` donne l’auteur de l’action ; aucune identité prise du corps.

## Critères d’acceptation

- [ ] Admin peut lister les séances avec filtres date/classe/formateur/statut.
- [ ] Formateur/apprenant/visiteur sont refusés sur les routes admin.
- [ ] Admin peut créer une séance valide.
- [ ] Création refusée si formateur absent, inactif ou mauvais rôle.
- [ ] Création refusée si classe absente ou archivée.
- [ ] Création refusée si `endsAt <= startsAt`.
- [ ] Création/modification refusée si chevauchement avec une autre séance du formateur.
- [ ] Admin peut modifier une séance sans créer de chevauchement.
- [ ] Suppression refusée pour `OPEN` ou `CLOSED`.
- [ ] Suppression autorisée pour une séance `PLANNED`.
- [ ] Interface admin conforme aux maquettes, avec états chargement, erreur, liste vide, création/modification.
- [ ] Aucun appel API hors `front/src/api/client.ts` et aucun HTML dangereux.

## Fichiers impactés

| Fichier | Action | Rôle |
|---|---|---|
| `api/start/routes/admin.ts` | modifier | routes CRUD admin |
| `api/app/controllers/admin_seance_controller.ts` | créer | requête → service → réponse |
| `api/app/services/admin_seance_service.ts` | créer | validations métier et chevauchements |
| `api/app/validators/admin_seance_validator.ts` | créer | données VineJS création/modification |
| `api/tests/unit/admin/admin_seance_service.spec.ts` | créer | tests métier service |
| `api/tests/functional/admin/admin_seances.spec.ts` | créer | tests HTTP/droits |
| `front/src/api/admin.ts` | créer | appels API propres Zone B |
| `front/src/pages/admin/AdminSeancesPage.tsx` | créer | liste filtrée des séances |
| `front/src/pages/admin/AdminSeanceFormPage.tsx` | créer | création/modification |
| `front/src/pages/admin/AdminSeancesPage.test.tsx` | créer | tests liste/filtre |
| `front/src/pages/admin/AdminSeanceFormPage.test.tsx` | créer | tests formulaire |
| `front/src/routes/admin.tsx` | modifier | routes `/admin` et formulaire |
| `front/src/index.css` | modifier | styles admin |

## Modèle de données

Aucun changement de modèle ni migration. Utilise `Seance`, `Classroom` et `User` existants.

## Contrat propre ESIGN-11

- `GET /api/admin/seances?date=&classroomId=&trainerId=&status=` → `{ seances: Seance[] }`
- `POST /api/admin/seances` → `{ seance: Seance }`, 201
- `PUT /api/admin/seances/:id` → `{ seance: Seance }`, 200
- `DELETE /api/admin/seances/:id` → 204

Corps création/modification : `{ title, classroomId, trainerId, startsAt, endsAt, location }`.

## Étapes

1. Ajouter les tests unitaires/HTTP/front rouges du ticket.
2. Implémenter VineJS, le service de chevauchements et le contrôleur court.
3. Enregistrer les routes dans `api/start/routes/admin.ts` sous auth + `isAdmin`.
4. Ajouter `front/src/api/admin.ts` avec les appels centralisés.
5. Remplacer la page provisoire admin par la liste filtrée des séances.
6. Ajouter le formulaire création/modification selon les maquettes.
7. Ajouter suppression avec confirmation, lecture seule des séances ouvertes/clôturées et messages français.
8. Exécuter les suites disponibles, QA puis review.

## Risques et points d’attention

- Les bornes chevauchantes sont strictes : heure de fin égale à l’heure de début suivante n’est pas un chevauchement.
- Modifier une séance ne doit pas se comparer à elle-même.
- Vérifier `is_active=true`, `role=FORMATEUR` avant toute affectation.
- Ne jamais laisser une modification changer le statut de la séance via le payload.
- Pas de route ni format commun modifié hors ESIGN-11.
