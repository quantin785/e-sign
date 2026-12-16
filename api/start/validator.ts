/*
|--------------------------------------------------------------------------
| Validator file
|--------------------------------------------------------------------------
|
| Configuration globale de VineJS :
| - messages d'erreur en français (le champ concerné est renvoyé à part, dans `field`) ;
| - les dates validées deviennent des DateTime Luxon, prêtes pour Lucid.
|
*/

import { DateTime } from 'luxon'
import vine, { SimpleMessagesProvider, VineDate } from '@vinejs/vine'

declare module '@vinejs/vine/types' {
  interface VineGlobalTransforms {
    date: DateTime
  }
}

VineDate.transform((value) => DateTime.fromJSDate(value))

vine.messagesProvider = new SimpleMessagesProvider({
  required: 'Ce champ est obligatoire.',
  string: 'Ce champ doit être un texte.',
  email: "L'adresse e-mail n'est pas valide.",
  number: 'Ce champ doit être un nombre.',
  boolean: 'Ce champ doit valoir vrai ou faux.',
  date: "Cette date n'est pas valide.",
  enum: "Cette valeur n'est pas autorisée.",
  in: "Cette valeur n'est pas autorisée.",
  minLength: 'Ce champ doit contenir au moins {{ min }} caractères.',
  maxLength: 'Ce champ doit contenir au plus {{ max }} caractères.',
  min: 'Ce champ doit valoir au moins {{ min }}.',
  max: 'Ce champ doit valoir au plus {{ max }}.',
  array: 'Ce champ doit être une liste.',
  object: 'Ce champ doit être un objet.',
  regex: "Le format de ce champ n'est pas valide.",
})
