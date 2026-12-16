/*
|--------------------------------------------------------------------------
| Routes : emploi du temps du formateur
|--------------------------------------------------------------------------
|
| Propriétaire : zone B (plan.md, section 3.1). Fichier déjà importé par start/routes.ts.
|
| Modèle à suivre :
|
|   router
|     .group(() => {
|       // routes /planning/seances...
|     })
|     .prefix('/api')
|     .use(middleware.auth())
|
| - `middleware.auth()` (import { middleware } from '#start/kernel') est obligatoire :
|   il refuse aussi un compte désactivé pendant sa session.
| - Droits : `bouncer.authorize(...)` avec SeancePolicy.view (formateur de la séance, admin).
| - L'utilisateur vient toujours de `auth.user`, jamais du corps de la requête.
| - Réponses : `user.toApiJson()`, `emargement.toApiJson()`, jamais un modèle brut
|   (il contiendrait la signature, l'IP ou le user agent).
|
*/

export {}
