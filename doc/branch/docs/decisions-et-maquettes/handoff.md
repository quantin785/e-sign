# Handoff : `docs/decisions-et-maquettes`

| | |
|---|---|
| Type | documentation, commune aux deux zones |
| État | changements prêts dans le dossier principal (`plan.md`, `maquette/`, `doc/branch/`), **branche à créer, commiter et pousser** |
| À fusionner | avant ou en même temps que les deux socles |

## Ce que la branche apporte

- **`plan.md`, section 5** : les décisions D1 à D6 sont marquées **validées par l'équipe**, et trois décisions s'ajoutent :
  - **D7** : on garde `docker/2img/` ; `api/.dockerignore`, `front/.dockerignore` et le `.gitignore` racine appartiennent à Dev B ;
  - **D8** : Node 24 partout ;
  - **D9** : `QR_EXTEND_MINUTES` ignorée pour l'instant (sens à demander au coéquipier qui l'a ajoutée).
- **`plan.md`, section 3.1** : propriété des fichiers Docker mise à jour selon D7.
- **`plan.md`, section 6** : tableau **maquette → ticket** (quel écran sert à quel ticket).
- **`plan.md`, ESIGN-07** : point d'attention sur le ticket de signature. La déconnexion garde certaines données de session, donc le `signTicket` doit contenir l'id de l'utilisateur et être vérifié contre `auth.user`.
- **`maquette/`** : les 17 maquettes PNG (connexion, apprenant, formateur, admin).
- **`doc/branch/`** : un `handoff.md` par branche de cette première journée, dont celui-ci.

## Pour reprendre

```bash
git checkout -b docs/decisions-et-maquettes
git add plan.md maquette/ doc/branch/
git commit -m "docs: ajoute les décisions D7 à D9, les maquettes et les handoffs"
git push -u origin docs/decisions-et-maquettes
```

La branche ne modifie pas la première ligne du journal de Dev A, pour ne pas entrer en conflit avec ESIGN-01.
