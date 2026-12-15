### INFO PRATIQUE

# Bilan des coûts — Application d'émargement

Stack : React (front), AdonisJS (back), PostgreSQL, Docker, nginx.


## Coûts fixes

| Poste | Coût |
|---|---|
| Licences (React, AdonisJS, PostgreSQL, Docker, nginx) | 0 € |
| Génération du QR (`qrcode.react`, module `crypto` de Node) | 0 € |
| HTTPS (Let's Encrypt) | 0 € |
| Nom de domaine | environ 10 €/an (non vérifié) |

## Développement (estimation, 1 développeur)

| Lot | Jours |
|---|---|
| Conception, modèle de données, migrations, Docker | 3 |
| Authentification, rôles, policies | 3 |
| Admin (utilisateurs, classes, inscriptions, import CSV, séances avec récurrence et chevauchement, historique) | 8 à 10 |
| Formateur (planning, appel, QR rotatif, signatures en direct, corrections tracées, clôture) | 8 à 10 |
| Apprenant (connexion, scan, signature, historique) | 5 |
| Tests, recette, déploiement | 5 |
| **Total** | **32 à 36 jours** |

- Réalisé par toi-même : 0 € (hors temps passé).
- En freelance (350 à 500 €/jour) : environ 11 000 à 18 000 €.

## Hébergement

| Scénario | Coût | Remarque |
|---|---|---|
| Gratuit (Vercel/Netlify + Render + base gratuite à part) | 0 € | Service qui s'endort après 15 min (environ 1 min de redémarrage), base Render expirant à 30 jours : réservé à une démo |
| Railway | environ 1 $/mois après le premier mois | Pause quand le crédit est épuisé |
| VPS-1 OVHcloud (2 vCores, 4 Go RAM, 40 Go) | 3,81 € HT/mois, environ 46 €/an | Utilise le `docker-compose.yml` tel quel, fiable |
| VPS-2 OVHcloud (4 vCores, 8 Go RAM, 75 Go) | 7,21 € HT/mois, environ 87 €/an | Plus de marge si beaucoup d'utilisateurs |

## Total

- **Démo ou projet de formation** : 0 €, hors temps personnel.
- **Production** : environ 55 à 100 €/an (VPS + domaine), plus le développement.

## Sources

- OVHcloud, offres VPS : https://www.ovhcloud.com/fr/vps/
- Render, plateformes avec offre gratuite en 2026 (article publié par Render, à vérifier dans la doc de chaque offre) : https://render.com/articles/platforms-with-a-real-free-tier-for-developers-in-2026.md

Les prix d'hébergement peuvent changer. Le temps de développement est une estimation.