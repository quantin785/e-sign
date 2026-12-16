# e-sign

Application d'émargement : API AdonisJS (`api/`) et front React (`front/`).
Installation et commandes de l'API : [`api/README.md`](api/README.md).

## Comptes de démo

Créés par le seed (`node ace migration:fresh --seed` dans `api/`, environnement de développement uniquement).
Mot de passe de tous les comptes : **`password`**.

| Compte | Rôle | Remarque |
|---|---|---|
| `admin@esign.test` | ADMIN | |
| `formateur1@esign.test` | FORMATEUR (F1) | séance S1 en cours, S3 clôturée hier, S4 demain, S5 dans 7 jours |
| `formateur2@esign.test` | FORMATEUR (F2) | séance S2 en cours (classe C2) |
| `apprenant1@esign.test` à `apprenant6@esign.test` | APPRENANT | inscrits dans la classe C1 |
| `apprenant7@esign.test` | APPRENANT | compte désactivé, sorti de C1 : la connexion est refusée |

Les horaires des séances sont calculés à partir de l'heure du seed : S1 et S2 restent « en cours » environ 2 h. Relancer le seed avant une démo.
