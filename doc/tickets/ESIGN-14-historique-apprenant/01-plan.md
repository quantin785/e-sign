# ESIGN-14 — Historique de l'apprenant

## Besoin

Afficher à chaque apprenant uniquement ses propres séances avec le statut d’appel/final, l’heure de signature et un état « en cours » tant que la séance n’est pas clôturée. Cette feature couvre l’API `/me/emargements` et la page `/apprenant/historique`.

## Type

Feature verticale : API REST + page React apprenant + tests.

## Questions ouvertes

- Aucune question bloquante selon le plan.
- Hypothèse retenue : les données retournées sont celles des lignes `Emargement` de `auth.user`; il n’y a pas de filtre d’utilisateur dans le front ni dans le corps.
- Hypothèse retenue : pour une séance ouverte/non clôturée, `finalStatus` reste nul et l’écran affiche « En cours ».
- Hypothèse retenue : les statistiques/taux de présence sont calculés côté front à partir de l’historique reçu.

## Règles métier concernées

- R6 apprenant : aucune donnée d’un autre apprenant.
- R1 apprenant : `user_id` issu de la session, jamais du corps ou des paramètres.
- R2 apprenant : la route est réservée aux apprenants.
- R7 : un compte désactivé ne peut rien consulter, même avec une ancienne session.
- Les exports, les historiques globalisés et les autres statuts appartiennent aux autres tickets.

## Critères d’acceptation

- [ ] `GET /api/me/emargements` renvoie uniquement les émargements de `auth.user`.
- [ ] Un apprenant ne peut pas demander l’historique d’un autre avec un paramètre `userId`.
- [ ] Un formateur/admin ne peut pas utiliser la route apprenant (403).
- [ ] Un visiteur reçoit 401.
- [ ] Une séance clôturée utilise `finalStatus`.
- [ ] Une séance ouverte utilise « En cours » tant que `finalStatus` est nul.
- [ ] L’heure affichée utilise `signedAt` formaté en Europe/Paris.
- [ ] Les données sensibles et les autres apprenants ne sont pas exposés.
- [ ] La page affiche chargement, erreur/réessayer, liste vide et historique mobile.
- [ ] Aucun appel API hors `api/client.ts`, aucun HTML dangereux.

## Fichiers impactés

| Fichier | Action | Rôle |
|---|---|---|
| `api/start/routes/student.ts` | modifier | route historique apprenant |
| `api/app/controllers/student_history_controller.ts` | créer | GET propre à l'apprenant |
| `api/app/services/student_history_service.ts` | créer | requête filtrée par auth.user |
| `api/tests/unit/student/student_history_service.spec.ts` | créer | tests de filtrage et statuts |
| `api/tests/functional/student/student_history.spec.ts` | créer | tests route/droits/données |
| `front/src/api/student.ts` | créer/modifier | appel historique |
| `front/src/pages/apprenant/historique/HistoryPage.tsx` | créer | écran historique |
| `front/src/pages/apprenant/historique/HistoryPage.test.tsx` | créer | tests front |
| `front/src/routes/student.tsx` | modifier | ajouter `/apprenant/historique` |
| `front/src/index.css` | modifier | styles mobile historique |

## Modèle de données

Aucun changement de modèle ni migration. Utilise `Emargement`, `Seance`, `Classroom` et `User` existants.

## Contrat propre ESIGN-14

Réponse :

```ts
{
  history: {
    emargementId: number
    seance: { id: number; title: string; startsAt: string; endsAt: string; status: 'PLANNED' | 'OPEN' | 'CLOSED' }
    status: 'PRESENT' | 'LATE' | 'ABSENT' | 'EXCUSED'
    finalStatus: 'PRESENT' | 'LATE' | 'ABSENT' | 'EXCUSED' | null
    signedAt: string | null
  }[]
}
```

## Étapes

1. Ajouter les tests unitaires, fonctionnels et front rouges.
2. Implémenter `StudentHistoryService` filtré sur `auth.user.id`.
3. Ajouter un contrôleur court et la route authentifiée dans `start/routes/student.ts` avec `isStudent`.
4. Ajouter `getStudentHistory` dans le domaine front étudiant.
5. Remplacer la page placeholder `/apprenant/historique` par l'écran mobile.
6. Exécuter les suites disponibles, QA puis review.

## Risques et points d’attention

- Ne jamais accepter `userId` du body/query comme identifiant historique.
- Ne jamais renvoyer `student` complet ni les données personnelles du tracé.
- Ne pas afficher `status` comme `finalStatus` après clôture.
- Trier les séances les plus récentes en premier.
- Une séance sans émargement n’est pas dans cet historique, car il suit les lignes de présence de l’apprenant.
