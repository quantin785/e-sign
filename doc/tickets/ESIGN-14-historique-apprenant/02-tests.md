# Tests — ESIGN-14 historique apprenant

## Couverture des critères

| Critère d'acceptation | Tests qui le couvrent |
|---|---|
| Historique limité à auth.user | U1, F1, F2 |
| Paramètre userId ignoré/refusé | F3 |
| Droits apprenant/admin/formateur | F4, F5 |
| finalStatus clôturé | U2, F6 |
| En cours si non clôturé | U3, F7 |
| signedAt formaté Europe/Paris | U4, T3 |
| Pas de données sensibles | F8 |
| États front | T1, T2, T4 |
| Sécurité front | T5 |

## Tests unitaires

### StudentHistoryService

- [ ] U1 — R6 apprenant : filtre par `auth.user.id` et exclut toutes les autres lignes.
  - Préparer : deux apprenants et deux émargements sur des séances différentes.
  - Agir : construire l'historique pour l'apprenant A.
  - Vérifier : seules les lignes avec `userId=A` sont retournées.

- [ ] U2 — statut clôturé : utilise `finalStatus` si la séance est CLOSED.
  - Préparer : une ligne avec status LATE, finalStatus PRESENT.
  - Agir : construire la vue historique.
  - Vérifier : finalStatus PRESENT est affiché comme résultat final.

- [ ] U3 — séance ouverte : finalStatus reste null et l'état est « En cours ».
  - Préparer : séance OPEN avec signedAt ou sans signature, finalStatus null.
  - Agir : construire la vue historique.
  - Vérifier : finalStatus null, état « En cours ».

- [ ] U4 — heure serveur : signedAt est conservée sans recalcul métier côté front.
  - Préparer : une chaîne ISO avec offset explicite.
  - Agir : formater avec Europe/Paris dans le front utilitaire.
  - Vérifier : heure cohérente, aucun décallage inventé.

- [ ] U5 — ordre : trie les séances les plus récentes en premier.
  - Préparer : trois séances avec startsAt différentes.
  - Agir : construire l'historique.
  - Vérifier : ordre décroissant par startsAt.

## Tests fonctionnels

- [ ] F1 — apprenant connecté : GET /api/me/emargements renvoie uniquement ses lignes.
  - Préparer : deux apprenants avec plusieurs émargements.
  - Agir : loginAs apprenant A puis appeler la route avec un userId=B en query.
  - Vérifier : 200, uniquement les lignes A, B absent.

- [ ] F2 — historique vide renvoie 200 avec history=[].
  - Préparer : apprenant sans Emargement.
  - Agir : appeler la route.
  - Vérifier : 200, liste vide.

- [ ] F3 — paramètre userId ignoré même avec un autre apprenant valide.
  - Préparer : apprenant A, apprenant B avec émargement.
  - Agir : appeler `/api/me/emargements?userId=B.id`.
  - Vérifier : résultat A uniquement.

- [ ] F4 — formateur/admin refusés sur la route apprenant.
  - Préparer : compte formateur et admin.
  - Agir : GET route.
  - Vérifier : 403 avec message Accès refusé.

- [ ] F5 — visiteur reçoit 401.
  - Préparer : aucune session.
  - Agir : GET route.
  - Vérifier : 401 JSON.

- [ ] F6 — séance clôturée expose finalStatus et pas une valeur de remplacement.
  - Préparer : émargement status LATE, finalStatus ABSENT.
  - Agir : appeler la route.
  - Vérifier : status LATE et finalStatus ABSENT distincts.

- [ ] F7 — séance ouverte expose finalStatus null et signedAt si signé.
  - Préparer : émargement OPEN signé.
  - Agir : appeler la route.
  - Vérifier : finalStatus null, signedAt serveur présent.

- [ ] F8 — aucune donnée sensible ni autre étudiant dans la réponse.
  - Préparer : émargement avec signature, IP, userAgent.
  - Agir : appeler la route.
  - Vérifier : aucune clé signature, ipAddress, userAgent, student, passwordHash.

## Tests front

- [ ] T1 — liste chargement puis cartes mobiles.
  - Préparer : mock /api/me/emargements avec deux lignes.
  - Agir : ouvrir /apprenant/historique.
  - Vérifier : chargement visible puis séances/titres/date.

- [ ] T2 — erreur réseau avec Réessayer puis succès.
  - Préparer : premier fetch réseau en échec, second succès.
  - Agir : ouvrir puis cliquer Réessayer.
  - Vérifier : message français puis historique.

- [ ] T3 — affiche finalStatus, En cours, signedAt et statut d'appel distinct.
  - Préparer : trois lignes CLOSED/OPEN/PLANNED.
  - Agir : ouvrir la page.
  - Vérifier : final status sur clôturée, En cours sans finalStatus, heure formatée Europe/Paris.

- [ ] T4 — historique vide.
  - Préparer : history=[].
  - Agir : ouvrir la page.
  - Vérifier : message Aucun historique.

- [ ] T5 — sécurité front centralisé et aucun HTML dangereux.
  - Préparer : fichiers du ticket.
  - Agir : greps/lint/build.
  - Vérifier : aucun fetch hors client, aucun dangerouslySetInnerHTML, aucune URL localhost.

## Hors périmètre

- Historique global admin/formateur : ESIGN-13.
- Export PDF : ESIGN-15.
- Statistiques avancées calculées serveur.
- Modification des statuts par l'apprenant.
- Signature hors ligne.

## Contrôle final

- Chaque critère d'acceptation est couvert par au moins un test.
- Chaque rôle a au moins un test de droits : visiteur, apprenant, formateur, admin.
- Cas d'erreur pour utilisateur différent, données vides, réseau indisponible, données sensibles.

Nombre prévu : 5 tests unitaires, 8 tests fonctionnels, 5 tests front.
