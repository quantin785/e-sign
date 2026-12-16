# Handoff : `docs/statut-final-cloture`

| | |
|---|---|
| Type | documentation |
| État | **fusionnée** dans `develop` (PR #12) |

## Ce que la branche apporte

Un **second statut** sur chaque ligne d'émargement, pour séparer ce qui a été dit à l'appel de ce qui est retenu après la clôture :

- `status` (PRESENT, LATE, ABSENT, EXCUSED) : fixé par l'appel, **jamais modifié** par la clôture ;
- `final_status` (mêmes valeurs, nullable) : vide tant que la séance est ouverte, **calculé à la clôture** (manuelle ou automatique).

| Statut à l'appel | A signé ? | Statut final |
|---|---|---|
| Présent | oui | Présent |
| Présent | non | **Absent** |
| Retard | oui | Retard |
| Retard | non | **Absent** |
| Absent | — | Absent |
| Excusé | — | Excusé |

Règles associées :
- l'historique de l'apprenant et les exports utilisent `final_status` ;
- après la clôture, seul l'admin corrige, et il corrige `final_status`, avec un motif obligatoire.

## Fichiers modifiés

- `AGENTS.md` : modèle de données (`final_status`), étape 7 du parcours, règles métier.
- `doc/formateur/regle/regles-metier.md` : tableau ci-dessus, R10 (clôture automatique).
- `doc/formateur/parcours-utilisateur/parcours.md` : récapitulatif et avertissement de clôture (5a, 5b, 5d).
- `doc/admin/parcours-utilisateur/parcours.md` : liste des signatures (5a), élève inscrit mais absent (8d).
- `doc/etudiant/regle/regles-metier.md` : historique (R6).

## Suite

Le champ fait partie du schéma initial créé par ESIGN-01 : aucune migration à part.
