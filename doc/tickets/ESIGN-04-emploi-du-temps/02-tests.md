# Tests — ESIGN-04 emploi du temps du formateur

## Couverture des critères

| Critère d'acceptation | Tests qui le couvrent |
|---|---|
| Liste limitée au formateur | U1, F1, F2, F4 |
| Admin peut consulter | F3 |
| Dates invalides ou inversées | U2, F5 |
| Détail autorisé ou 403 | U3, F6, F7, F8 |
| Inscrits ACTIVE et émargements | U4, F9 |
| Seule la séance en cours est actionnable | U5, F10, T4 |
| Front chargement, erreur, liste vide, détail | T1–T3, T5–T7 |
| Maquette desktop/mobile sans HTML dangereux | T8–T9 |

## Tests unitaires

### PlanningService

- [x] U1 — R1 formateur : filtre les séances avec `trainerId = auth.user.id` et exclut les autres formateurs.
  - Préparer : créer F1, F2 et les séances S1/S2/S3/S4/S5 avec le seed.
  - Agir : appeler le service pour F1.
  - Vérifier : seules S1, S3, S4 et S5 sont retournées.

- [ ] U2 — validation `from`/`to` : accepte deux dates ISO valides ordonnées, refuse une date invalide ou `from > to`.
  - Préparer : trois couples de dates.
  - Agir : appeler le validateur du service.
  - Vérifier : les couples invalides lèvent une erreur 422 et le couple valide passe.

- [ ] U3 — R1 policy : `view` autorise l'admin et le formateur propriétaire, refuse l'autre formateur et l'apprenant.
  - Préparer : une séance de F1, F1, F2, un apprenant et l'admin.
  - Agir : exécuter `SeancePolicy.view` sur chaque rôle.
  - Vérifier : seulement l'admin et F1 sont autorisés.

- [ ] U4 — R11 détail : ne renvoie que les inscrits ACTIVE de la classe avec leur émargement associé.
  - Préparer : C1 avec quatre statuts d'inscription, dont LEFT et DONE.
  - Agir : construire le détail de séance.
  - Vérifier : seuls les élèves ACTIVE apparaissent ; leur émargement est nul ou conforme, sans signature/IP/user agent.

- [ ] U5 — R12 lien d'appel : affiche l'action uniquement si `status !== CLOSED` et `seance.isCurrent(now)`.
  - Préparer : S1 en cours, S3 clôturée passée, S4 future.
  - Agir : calculer `canAct` pour chacune.
  - Vérifier : seule S1 est actionnable.

## Tests fonctionnels

- [ ] F1 — R1 formateur : `GET /api/planning/seances` avec F1 renvoie ses séances.
  - Préparer : seed actif, connexion F1.
  - Agir : appeler la liste sans paramètres.
  - Vérifier : 200, S1/S3/S4/S5 présents, S2 absent.

- [ ] F2 — F1 avec `from` et `to` ne reçoit que les séances dont l'intervalle chevauche la période demandée.
  - Préparer : semaine autour de S1.
  - Agir : appeler la liste avec les bornes ISO.
  - Vérifier : 200, aucune séance hors filtre, aucune séance de F2.

- [ ] F3 — R1 admin : admin voit les séances de tous les formateurs.
  - Préparer : connexion admin.
  - Agir : appeler la liste.
  - Vérifier : 200, S1 et S2 présents.

- [ ] F4 — apprenant : la liste planning retourne 403.
  - Préparer : connexion apprenant.
  - Agir : appeler la liste.
  - Vérifier : 403 avec message d'accès.

- [ ] F5 — 422 sur dates invalides ou inversées.
  - Préparer : utilisateur formateur connecté.
  - Agir : appeler avec `from=bad` puis `from=2026-12-20&to=2026-12-16`.
  - Vérifier : 422, champ `from` ou `to` clairement indiqué.

- [ ] F6 — détail F1 sur S1 renvoie 200 avec classe, horaires, salle, formateur et inscrits.
  - Préparer : seed connecté F1.
  - Agir : `GET /api/planning/seances/<S1.id>`.
  - Vérifier : 200, données conformes au contrat, inscriptions ACTIVE uniquement.

- [ ] F7 — autre formateur sur S1 retourne 403.
  - Préparer : connexion F2.
  - Agir : ouvrir `/api/planning/seances/<S1.id>`.
  - Vérifier : 403 et aucune donnée S1 dans le corps.

- [ ] F8 — apprenant sur S1 retourne 403.
  - Préparer : connexion apprenant.
  - Agir : ouvrir le détail.
  - Vérifier : 403.

- [ ] F9 — détail S3 ne fuit aucune donnée sensible.
  - Préparer : seed, connexion F1.
  - Agir : ouvrir S3.
  - Vérifier : 200, six inscrits ACTIVE présents, statuts/emargements présents, aucune clé `signature`, `ipAddress`, `ip_address`, `userAgent`, `user_agent`.

- [ ] F10 — visiteur sans session sur liste ou détail retourne 401.
  - Préparer : aucune session.
  - Agir : appeler les deux routes.
  - Vérifier : 401 avec réponse JSON.

## Tests front

- [ ] T1 — liste chargement puis cartes des séances seed.
  - Préparer : mock `/api/planning/seances` avec S1/S3/S4/S5.
  - Agir : ouvrir `/formateur`.
  - Vérifier : chargement visible, puis les titres et salles, aucune séance S2.

- [ ] T2 — liste réseau/API en erreur affiche un message français et un bouton Réessayer.
  - Préparer : un premier réseau en échec puis une réponse réussie.
  - Agir : ouvrir puis cliquer Réessayer.
  - Vérifier : message réseau puis liste chargée sans rechargement complet.

- [ ] T3 — liste vide affiche « Aucune séance planifiée » sans créer de séance.
  - Préparer : API retourne `{ seances: [] }`.
  - Agir : ouvrir `/formateur`.
  - Vérifier : message vide et aucun bouton de création.

- [ ] T4 — détail S1 : bouton « Faire l'appel » vers `/formateur/seances/:id/appel`.
  - Préparer : mock détail S1 avec `isCurrent` calculé par l'API comme vrai.
  - Agir : ouvrir `/formateur/seances/<id>`.
  - Vérifier : lien exact présent et fonctionnel.

- [ ] T5 — détail S3/S4 : lecture seule, sans bouton d'action.
  - Préparer : mock de S3 clôturée et S4 future.
  - Agir : ouvrir les deux détails.
  - Vérifier : aucun lien vers l'appel ni bouton modifier.

- [ ] T6 — détail 403 reste une erreur API compréhensible sans fuite de données.
  - Préparer : mock 403 sur S2.
  - Agir : ouvrir `/formateur/seances/<S2.id>`.
  - Vérifier : message d'accès, retour vers `/formateur`, aucune donnée S2.

- [ ] T7 — détail introuvable affiche « Séance introuvable ».
  - Préparer : mock 404.
  - Agir : ouvrir un id inconnu.
  - Vérifier : écran lisible avec lien retour à l'emploi du temps.

- [ ] T8 — responsive desktop/mobile depuis la maquette 2.1.
  - Préparer : rendre le planning à 1440 px puis 375 px.
  - Agir : vérifier la mise en page.
  - Vérifier : pas de défilement horizontal, cibles d'au moins 44 px, navigation disponible.

- [ ] T9 — sécurité front : absence de HTML injectable et appels API centralisés.
  - Préparer : rechercher les fichiers du ticket.
  - Agir : greps/lint/build.
  - Vérifier : aucun `dangerouslySetInnerHTML`, aucun `fetch` hors `api/client.ts`, aucune URL localhost en dur.

## Hors périmètre

- Génération ou affichage du QR : ESIGN-06.
- Faire l'appel : ESIGN-05.
- Clôture et suivi Transmit : ESIGN-08/ESIGN-10.
- Création/modification de séance : ESIGN-11.
- Export PDF : ESIGN-15.
- Signature hors ligne : hors périmètre.

## Contrôle final

- Chaque critère d'acceptation est couvert par au moins un test.
- Chaque rôle a au moins un test de droits : visiteur, apprenant, formateur, admin.
- Chaque règle métier principale (R1, R2, R11, R12) possède au moins un test.
- Un cas d'erreur existe pour chaque route, les dates invalides, les données introuvables et les droits refusés.

Nombre prévu : 5 tests unitaires, 10 tests fonctionnels, 9 tests front.
