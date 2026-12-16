# Règles métier : formateur (`FORMATEUR`)

Ces règles s'appliquent à tout utilisateur de rôle `FORMATEUR`. Elles sont vérifiées **côté serveur** (API, policies Bouncer) : masquer un bouton dans l'interface ne suffit jamais.

Dans ce document, la **séance en cours** désigne la séance du formateur dont l'horaire couvre le moment présent, avec une petite marge avant le début (par exemple de 15 minutes avant `starts_at` jusqu'à `ends_at`). C'est la seule séance sur laquelle il peut agir.

## R1. Il n'agit que sur ses propres séances

Le formateur ne peut gérer que les séances dont il est le formateur (`Seance.trainer_id = auth.user.id`). Il ne peut ni consulter le détail, ni faire l'appel, ni afficher le QR, ni corriger, ni clôturer une séance d'un autre formateur.

- L'identité du formateur vient **toujours** de la session (`auth.user`), jamais de la requête.
- Toute action sur la séance d'un autre formateur est refusée (`403`).

## R2. Il ne fait l'appel que sur la séance en cours

Seule la séance en cours est sélectionnable dans son emploi du temps. L'appel est refusé sur une séance passée ou à venir.

## R3. Il n'affiche le QR que sur la séance en cours, après l'appel

- Le QR ne peut être généré que pour la séance en cours.
- Il n'apparaît qu'**après la validation de l'appel**.
- Il n'existe qu'un seul QR par séance ; le code affiché change toutes les 30 secondes.

## R4. Il suit les signatures en direct

Pendant la séance, le formateur voit les signatures arriver en temps réel (Transmit, SSE), sans recharger la page. Il voit aussi les tentatives refusées, par exemple celle d'un apprenant qui n'a pas été marqué présent à l'appel.

- Il ne reçoit que les événements de **ses** séances : l'abonnement au canal est vérifié avec la session.

## R5. Bouton de secours : présence manuelle avec motif obligatoire

Si un apprenant ne peut pas scanner (téléphone déchargé, cassé, oublié…), le formateur peut le marquer présent lui-même.

- Le **motif est obligatoire** (`manual_reason`) ; sans motif, l'action est refusée.
- L'action est tracée : `method = MANUAL`, `entered_by` = le formateur, heure du serveur.
- Elle n'est possible que pour un apprenant inscrit dans la classe de la séance, et seulement tant que la séance n'est pas clôturée.

## R6. Il n'a pas accès aux fonctionnalités admin

Le formateur ne voit pas et ne peut pas utiliser les fonctionnalités réservées à l'admin : gestion des comptes, des classes, des inscriptions, création des séances, historique global et exports.

- Les routes admin refusent le formateur (`403`).
- Le front ne lui affiche que ses propres écrans (`RequireRole`).

## R7. L'appel doit être complet avant d'être validé

- Chaque apprenant inscrit (inscription `ACTIVE`) doit avoir un statut : Présent, Retard, Absent ou Excusé. Tant qu'il en manque un, la validation est refusée.
- L'appel n'est validé **qu'une seule fois** (`roll_call_validated_at`). Ensuite, tout changement de statut est une correction (R9).

## R8. Un apprenant arrive après l'appel

Un apprenant marqué Absent à l'appel ne peut pas signer : son scan est refusé et le formateur en est prévenu. Si l'apprenant est bien arrivé, le formateur le repasse en **Retard** (correction avec motif, R9) ; l'apprenant peut alors scanner et signer.

## R9. Correction de statut : motif obligatoire et traçabilité

- Le formateur ne corrige un statut que sur **ses** séances, et seulement **avant la clôture**.
- Le **motif est obligatoire** ; sans motif, la correction est refusée.
- Chaque correction est tracée : qui l'a faite, quand, l'ancien statut et le nouveau.

## R10. Clôture automatique si le formateur oublie

- Si la séance n'est pas clôturée par le formateur, elle est clôturée automatiquement après `ends_at` plus une marge (par exemple 30 minutes).
- La clôture automatique a les mêmes effets qu'une clôture manuelle : séance verrouillée, QR refusé, calcul du statut final (`final_status`) de chaque apprenant.

## R11. Il ne voit que les apprenants de ses séances

Le formateur ne voit que les apprenants inscrits aux séances qu'il anime, et seulement les données utiles à la séance. Il n'a pas accès à la liste complète des apprenants ni à leur historique global (RGPD).

## R12. Ses séances passées et à venir sont en lecture seule

Le formateur voit toutes ses séances dans son emploi du temps. Seule la séance en cours permet d'agir (R2, R3) ; les séances passées et à venir sont consultables en lecture seule.

## R13. Un compte désactivé ne peut rien faire

Si le compte est désactivé (`is_active = false`), la connexion et toute action sont refusées, même si une session est encore ouverte.

## Rappel : règles liées, définies dans `AGENTS.md`

- Un formateur ne peut pas avoir deux séances qui se chevauchent.
- À la clôture, la séance est verrouillée et le statut final (`final_status`) de chaque apprenant est calculé ; le statut de l'appel (`status`) reste inchangé :

  | Statut à l'appel | A signé ? | Statut final |
  |---|---|---|
  | Présent | oui | Présent |
  | Présent | non | **Absent** |
  | Retard | oui | Retard |
  | Retard | non | **Absent** |
  | Absent | — | Absent |
  | Excusé | — | Excusé |
- Après la clôture, plus aucune modification n'est possible, sauf par un admin.
