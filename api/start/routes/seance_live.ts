/*
|--------------------------------------------------------------------------
| Routes : séance en direct (appel, QR, corrections, clôture)
|--------------------------------------------------------------------------
|
| Propriétaire : zone A (plan.md, section 3.1). Fichier déjà importé par start/routes.ts.
|
| Modèle à suivre :
|
|   router
|     .group(() => {
|       // routes /seances/:id/..., /emargements/:id/status
|     })
|     .prefix('/api')
|     .use(middleware.auth())
|
| - `middleware.auth()` (import { middleware } from '#start/kernel') est obligatoire :
|   il refuse aussi un compte désactivé pendant sa session.
| - Droits : `bouncer.authorize(...)` avec SeancePolicy.act (formateur de la séance en cours, admin).
| - L'utilisateur vient toujours de `auth.user`, jamais du corps de la requête.
| - Réponses : `user.toApiJson()`, `emargement.toApiJson()`, jamais un modèle brut
|   (il contiendrait la signature, l'IP ou le user agent).
|
*/

export {}
