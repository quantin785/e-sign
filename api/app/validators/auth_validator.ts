import vine from '@vinejs/vine'

/**
 * Formulaire de connexion. L'e-mail est comparé sans tenir compte de la casse
 * ni des espaces autour ; le mot de passe est gardé tel quel.
 */
export const loginValidator = vine.create({
  email: vine.string().trim().email().toLowerCase(),
  password: vine.string(),
})
