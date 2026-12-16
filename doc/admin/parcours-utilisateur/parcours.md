# Parcours utilisateur — Côté admin
## Application de signature manuscrite

---

## 1. Analyse du parcours existant

### Parcours 1 — Chaîne principale
`Connexion → liste des professeurs (filtre par classe) → profil du professeur → liste de ses séances (filtrables) → sélection d'une séance → liste des signatures`

L'admin a également accès à **la liste des élèves** (liste globale, filtre par classe, fiche élève, élèves d'une séance).



---

## 2. Propositions de parcours complémentaires

### 2.1 Connexion / accès

#### Parcours 1a — Connexion réussie
`Identifiants → authentification → tableau de bord admin`

Parcours nominal.

#### Parcours 1b — Échec de connexion
`Mauvais identifiants → message : « Identifiants incorrects. » → bouton « Réessayer » / « Mot de passe oublié »`

#### Parcours 1c — Session expirée
`Token expiré → redirection vers la page de connexion → retour automatique au contexte (liste ou profil en cours)`

#### Parcours 1d — Droits insuffisants
`Compte non-admin tente d'accéder à la liste des signatures → message : « Accès refusé. »`

---

### 2.2 Recherche du professeur

#### Parcours 2a — Recherche par nom
`Barre de recherche → saisie du nom → résultats filtrés`

#### Parcours 2b — Filtre par classe
`Liste des classes → sélection → tous les formateurs liés à cette classe`

#### Parcours 2c — Filtre par matière / département
`Si les professeurs sont rattachés à une matière`

#### Parcours 2d — Aucun résultat
`Message : « Aucun professeur trouvé. » + bouton « Réinitialiser les filtres »`

#### Parcours 2e — Liste vide
`Aucun professeur enregistré → message dédié`

#### Parcours 2f — Recherche par élève
`Trouver le professeur à partir d'un élève (utile pour vérifier une signature contestée)`

---

### 2.3 Profil du professeur

#### Parcours 3a — Profil complet
`Nom, classes rattachées, matières, liste des séances`

#### Parcours 3b — Professeur sans séance
`Message : « Aucune séance pour ce professeur. »`

#### Parcours 3c — Professeur inactif / archivé
`Séances en lecture seule, pas de modification possible`

#### Parcours 3d — Plusieurs professeurs homonymes
`Affichage de la classe / matière pour désambiguïser`

---

### 2.4 Liste des séances du professeur

#### Parcours 4a — Liste complète
`Toutes les séances, triées par date décroissante`

#### Parcours 4b — Filtre par date
`Aujourd'hui / cette semaine / ce mois / période personnalisée`

#### Parcours 4c — Filtre par classe
`Ne voir que les séances d'une classe donnée`

#### Parcours 4d — Filtre par statut
`Ouverte / clôturée / expirée / en cours`

#### Parcours 4e — Filtre par matière
`Si applicable`

#### Parcours 4f — Aucune séance
`Message : « Aucune séance ne correspond aux filtres. »`

#### Parcours 4g — Séance clôturée
`Consultation en lecture seule, pas de modification`

---

### 2.5 Liste des signatures d'une séance

#### Parcours 5a — Liste complète
`Élèves avec statut de l'appel, statut de signature, horodatage et, après clôture, statut final`

#### Parcours 5b — Élève n'ayant pas signé
`Mis en évidence (icône, couleur) pour repérage rapide`

#### Parcours 5c — Détail d'une signature
`Nom de l'élève, heure de signature, tracé (si consultable), statut`

#### Parcours 5d — Signature contestée
`L'admin peut consulter le tracé pour vérifier`

#### Parcours 5e — Export de la liste
`CSV / PDF / feuille d'émargement signée`

#### Parcours 5f — Aucune signature
`Message : « Aucun élève n'a signé cette séance. »`

#### Parcours 5g — Séance vide
`Aucun élève inscrit → message dédié`

---

### 2.6 Liste des élèves

#### Parcours 6a — Liste globale
`Tous les élèves, triés par nom ou par classe`

#### Parcours 6b — Filtre par classe
`Liste des classes → élèves de la classe sélectionnée`

#### Parcours 6c — Recherche par nom
`Barre de recherche → résultats filtrés`

#### Parcours 6d — Aucun élève
`Message : « Aucun élève enregistré. » + bouton « Réinitialiser »`

#### Parcours 6e — Élève inactif / archivé
`Affichage en lecture seule, pas de modification`

---

### 2.7 Fiche élève

#### Parcours 7a — Fiche complète
`Nom, classe, professeurs rattachés, historique des séances et signatures`

#### Parcours 7b — Historique des signatures
`Liste des séances signées / non signées, avec horodatage`

#### Parcours 7c — Taux de présence / signature
`Statistiques sur une période`

#### Parcours 7d — Élève sans signature
`Message : « Cet élève n'a aucune signature enregistrée. »`

#### Parcours 7e — Élève changé de classe
`L'historique reste rattaché aux séances d'origine`

---

### 2.8 Élèves d'une séance

#### Parcours 8a — Liste des élèves de la séance
`Présents / absents / signataires / non-signataires`

#### Parcours 8b — Mise en évidence des non-signataires
`Icône ou couleur pour repérage rapide`

#### Parcours 8c — Ajout / retrait d'un élève
`Si l'admin doit corriger la liste avant clôture`

#### Parcours 8d — Élève inscrit mais absent
`Statut distinct de « présent non signataire » pendant la séance ; après clôture, les deux ont le statut final Absent, mais le statut de l'appel permet de les distinguer`

---

### 2.9 Liens entre élèves et professeurs

#### Parcours 9a — Professeurs d'un élève
`Depuis la fiche élève, voir les professeurs qui l'ont fait signer`

#### Parcours 9b — Élèves d'un professeur
`Depuis le profil professeur, voir tous les élèves concernés`

#### Parcours 9c — Recherche croisée
`Trouver un élève à partir d'un professeur, ou l'inverse`

---

### 2.10 Parcours transverses

#### Parcours 10a — Recherche globale
`Rechercher par élève, professeur, classe ou date en une seule barre`

#### Parcours 10b — Historique des actions admin
`Qui a consulté quoi, qui a exporté quoi (traçabilité)`

#### Parcours 10c — Export global
`Exporter toutes les signatures d'une période pour archivage`

#### Parcours 10d — Notifications
`Alerte si une séance n'a pas été clôturée, ou si un professeur n'a pas fait l'appel`

#### Parcours 10e — Statistiques
`Taux de signature par classe, par professeur, par période`

#### Parcours 10f — Gestion des droits
`Un admin peut-il voir toutes les classes ou seulement les siennes ?`

---

### 2.11 Cas limites

#### Parcours 11a — Professeur supprimé
`Ses séances passées restent consultables (archivage)`

#### Parcours 11b — Élève changé de classe
`La signature reste rattachée à la séance d'origine, pas à la classe actuelle`

#### Parcours 11c — Séance sans professeur associé
`Cas d'une séance créée par un admin → affichage dédié`

#### Parcours 11d — Accès concurrent
`Deux admins consultent la même séance en même temps → pas de conflit (lecture seule)`

#### Parcours 11e — Séance non clôturée depuis longtemps
`Alerte ou statut « à vérifier »`

---

## 3. Synthèse de la chaîne enrichie
