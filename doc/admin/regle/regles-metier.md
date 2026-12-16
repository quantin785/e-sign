# Règles métier : administrateur (`ADMIN`)

Ces règles s'appliquent à tout utilisateur de rôle `ADMIN`. Elles sont vérifiées **côté serveur** (API, policies Bouncer) : masquer un bouton dans l'interface ne suffit jamais.

## R1. Il a accès à toutes les fonctionnalités

L'admin peut utiliser toutes les fonctionnalités de l'application, y compris celles des formateurs, sur toutes les séances.

- Ce n'est pas une exception aux règles de traçabilité : toute action de l'admin est enregistrée à son nom (`auth.user`), comme pour les autres rôles.
- Seuls les comptes de rôle `ADMIN` ont ces droits ; un rôle ne s'attribue jamais depuis la requête de l'utilisateur lui-même.

## R2. Il gère les comptes, les classes et les inscriptions

- Il crée, modifie et désactive les comptes (`is_active = false`) : un compte n'est jamais supprimé, pour garder l'historique des présences.
- Il crée et archive les classes (`is_archived`).
- Il inscrit un apprenant dans une classe et met fin à son inscription (`LEFT` ou `DONE`, avec `left_at`). Un apprenant n'est inscrit qu'une fois par classe (`UNIQUE(user_id, classroom_id)`).

## R3. Il crée les séances et gère le planning

Seul l'admin crée, modifie et supprime les séances (classe, formateur, horaires, salle). À la création et à la modification, le serveur vérifie que :

- le formateur choisi a bien le rôle `FORMATEUR` et un compte actif ;
- la classe existe et n'est pas archivée ;
- l'heure de fin est après l'heure de début ;
- le formateur n'a pas déjà une séance qui **chevauche** ces horaires.

Une séance déjà ouverte ou clôturée ne peut plus être supprimée, pour ne pas perdre les émargements.

## R4. Il consulte l'historique de tous

L'admin consulte l'historique complet :

- des **apprenants** : présences, retards, absences et signatures de chaque apprenant ;
- du **planning** : toutes les séances, passées et à venir ;
- des **formateurs** : les séances qu'ils ont animées et leurs actions (appels, corrections, présences manuelles).

## R5. Il consulte les signatures par formateur, classe et séance

L'admin navigue dans les signatures en trois niveaux :

1. il choisit un **formateur** ;
2. il voit les **classes** de ce formateur ;
3. il choisit une classe et voit ses **séances**, puis les **signatures** de chaque séance (statut, heure, méthode QR ou manuelle, motif éventuel).

## R6. Il est le seul à modifier une séance clôturée

Après la clôture, seul l'admin peut encore corriger un émargement.

- Le **motif est obligatoire**.
- La correction est tracée : qui, quand, l'ancien statut et le nouveau.

## Rappel : règles liées, définies dans `AGENTS.md`

- Le `user_id` d'une action vient toujours de la session (`auth.user`), jamais de la requête.
- Un formateur ne peut pas avoir deux séances qui se chevauchent.
- Les données sont personnelles : hébergement en Europe et accès limité à ce qui est nécessaire (RGPD).
