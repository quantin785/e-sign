# Tests — ESIGN-12 comptes, classes et inscriptions

## Couverture des critères

| Critère d'acceptation | Tests qui le couvrent |
|---|---|
| Liste/recherche utilisateurs | U1, F1, F2, T1 |
| Création/modification utilisateur | U2, F3, F4, T2 |
| Désactivation sans suppression | U3, F5, F6, T3 |
| Droits admin | F7 |
| Création/archivage classe | U4, F8, F9, T4 |
| Filtre classes actives/archivées | U5, F10, T5 |
| Inscription apprenant actif | U6, F11, T6 |
| Unicité utilisateur-classe | U7, F12 |
| LEFT/DONE avec leftAt | U8, F13, T7 |
| Pas de mot de passe exposé | F14 |
| États front | T1, T4, T5, T6 |

## Tests unitaires

### AdminAccountService

- [ ] U1 — R2 admin : recherche par nom/email, rôle et état actif, sans mot de passe.
  - Préparer : administrateur, formateur actif, apprenant actif et apprenant désactivé.
  - Agir : appliquer les filtres nom/email/rôle/isActive.
  - Vérifier : seule la liste attendue est retournée et aucune donnée de mot de passe n'est incluse.

- [ ] U2 — création/modification compte : valide les champs requis, le rôle autorisé et l'e-mail unique.
  - Préparer : utilisateur existant, nouvel e-mail et rôles valides.
  - Agir : créer puis modifier.
  - Vérifier : normalisation de l'e-mail, rôle valide, nom/prénom conservés.

- [ ] U3 — désactivation : désactive sans supprimer ni modifier l'historique.
  - Préparer : utilisateur actif avec une inscription existante.
  - Agir : désactiver puis désactiver à nouveau.
  - Vérifier : `isActive=false`, même identifiant, même inscription, aucune suppression.

- [ ] U4 — classe : crée/modifie une classe puis archive sans supprimer les relations.
  - Préparer : classe active avec inscriptions.
  - Agir : modifier les dates puis archiver.
  - Vérifier : dates mises à jour, `isArchived=true`, inscriptions présentes.

- [ ] U5 — filtre classe : distingue active et archivée.
  - Préparer : une classe active et une archivée.
  - Agir : filtrer chaque état.
  - Vérifier : seul l'ensemble demandé est retourné.

### AdminEnrollmentService

- [ ] U6 — inscription : accepte uniquement un apprenant actif dans une classe active.
  - Préparer : apprenant actif/inactif, classe active/archivée.
  - Agir : valider chaque couple.
  - Vérifier : seul le couple actif-actif passe.

- [ ] U7 — unicité : refuse une seconde inscription du même utilisateur dans la même classe.
  - Préparer : une inscription ACTIVE existante.
  - Agir : tenter une nouvelle inscription.
  - Vérifier : conflit explicite, aucune nouvelle ligne.

- [ ] U8 — terminaison : LEFT/DONE exige `leftAt` serveur et ne réactive pas l'inscription.
  - Préparer : inscription ACTIVE.
  - Agir : terminer en LEFT puis tenter une réactivation vers ACTIVE.
  - Vérifier : LEFT/DONE avec date, réactivation ACTIVE refusée.

## Tests fonctionnels

- [ ] F1 — `GET /api/admin/users` liste les utilisateurs sans `passwordHash`.
  - Préparer : admin connecté et plusieurs utilisateurs.
  - Agir : appeler la liste.
  - Vérifier : 200, liste publique uniquement.

- [ ] F2 — filtres/recherche utilisateurs combinés.
  - Préparer : admin, formateur, apprenants actifs/inactifs.
  - Agir : rechercher par nom/email, rôle et statut.
  - Vérifier : 200, seuls les comptes correspondants sont retournés.

- [ ] F3 — création utilisateur valide renvoie 201.
  - Préparer : admin connecté.
  - Agir : POST avec e-mail, prénom, nom, rôle APPRENANT.
  - Vérifier : 201, `passwordHash` absent, utilisateur actif.

- [ ] F4 — modification utilisateur renvoie 200 sans changement de rôle interdit.
  - Préparer : apprenant existant.
  - Agir : PUT son nom/email puis tenter de modifier son identifiant via le corps.
  - Vérifier : données autorisées modifiées, identifiant intact.

- [ ] F5 — désactivation utilisateur renvoie 200 sans suppression.
  - Préparer : apprenant actif avec inscription.
  - Agir : PATCH `isActive=false`.
  - Vérifier : compte désactivé conservé, inscription conservée.

- [ ] F6 — désactivé ne peut plus se connecter.
  - Préparer : utilisateur désactivé.
  - Agir : tentative de login.
  - Vérifier : 401 compte désactivé, aucune session créée.

- [ ] F7 — formateur, apprenant et visiteur reçoivent 403/401 sur les routes admin.
  - Préparer : comptes formateur/apprenant et session absente.
  - Agir : appeler une route users/classrooms/enrollments.
  - Vérifier : formateur/apprenant 403, visiteur 401.

- [ ] F8 — création/classe archive/CRUD conforme.
  - Préparer : admin connecté.
  - Agir : POST classe, PUT modification, PATCH archive.
  - Vérifier : 201 puis 200, archive conservée sans suppression.

- [ ] F9 — classe archivée n'accepte aucune nouvelle inscription.
  - Préparer : classe archivée et apprenant actif.
  - Agir : POST inscription.
  - Vérifier : 422, aucune ligne créée.

- [ ] F10 — filtre classes actives/archivées.
  - Préparer : une classe active et une archivée.
  - Agir : GET avec filtre.
  - Vérifier : liste limitée à l'état demandé.

- [ ] F11 — inscription apprenant actif dans classe active renvoie 201.
  - Préparer : apprenant actif et classe active sans inscription.
  - Agir : POST `/api/admin/classrooms/:id/enrollments`.
  - Vérifier : 201, status ACTIVE, enrolledAt serveur.

- [ ] F12 — second inscription même couple renvoie conflit 422/409.
  - Préparer : inscription existante.
  - Agir : POST identique.
  - Vérifier : conflit, une seule ligne en base.

- [ ] F13 — terminaison LEFT/DONE avec leftAt serveur.
  - Préparer : inscription ACTIVE.
  - Agir : PATCH LEFT puis nouvelle tentative ACTIVE.
  - Vérifier : LEFT/DONE + leftAt, réactivation refusée.

- [ ] F14 — aucune donnée sensible dans les réponses users/classrooms/enrollments.
  - Préparer : comptes et inscriptions existants.
  - Agir : appeler les trois listes/détails.
  - Vérifier : aucune clé passwordHash, signature, IP ou userAgent.

## Tests front

- [ ] T1 — liste utilisateurs chargement, recherche, rôles/statuts, liste vide.
  - Préparer : mocks loading, data, empty.
  - Agir : ouvrir `/admin/users`.
  - Vérifier : noms, rôles, statuts et filtres visibles.

- [ ] T2 — formulaire compte création/modification/désactivation.
  - Préparer : POST/PUT/PATCH simulés.
  - Agir : remplir, enregistrer, désactiver.
  - Vérifier : pas de champ mot de passe exposé inutilement, réponse utilisateur affichée.

- [ ] T3 — désactivation demande confirmation et reste irréversible côté UI.
  - Préparer : utilisateur actif.
  - Agir : cliquer désactiver.
  - Vérifier : confirmation, PATCH isActive false, suppression absente.

- [ ] T4 — écran classes affiche actives/archivées et création.
  - Préparer : deux classes mockées.
  - Agir : ouvrir `/admin/classes`, filtrer.
  - Vérifier : archive distincte, bouton nouvelle classe fonctionnel.

- [ ] T5 — détail classe inscrit des apprenants actifs.
  - Préparer : classe active et inscriptions.
  - Agir : ouvrir `/admin/classes/:id`.
  - Vérifier : liste/inscription et état vide.

- [ ] T6 — inscription apprenant refuse doublon avec message API.
  - Préparer : POST 409/422.
  - Agir : sélectionner apprenant déjà inscrit.
  - Vérifier : message clair, aucune fausse réussite.

- [ ] T7 — terminaison LEFT/DONE avec date affichée.
  - Préparer : PATCH LEFT/DONE simulé.
  - Agir : terminer une inscription.
  - Vérifier : badge LEFT/DONE et leftAt/inscription inactive.

- [ ] T8 — sécurité front centralisé et sans HTML dangereux.
  - Préparer : fichiers du ticket.
  - Agir : greps/lint/build.
  - Vérifier : aucun fetch hors client, aucun dangerouslySetInnerHTML, aucune URL localhost.

## Hors périmètre

- Import CSV de comptes.
- Export d'utilisateurs/classes.
- Statistiques détaillées et historique élève complet (bonus ESIGN-13/14).
- Suppression physique des comptes/classes.
- Réactivation directe d'une inscription terminée.

## Contrôle final

- Chaque critère d'acceptation est couvert par au moins un test.
- Chaque rôle a au moins un test de droits : visiteur, formateur, apprenant, admin.
- Cas d'erreur pour compte e-mail dupliqué, utilisateur désactivé, classe archivée, doublon d'inscription et réactivation interdite.

Nombre prévu : 8 tests unitaires, 14 tests fonctionnels, 8 tests front.
