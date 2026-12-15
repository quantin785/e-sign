---
name: code-simple-documente
description: Règles pour écrire du code simple, bien structuré, bien réparti et documenté sans surcharge, compréhensible par un développeur débutant. À utiliser avant d'écrire, de modifier ou de relire du code dans le projet e-sign (features, fix, tests).
---

# Code simple et documenté

Objectif : n'importe quel membre de l'équipe, **y compris un débutant**, doit comprendre un fichier en le lisant une fois de haut en bas, sans avoir à ouvrir cinq autres fichiers.

Le code le plus simple qui répond au besoin est le bon code. On n'ajoute pas d'abstraction « au cas où ».

## 1. Structure et répartition

- **Une responsabilité par fichier.** Un contrôleur reçoit la requête et renvoie la réponse ; il ne contient pas la logique métier.
- **Respecter les dossiers du framework (AdonisJS, dans `api/`) :**
  - `app/controllers/` : lit la requête, appelle un service, renvoie la réponse JSON. Court.
  - `app/services/` : la logique métier (règles d'émargement, vérifications). C'est là qu'on teste le plus.
  - `app/validators/` : la validation des entrées (VineJS).
  - `app/policies/` : qui a le droit de faire quoi (Bouncer).
  - `app/models/` : les modèles Lucid et leurs relations, sans logique métier lourde.
- **Côté front (`front/`, React + Vite) :** `src/pages/` et `src/components/` pour l'interface, `src/api/` pour les appels HTTP (aucun `fetch` éparpillé dans les composants, aucune règle métier côté front).
- **Fonctions courtes** : idéalement moins de 30 lignes. Si une fonction fait « A puis B puis C », découper en trois fonctions bien nommées.
- **Pas plus de 2 niveaux d'imbrication** (`if` dans `if`). Utiliser les retours anticipés :

```ts
// À éviter
if (seance) {
  if (seance.status === 'OPEN') {
    // ...
  }
}

// Préférer
if (!seance) throw new SeanceNotFoundException()
if (seance.status !== 'OPEN') throw new SeanceClosedException()
// ...
```

## 2. Nommage

- **Des noms qui disent ce que fait le code**, en entier : `isMarkedPresent`, `closeSeance`, `findActiveEnrollment`. Pas de `tmp`, `data2`, `fn`, `x`.
- Booléens : `is…`, `has…`, `can…` (`isExpired`, `hasSigned`, `canCreateQr`).
- Fonctions : un verbe (`signAttendance`, `validateRollCall`).
- Une seule langue pour le code (anglais pour les noms de variables et de fonctions), le français est réservé aux commentaires, messages utilisateur et documentation.
- Pas d'abréviations obscures. `enrollment` plutôt que `enr`.

## 3. Documentation : utile, pas bavarde

**Documenter le POURQUOI, pas le QUOI.** Le code dit déjà ce qu'il fait.

- **Un commentaire JSDoc court** sur chaque fonction exportée, chaque service et chaque méthode publique : une phrase sur ce qu'elle fait, ses paramètres non évidents, ce qu'elle renvoie ou lève.

```ts
/**
 * Enregistre la signature d'un apprenant pour une séance.
 * L'apprenant doit avoir été marqué présent ou en retard lors de l'appel.
 *
 * @throws NotMarkedPresentException si l'apprenant a été marqué absent
 */
async signAttendance(user: User, seance: Seance) { ... }
```

- **Un commentaire dans le corps uniquement pour une règle métier ou un choix non évident :**

```ts
// On accepte aussi le code précédent : l'élève a pu scanner juste avant la rotation (30 s).
const isValid = code === current || code === previous
```

- **À ne pas faire :**
  - commenter chaque ligne (`// on incrémente i`) ;
  - laisser du code commenté « au cas où » (git garde l'historique) ;
  - écrire des pavés de commentaires qui répètent le code ;
  - laisser des `console.log` de debug.

## 4. Simplicité

- **Pas d'abstraction prématurée** : pas d'interface, de classe abstraite ou de « factory » tant qu'il n'y a pas au moins deux usages réels.
- **Pas d'astuce** : préférer 3 lignes lisibles à 1 ligne « maline ».
- **Pas de valeurs magiques** : `const QR_ROTATION_SECONDS = 30` plutôt que `30` au milieu du code.
- **Réutiliser ce que le framework fournit** (validation VineJS, policies Bouncer, Lucid) avant d'écrire sa propre solution.
- **Pas de duplication** : si le même bloc apparaît 3 fois, en faire une fonction.

## 5. Règles propres au projet

- Le `user_id` d'une action vient **toujours** de l'utilisateur authentifié par son token (`auth.user`), jamais du corps de la requête.
- Les vérifications de droits passent par une **policy Bouncer**, pas par des `if (user.role === ...)` éparpillés.
- Les règles métier sont dans les **services**, pour être testables sans passer par HTTP.
- Les messages d'erreur affichés à l'utilisateur sont en **français**, courts et factuels.

## 6. Tests lisibles

- Un test = un comportement. Le titre se lit comme une phrase : `test('refuse la signature si l\'apprenant est marqué absent')`.
- Structure **Préparer / Agir / Vérifier**, séparée par une ligne vide.
- Données de test explicites (factories), pas de valeurs mystérieuses.

## Checklist avant de rendre du code

- [ ] Chaque fichier a une seule responsabilité et est rangé au bon endroit.
- [ ] Aucune fonction ne dépasse ~30 lignes ni 2 niveaux d'imbrication.
- [ ] Les noms se comprennent sans commentaire.
- [ ] Chaque fonction exportée a un JSDoc court ; les règles métier non évidentes sont commentées.
- [ ] Pas de code mort, de code commenté ni de `console.log`.
- [ ] Un débutant pourrait expliquer ce fichier après une lecture.
