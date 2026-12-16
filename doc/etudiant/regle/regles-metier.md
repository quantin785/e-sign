# Règles métier : apprenant (`APPRENANT`)

Ces règles s'appliquent à tout utilisateur de rôle `APPRENANT`. Elles sont vérifiées **côté serveur** (API) : masquer un bouton dans l'interface ne suffit jamais.

## R1. Il ne signe que pour lui-même

L'apprenant ne peut pas signer l'émargement d'un camarade.

- L'identité du signataire vient **toujours** de la session (`auth.user`), jamais du corps ou des paramètres de la requête.
- Un `user_id` envoyé par le client est ignoré.

## R2. Il n'accède qu'aux fonctionnalités de son rôle

L'apprenant ne voit pas et ne peut pas utiliser les fonctionnalités des autres rôles (formateur, admin) : appel, affichage du QR, corrections, clôture, gestion des comptes, classes, séances, exports…

- Les routes formateur et admin refusent l'apprenant (policies Bouncer, réponse `403`).
- Le front ne lui affiche que ses propres écrans (`RequireRole`).

## R3. Il doit être authentifié à chaque scan

Chaque scan du QR exige une session valide.

- Si la session est encore valide, la signature continue directement.
- Sinon, l'apprenant se connecte, puis revient automatiquement sur le scan en cours.

## R4. Il doit être inscrit dans la classe de la séance

Pour signer, l'apprenant doit avoir une inscription **active** (`Enrollment.status = ACTIVE`) dans la `Classroom` de la séance. Une inscription `LEFT` ou `DONE`, ou l'absence d'inscription, entraîne un refus.

## R5. Une seule signature par séance, jamais après la clôture

- Un apprenant signe **une seule fois** par séance (contrainte `UNIQUE(seance_id, user_id)` sur `Emargement`). Un second scan est refusé.
- Une fois la séance clôturée (`status = CLOSED`), plus aucune signature n'est possible.

## R6. Il consulte uniquement son propre historique

L'apprenant voit l'historique de **ses** présences (séances, statut final après clôture, heure de signature). Il ne voit jamais les données des autres apprenants.

## R7. Un compte désactivé ne peut rien faire

Si le compte est désactivé (`is_active = false`), la connexion et la signature sont refusées, même si une session est encore ouverte. C'est le cas d'un apprenant qui a quitté la formation.

## R8. Il ne modifie jamais son propre statut

L'apprenant ne peut pas changer son statut : il ne peut ni annuler sa signature, ni passer de Absent à Présent, ni se déclarer en retard. En cas d'erreur, il s'adresse au formateur, qui corrige le statut avec un motif obligatoire et tracé.

## R9. Le scan est limité contre les abus

Le nombre de tentatives de scan est limité par utilisateur (par exemple 5 par minute, via le Limiter). Cela empêche de tester des codes au hasard ou d'automatiser les essais. Au-delà, la requête est refusée (`429 Too Many Requests`).

## Rappel : règles liées, définies dans `AGENTS.md`

Ces règles complètent les précédentes lors de la signature :

- Le QR doit être valide et non expiré (code courant ou précédent accepté).
- La séance doit être ouverte et son appel validé par le formateur.
- L'apprenant doit avoir été marqué **Présent** ou **Retard** à l'appel ; sinon la signature est refusée et le refus est signalé au formateur.
- L'heure de signature est celle du **serveur**.
