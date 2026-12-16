# Tests — ESIGN-11 planning admin

## Couverture des critères

| Critère d'acceptation | Tests qui le couvrent |
|---|---|
| Liste filtrée | U1, F1, F2 |
| Droits admin | F3, F4 |
| Création valide | U2, F5, T4 |
| Formateur invalide | U3, F6 |
| Classe invalide | U4, F7 |
| Horaires invalides | U5, F8 |
| Chevauchements | U6, U7, F9, F10 |
| Modification | F11, T5 |
| Suppression interdite | U8, F12 |
| Suppression autorisée | F13 |
| États front | T1, T2, T3, T6 |
| Sécurité front | T7 |

## Tests unitaires

### AdminSeanceService

- [x] U1 — R3 admin : filtre les séances par date, classe, formateur et statut sans modifier les données.
  - Préparer : plusieurs séances avec dates/classes/formateurs/statuts différents.
  - Agir : appliquer les filtres du service.
  - Vérifier : seule la combinaison attendue est retournée.

- [ ] U2 — création valide : accepte un formateur actif, une classe non archivée et des horaires cohérents.
  - Préparer : un formateur actif, une classe active et une plage libre.
  - Agir : valider les données de création.
  - Vérifier : les données normalisées sont prêtes à créer la séance.

- [ ] U3 — formateur invalide : refuse un utilisateur absent, inactif ou dont le rôle n'est pas FORMATEUR.
  - Préparer : trois utilisateurs ou ids invalides.
  - Agir : valider le formateur.
  - Vérifier : chaque cas est refusé.

- [ ] U4 — classe invalide : refuse une classe absente ou archivée.
  - Préparer : une classe existante active, une archivée et un id absent.
  - Agir : valider la classe.
  - Vérifier : les trois cas ont le bon résultat.

- [ ] U5 — horaires : refuse `endsAt <= startsAt`.
  - Préparer : fin égale au début puis fin avant le début.
  - Agir : valider les horaires.
  - Vérifier : les deux cas sont refusés.

- [ ] U6 — chevauchement création : refuse une plage qui commence pendant une séance ou finit pendant une séance.
  - Préparer : une séance 09:00–12:00 du même formateur.
  - Agir : tester 08:30–09:30, 11:30–13:00 et 09:30–11:00.
  - Vérifier : les deux premiers sont refusés, le troisième chevauche aussi et est refusé.

- [ ] U7 — bornes strictes : autorise une suite exacte 12:00–14:00 après une séance 09:00–12:00.
  - Préparer : séances adjacentes du même formateur.
  - Agir : tester les nouvelles bornes.
  - Vérifier : aucune collision.

- [ ] U8 — modification/suppression : exclut la séance courante des contrôles de chevauchement et refuse la suppression si OPEN/CLOSED.
  - Préparer : une séance PLANNED modifiée, puis OPEN puis CLOSED.
  - Agir : calculer les conflits et supprimer.
  - Vérifier : modification sans faux positif, suppression refusée OPEN/CLOSED.

## Tests fonctionnels

- [ ] F1 — `GET /api/admin/seances` liste toutes les séances pour un admin.
  - Préparer : seed actif ou données créées.
  - Agir : appeler sans filtres.
  - Vérifier : 200 et liste JSON conforme.

- [ ] F2 — filtres date/classe/formateur/statut combinés.
  - Préparer : quatre séances distinctes.
  - Agir : appeler avec tous les filtres cohérents.
  - Vérifier : 200, une seule séance correspondante.

- [ ] F3 — formateur, apprenant et visiteur reçoivent 403/401 sur les routes admin.
  - Préparer : comptes formateur, apprenant et aucun compte.
  - Agir : tester GET, POST et DELETE.
  - Vérifier : formateur/apprenant 403, visiteur 401.

- [ ] F4 — l'admin ne peut pas transmettre son propre `userId` pour créer une autre identité : la seule écriture autorisée est la séance.
  - Préparer : admin connecté.
  - Agir : créer une séance valide avec champs supplémentaires `userId`.
  - Vérifier : la création réussit mais aucun champ non contractuel n'est pris en compte.

- [ ] F5 — création valide renvoie 201 avec les relations sérialisées.
  - Préparer : formateur actif, classe active, plage libre.
  - Agir : POST `/api/admin/seances`.
  - Vérifier : 201, statut PLANNED, relations attendues.

- [ ] F6 — formateur absent/inactif/mauvais rôle renvoie 422.
  - Préparer : trois identifiants différents.
  - Agir : POST pour chacun.
  - Vérifier : 422, message français clair.

- [ ] F7 — classe absente/archivée renvoie 422.
  - Préparer : id absent et classe archivée.
  - Agir : POST pour chacun.
  - Vérifier : 422.

- [ ] F8 — horaires invalides renvoient 422.
  - Préparer : fin égale/prematurée.
  - Agir : POST.
  - Vérifier : 422.

- [ ] F9 — chevauchement création renvoie 422.
  - Préparer : séance existante du formateur 09:00–12:00.
  - Agir : créer 11:30–13:00.
  - Vérifier : 422 et message indiquant le conflit.

- [ ] F10 — modification chevauchante renvoie 422 sans modifier la ligne existante.
  - Préparer : S4 puis S5 du même formateur.
  - Agir : déplacer S5 sur les horaires de S4.
  - Vérifier : 422, données inchangées.

- [ ] F11 — modification valide renvoie 200.
  - Préparer : séance PLANNED libre.
  - Agir : PUT avec nouvelles données sans conflit.
  - Vérifier : 200, champs modifiés, statut inchangé.

- [ ] F12 — DELETE OPEN/CLOSED renvoie 422 ou 409 et conserve la séance.
  - Préparer : une séance OPEN et une CLOSED.
  - Agir : DELETE chacune.
  - Vérifier : rejet et lignes présentes.

- [ ] F13 — DELETE PLANNED sans émargement renvoie 204.
  - Préparer : séance PLANNED à venir.
  - Agir : DELETE.
  - Vérifier : 204 puis séance absente.

## Tests front

- [ ] T1 — liste chargement, liste vide et erreur API.
  - Préparer : mocks chargement/pending, liste vide, 500.
  - Agir : ouvrir `/admin`.
  - Vérifier : état loading, message vide, erreur/réessayer.

- [ ] T2 — filtres date/classe/formateur/statut relancent la liste.
  - Préparer : mock API avec deux listes.
  - Agir : modifier les filtres.
  - Vérifier : la requête contient les paramètres attendus.

- [ ] T3 — tableau conforme à la maquette avec date, horaire, séance, classe, formateur, statut.
  - Préparer : trois séances mockées.
  - Agir : ouvrir `/admin`.
  - Vérifier : colonnes et valeurs lisibles.

- [ ] T4 — formulaire création soumet des champs valides et affiche les erreurs API.
  - Préparer : classe/formateur mockés et POST 201 puis 422.
  - Agir : remplir puis soumettre.
  - Vérifier : POST unique, redirection/liste mise à jour, erreurs françaises.

- [ ] T5 — modification préremplit la séance et conserve les champs non autorisés.
  - Préparer : séance PLANNED mockée.
  - Agir : ouvrir `/admin/seances/:id/edit`, modifier la salle.
  - Vérifier : PUT sans `status`, `closedAt` ou `userId`.

- [ ] T6 — suppression confirme avant DELETE et désactive le bouton sur OPEN/CLOSED.
  - Préparer : séances PLANNED, OPEN, CLOSED.
  - Agir : ouvrir actions.
  - Vérifier : confirmation pour PLANNED, refus visible pour les autres.

- [ ] T7 — sécurité front : aucun HTML dangereux, aucun fetch hors client, aucune URL externe en dur.
  - Préparer : fichiers du ticket.
  - Agir : recherche/lint/build.
  - Vérifier : règles respectées.

## Hors périmètre

- Gestion des comptes/classes/inscriptions : ESIGN-12.
- Historique et correction après clôture : ESIGN-13.
- Export PDF : ESIGN-15.
- Répétition hebdomadaire optionnelle : non retenue dans le MVP.
- Envoi d’un utilisateur comme auteur : aucune écriture depuis le front.

## Contrôle final

- Chaque critère d'acceptation est couvert par au moins un test.
- Chaque rôle a au moins un test de droits : visiteur, formateur, apprenant, admin.
- Cas d'erreur pour formateur invalide, classe invalide, horaires invalides, chevauchement, suppression bloquée.

Nombre prévu : 8 tests unitaires, 13 tests fonctionnels, 7 tests front.
