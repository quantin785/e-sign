/*
|--------------------------------------------------------------------------
| Abilities de base (Bouncer)
|--------------------------------------------------------------------------
|
| Droits par rôle, utilisables par nom dans les routes :
| `await bouncer.authorize('isAdmin')` → 403 « Accès refusé. » sinon.
| Un visiteur non connecté n'a aucun droit.
|
*/

import { Bouncer } from '@adonisjs/bouncer'
import type User from '#models/user'

/**
 * Réservé aux administrateurs (rôle ADMIN).
 */
export const isAdmin = Bouncer.ability((user: User) => user.role === 'ADMIN')

/**
 * Réservé aux formateurs (rôle FORMATEUR).
 */
export const isTrainer = Bouncer.ability((user: User) => user.role === 'FORMATEUR')

/**
 * Réservé aux apprenants (rôle APPRENANT).
 */
export const isStudent = Bouncer.ability((user: User) => user.role === 'APPRENANT')
