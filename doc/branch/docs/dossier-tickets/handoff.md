# Handoff : `docs/dossier-tickets`

| | |
|---|---|
| Type | documentation et instructions des agents |
| État | **fusionnée** dans `develop` (PR #14) |

## Ce que la branche apporte

Les comptes rendus du workflow des tickets vont dans **`doc/tickets/<ticket>/`** au lieu de `docs/tickets/`, pour n'avoir qu'un seul dossier de documentation (`doc/`).

Fichiers modifiés :
- `AGENTS.md` (organisation du code, workflow) ;
- `.agents/skills/ticket-workflow/SKILL.md` ;
- les six rôles de `.agents/roles/` et leurs adaptateurs `.claude/agents/`. Le rôle `ticket-planner` cherche aussi les règles métier dans `doc/`.

## Point restant

La convention [`doc/convention/convention-ia-1.md`](../../../convention/convention-ia-1.md), ajoutée ensuite par le coéquipier, parle encore de `docs/tickets/`. À corriger par une petite PR dédiée, avec deux autres écarts :
- elle se dit placée dans `doc/convention-ia.md` ;
- son format de commit (`type(ESIGN-XX)`) diffère de celui d'AGENTS.md (`type(zone)`).
