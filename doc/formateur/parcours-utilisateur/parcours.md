# Parcours utilisateur — Côté formateur
## Application de signature manuscrite

---
## 0. Chemin original

Le formateur se connecte à l'application, puis sélectionne la séance correspondant à son cours. Il procède à l'appel manuel des élèves, en indiquant présents et absents, puis valide l'appel. Une fois cette étape terminée, il diffuse le QR code de la session, que les élèves scannent pour accéder à la feuille d'émargement et signer. À la fin de la séance, le formateur clôture la session et consulte le récapitulatif des signatures.

Cette fois chaque etape à été décortiquer

## 2. Propositions de parcours par étape

### 2.1 Connexion

#### Parcours 1a — Connexion réussie
`Identifiants → authentification → tableau de bord`


#### Parcours 1b — Échec de connexion
`Mauvais identifiants → message : « Identifiants incorrects. » → bouton « Réessayer » / « Mot de passe oublié »`

#### Parcours 1c — Session expirée
`Token expiré → redirection vers la page de connexion → retour automatique au tableau de bord après reconnexion`

#### Parcours 1d — Premier accès
`Compte créé par l'établissement → première connexion → changement de mot de passe obligatoire`

---

### 2.2 Sélection de la séance

#### Parcours 2a — Séance existante
`Liste des séances → choix (la seance la plus proche) → détail de la séance (groupe, horaire, salle, liste d'élèves)`


#### Parcours 2b — Aucune séance
`Message : « Aucune séance planifiée. » + bouton « Créer une séance »`

#### Parcours 2c — Séance passée / à venir
`Filtres (aujourd'hui / à venir / passées) → sélection de la bonne séance`

#### Parcours 2d — Séance déjà clôturée
`Affichage en lecture seule, pas de bouton « Ouvrir »`

#### Parcours 2e — Séance en cours
`Reprise possible si le formateur s'est déconnecté en cours de route`

---
 La diffusion du QR est bloquer tant que l'appel n'est pas validé.

### 2.3 Appel manuel & validation

#### Parcours 3a — Appel complet
`Liste des élèves → cocher présent / absent → validation → confirmation`


#### Parcours 3b — Élève non trouvé
`Élève absent de la liste → signalement`


#### Parcours 3d — Modification après validation
`Possibilité de corriger un statut avant diffusion du QR (ou avant clôture)`

---

### 2.4 Diffusion du QR

#### Parcours 4a — Génération du QR
`Bouton « Générer le QR » → affichage plein écran / projection → durée de validité affichée`

#### Parcours 4c — QR régénéré
`Confirmation : « L'ancien QR n'est plus valide. »`


#### Parcours 4d — QR non diffusable
`affichage sur teams ou sur tablette`

#### Parcours 4e — Plusieurs QR (un par groupe)
`Si la séance regroupe plusieurs groupes → générer un QR par groupe`

---
Une clôture accidentelle bloque tous les élèves : double confirmation.

### 2.5 Clôture

#### Parcours 5a — Clôture normale
`Bouton « Clôturer la séance » → confirmation → calcul du statut final → récapitulatif (X signatures sur Y élèves, statut final de chacun)`

#### Parcours 5b — Clôture avec signatures manquantes
`Message : « X élèves marqués présents n'ont pas signé : ils seront comptés absents. » → clôturer quand même / prolonger la session`

#### Parcours 5c — Clôture accidentelle
`Confirmation obligatoire avant clôture`

#### Parcours 5d — Clôture automatique
`À l'heure de fin de séance → clôture automatique (même calcul du statut final) avec notification au formateur`


---

### 2.6 Parcours transverses

#### Parcours 6c — Notifications
`Rappel de séance, alerte « X élèves n'ont pas signé »`

#### Parcours 6d — Gestion des absences
`Élève marqué absent mais qui scanne le QR → message : « Cette élève marqué absent, a signer. »`

#### Parcours 6f — Perte de connexion pendant la séance
`Le QR reste valide, les signatures s'accumulent côté serveur → reprise à la reconnexion`

#### Parcours 6g — Déconnexion involontaire
`Reconnexion → retour automatique sur la séance en cours`

---

### 2.7 Cas limites

#### Parcours 7a — Deux formateurs sur la même séance
`Qui peut clôturer ? Tracer l'auteur de la clôture`


