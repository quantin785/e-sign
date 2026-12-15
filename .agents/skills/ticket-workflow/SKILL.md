---
name: ticket-workflow
description: Enchaîne le workflow complet d'un ticket e-sign avec ses six rôles dédiés : planification, énoncé des tests, code des tests, développement, QA puis review, avec retours en boucle. À utiliser quand un nouveau ticket (feature ou fix) est annoncé, ou via /ticket-workflow <description du ticket> dans les outils qui exposent les skills en commande.
---

# Workflow d'un ticket

Ce workflow enchaîne six rôles, définis dans `.agents/roles/<role>.md`. Chaque rôle écrit son résultat dans `docs/tickets/<ticket>/`, ce qui sert de passage de relais au suivant et de trace pour l'équipe.

## Exécuter un rôle

Dans la suite, « lancer `<role>` » veut dire :

- **Si ton outil sait déléguer à des sous-agents** (ex. Claude Code, avec les agents de `.claude/agents/`) : délègue l'étape à un sous-agent de ce nom, ou à défaut à un sous-agent générique à qui tu demandes de lire et suivre `.agents/roles/<role>.md`. Donne-lui l'identifiant du ticket et le contexte utile.
- **Sinon** : lis `.agents/roles/<role>.md` et joue ce rôle toi-même, puis passe au suivant. Respecte strictement ses limites (ex. le planificateur et le QA ne modifient pas le code, le développeur ne modifie pas les tests).

Dans les deux cas, les fichiers de `docs/tickets/<ticket>/` restent le seul passage de relais entre les étapes.

```
1. ticket-planner     → 01-plan.md
2. test-designer      → 02-tests.md
3. test-developer     → tests (rouges)
4. feature-developer  → code (tests verts)
5. qa-tester          → 05-qa.md      ── ❌ → retour à 4
6. code-reviewer      → 06-review.md  ── 🔁 → retour à 4
```

## Déroulé

0. **Nommer le ticket** : déduis un identifiant court en kebab-case à partir de la demande (ex. `ESIGN-12-validation-appel`) et annonce-le.

1. **Planifier** : lance `ticket-planner` avec le texte complet du ticket.
   - Si le plan contient des **questions ouvertes**, présente-les à l'utilisateur et **attends sa réponse** avant de continuer. Mets ensuite le plan à jour.
   - Montre un résumé du plan et demande une validation rapide avant la suite.

2. **Énoncé des tests** : lance `test-designer` sur ce ticket. Résume le nombre de tests par niveau et signale tout critère non couvert.

3. **Code des tests** : lance `test-developer`. Vérifie qu'ils échouent pour la bonne raison (feature absente), pas à cause d'une erreur dans les tests.

4. **Développement** : lance `feature-developer`. Il doit finir avec toute la suite de tests au vert.

5. **QA** : lance `qa-tester`.
   - Verdict ❌ : relance `feature-developer` avec les anomalies de `05-qa.md`, puis refais la QA.

6. **Review** : lance `code-reviewer`.
   - Verdict 🔁 : relance `feature-developer` avec les points bloquants de `06-review.md`, puis refais QA et review.

**Limite de boucle** : au bout de 3 allers-retours sur une même étape, arrête-toi et présente le blocage à l'utilisateur au lieu de continuer.

## Fin

Présente un récapitulatif court :
- fichiers créés ou modifiés ;
- nombre de tests ajoutés et résultat de la suite ;
- verdicts QA et review ;
- les décisions prises en cours de route (hypothèses, écarts au plan).

Ne fais **ni commit ni push** sans que l'utilisateur le demande. Propose un message de commit au format `feat(<zone>): <résumé>` ou `fix(<zone>): <résumé>`.

## Raccourcis

L'utilisateur peut demander une seule étape (« planifie ce ticket », « fais juste la review ») : lance alors uniquement le rôle concerné.
