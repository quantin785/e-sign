# Parcours utilisateur — Côté élève
## Application de signature manuscrite

---

## 0. Chemin original
L'élève scanne un QR valide, qu'il envoie dans l'application où il va se connecter ; il est ensuite redirigé vers la session d'émargement et signe. Une fois fait, il pourra voir l'historique de ses précédentes sessions. 

À partir de là, une première réflexion a eu lieu sur les autres éventualités.

## 1. Analyse des parcours d'erreurs existants

### Parcours 1 — Scan QR → session fermée
`Scan QR → session fermée → message : « La session a expiré »`

### Parcours 2 — Scan QR → QR expiré
`Scan QR → QR expiré → message : « Veuillez rescanner le QR »`

Enfin, on a cherché des éventualités auxquelles nous n'avons pas pensé tout de suite.

## 2. Propositions de parcours complémentaires

### Parcours 3 — Scan QR → QR invalide (mauvais QR)
`Scan QR → QR non reconnu → message : « QR invalide. Vérifiez que vous scannez le QR de votre session. »`


### Parcours 4 — Scan QR → élève non inscrit à la session
`Scan QR → QR valide → élève absent de la liste → message : « Vous n'êtes pas inscrit à cette session. Contactez votre professeur. »`


### Parcours 5 — Scan QR → session déjà signée par cet élève
`Scan QR → QR valide → élève a déjà signé → message : « Vous avez déjà signé cette session. »` (avec l'heure de signature)


### Parcours 6 — Scan QR → session pas encore ouverte
`Scan QR → QR valide → session pas encore active → message : « La session n'est pas encore ouverte. Réessayez à l'heure indiquée. »`


### Parcours 7 — Scan QR → hors créneau horaire
`Scan QR → QR valide → hors créneau horaire → message : « La signature est ouverte de HH:MM à HH:MM. »`


### Parcours 8 — Scan QR → connexion requise
`Scan QR → élève non connecté → redirection vers l'écran de connexion → retour automatique à la session après connexion`


### Parcours 10 — Scan QR → réseau indisponible
`Scan QR → pas de réseau → message : « Connexion impossible. Vérifiez votre réseau et réessayez. »`



### Parcours 12 — Signature → échec de synchronisation
`Signature tracée → validation → échec réseau → message : « Signature enregistrée localement, en attente de synchronisation »` + bouton « Réessayer »



### Parcours 13 — Signature → plantage / fermeture pendant le tracé
`Tracé en cours → plantage → réouverture → message : « Une signature est en attente. Reprendre / Recommencer ? »`



### Parcours 14 — Signature → tracé vide
`Validation sans tracé → message : « Veuillez signer dans la zone prévue. »`



### Parcours 15 — Signature → double soumission
`Validation → clic multiple → une seule signature enregistrée`


### Parcours 17 — Session fermée pendant la signature
`Signature en cours → professeur ferme la session → message : « La session a été clôturée. Votre signature n'a pas été enregistrée. »`


