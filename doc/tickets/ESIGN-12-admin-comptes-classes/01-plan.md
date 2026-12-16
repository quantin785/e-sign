# ESIGN-12 — Comptes, classes et inscriptions

## Besoin

Permettre à l’administrateur de gérer les comptes, les classes et les inscriptions depuis les écrans admin. Le ticket couvre les routes REST Zone B et les écrans utilisateurs/classes nécessaires au MVP.

## Type

Feature verticale : API REST + écrans React + tests.

## Questions ouvertes

- Aucune question bloquante. Les données du modèle existant suffisent.
- Hypothèse retenue : CSV/import, statistiques détaillées et historique élève restent hors périmètre MVP.
- Hypothèse retenue : désactiver un utilisateur ne supprime jamais ses données ni ses relations.
- Hypothèse retenue : archiver une classe ne supprime jamais ses données ni ses inscriptions.

## Règles métier concernées

- R2 admin : seuls les comptes `ADMIN` accèdent aux opérations.
- Compte : création/modification/désactivation, jamais suppression.
- Classe : création/modification/archive, jamais suppression.
- Inscription : contrainte unique utilisateur-classe ; un apprenant peut avoir plusieurs classes.
- Terminer une inscription utilise `LEFT` ou `DONE` avec `leftAt` serveur.
- Une inscription déjà terminée ne peut pas être réactivée directement.
- `auth.user` donne l’auteur de l’action ; aucun `userId`/auteur n’est pris du corps.

## Critères d’acceptation

- [ ] Admin peut lister/chercher les utilisateurs par nom/email, rôle et statut.
- [ ] Admin peut créer/modifier un utilisateur sans utiliser la suppression.
- [ ] Admin peut désactiver un utilisateur actif ; le compte désactivé ne se reconnecte plus.
- [ ] Formateur/apprenant/visiteur sont refusés sur les routes admin.
- [ ] Admin peut lister/créer/modifier/archiver une classe.
- [ ] Admin peut filtrer les classes actives/archivées.
- [ ] Admin peut inscrire un apprenant actif à une classe active.
- [ ] Une inscription déjà existante est refusée par l’unicité métier.
- [ ] Admin peut terminer une inscription en `LEFT` ou `DONE` avec `leftAt`.
- [ ] Aucun champ sensible ou mot de passe n’est renvoyé.
- [ ] Les écrans suivent les maquettes utilisateurs/classes et affichent chargement/erreur/liste vide.

## Fichiers impactés

| Fichier | Action | Rôle |
|---|---|---|
| `api/start/routes/admin.ts` | modifier | routes users, classrooms, enrollments |
| `api/app/controllers/admin_user_controller.ts` | créer | gestion des comptes |
| `api/app/controllers/admin_classroom_controller.ts` | créer | gestion des classes |
| `api/app/controllers/admin_enrollment_controller.ts` | créer | gestion des inscriptions |
| `api/app/services/admin_account_service.ts` | créer | règles comptes/classes |
| `api/app/services/admin_enrollment_service.ts` | créer | règles inscriptions |
| `api/app/validators/admin_account_validator.ts` | créer | validation VineJS |
| `api/tests/unit/admin/admin_account_service.spec.ts` | créer | tests unitaires comptes/classes |
| `api/tests/unit/admin/admin_enrollment_service.spec.ts` | créer | tests unitaires inscriptions |
| `api/tests/functional/admin/admin_accounts.spec.ts` | créer | tests HTTP utilisateurs/classes/inscriptions |
| `front/src/api/admin.ts` | modifier | appels API Zone B |
| `front/src/pages/admin/AdminUsersPage.tsx` | créer | liste des utilisateurs |
| `front/src/pages/admin/AdminUserFormPage.tsx` | créer | création/modification/désactivation |
| `front/src/pages/admin/AdminClassroomsPage.tsx` | créer | liste et détail des classes |
| `front/src/pages/admin/AdminEnrollmentPage.tsx` | créer | inscription/terminaison |
| `front/src/routes/admin.tsx` | modifier | routes admin comptes/classes |
| `front/src/index.css` | modifier | styles des écrans admin |

## Modèle de données

Aucun changement de modèle ni migration. Utilise `User`, `Classroom` et `Enrollment` existants.

## Contrat propre ESIGN-12

- `GET/POST/PUT/PATCH /api/admin/users`
- `GET/POST/PUT/PATCH /api/admin/classrooms`
- `GET /api/admin/classrooms/:id/enrollments`
- `POST /api/admin/classrooms/:id/enrollments`
- `PATCH /api/admin/enrollments/:id`

Réponses JSON avec uniquement les champs publics : `User` sans `passwordHash`, `Classroom` public, `Enrollment` sans données personnelles inutiles.

Corps attendus :
- compte : `{ email, firstName, lastName, role, isActive?, password? }`
- classe : `{ name, startDate, endDate, isArchived? }`
- inscription : `{ userId, status?, leftAt? }`

## Étapes

1. Ajouter tests rouges unitaires, fonctionnels et front.
2. Implémenter validators/services pour comptes, classes et inscriptions.
3. Ajouter contrôleurs courts et routes Zone B avec auth + isAdmin.
4. Ajouter les fonctions API front dans `front/src/api/admin.ts`.
5. Remplacer les routes admin placeholder par utilisateurs/classes/inscriptions.
6. Ajouter les écrans liste/formulaire selon les maquettes.
7. Exécuter les suites disponibles, QA et review.

## Risques et points d’attention

- Ne jamais renvoyer `passwordHash`.
- Désactiver un compte déjà désactivé doit rester idempotent ou renvoyer un conflit explicite.
- Archiver une classe doit conserver les relations historiques.
- Respecter la contrainte unique `(userId, classroomId)` avant toute mutation, avec réponse claire.
- Ne jamais réactiver directement une inscription terminée : créer une nouvelle décision métier explicite côté service si nécessaire.
- Aucun user_id ne vient du corps pour identifier l’auteur ou le compte courant.
