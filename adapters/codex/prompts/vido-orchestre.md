---
description: "Chef d'orchestre (Claude Code, Antigravity, Codex ou Gemini CLI) qui répartit le travail sur tous les quotas d'IA disponibles (Antigravity, Codex, Gemini CLI, sous-agents Claude). Seulement quand le propriétaire demande d'utiliser des agents, des équipes ou plusieurs IA."
argument-hint: "[arguments]"
---
# orchestre — chef d'orchestre multi-quotas

Jamais par défaut : seulement sur demande du propriétaire. Équipe de dev classique : vido:sous-agents.

## Détection au démarrage
Chercher ce qui est installé (`command -v agy codex gemini claude`) et lire le quota :
- `agy` (Antigravity) : `agy models` (modèles), `agy usage` (quota 5 h et hebdo par groupe). Deux groupes séparés : Gemini [Neon, Carbon, Hydrogen, Orchestrator] et Claude/GPT [Claude Opus, Sonnet].
- `codex` (OpenAI Codex/GPT), `gemini` (Gemini CLI), `claude` (sous-agents via l'outil Agent).
Ne garder que ce qui existe. Chaque groupe de quota = une équipe séparée.


## Selon l'outil hôte (le chef est l'outil dans lequel on est)
- Claude Code : sous-agents via l'outil Agent + `agy`, `codex exec`, `gemini -p` en CLI.
- Antigravity (agy ou IDE) : le chef est l'agent Antigravity ; il délègue à ses propres agents/modèles (Neon, Hydrogen…) et lance `codex exec` / `claude -p` en CLI pour les autres quotas.
- Codex CLI : le chef est Codex ; il délègue via `agy -p`, `gemini -p`, `claude -p` et ses propres sous-tâches.
- Gemini CLI : le chef est Gemini ; il délègue via `agy -p`, `codex exec`, `claude -p`.
- Autre outil (Cursor…) : même principe, déléguer aux CLI présents dans le PATH.
- Règles identiques partout : briefs en fichiers, aucune opération git par les agents, quota lu avant chaque lancement ; ne jamais se déléguer à soi-même le même quota.

## Équité
- Tous les quotas disponibles travaillent en même temps, jamais tout sur un seul.
- Claude décide du nombre d'agents par quota ; un agent par retour du propriétaire quand il en envoie plusieurs.
- Claude pilote, écrit les briefs, vérifie captures et résultats, et prend lui-même les petites tâches.

## Choix du modèle
- Grande tâche (architecture, plusieurs fichiers, bug profond, Blender) : Gemini Neon high (meilleur rapport qualité/coût) ou sous-agent Claude sonnet. Carbon seulement après 2 échecs de Neon ou pour un très long chantier.
- Petite tâche (un module, réglage, lint, relance de tests) : Gemini Hydrogen low/medium ou Claude Sonnet low.
- Opus : décision difficile, dernier recours.
- Effort le plus bas qui suffit ; monter seulement après un échec prouvé.

## Tokens (règle absolue)
- Lire le quota avant chaque lancement. Seuils : grande tâche si le groupe a ≥ 40 % sur 5 h, petite ≥ 15 %.
- Le groupe Claude/GPT d'Antigravity est petit (mesuré : 2 tâches Sonnet medium+high avec captures et Blender = 85 % du quota 5 h) : tâches courtes et bornées seulement.
- Journal de consommation par tâche (tokens, quota avant/après) : `scripts/agent-run.sh` s'en charge.
- Captures JPEG ≤ 480 px, une à la fois. Tests ciblés pendant le travail, vérif complète une seule fois à la fin.
- Quota épuisé : l'agent écrit son avancement dans son rapport et s'arrête ; Claude relance le même brief sur un autre quota avec « reprends ce qui est déjà fait ».
- Si le quota de Claude Code approche la fin : écrire l'état dans `.projetmemory/sessions/` avant.

## Méthode
- Un brief court par tâche, dans un fichier : problème vu par le propriétaire, cause probable, fichiers à soi, fichiers interdits (autre équipe), vérification, rapport ≤ 6 lignes.
- Prompt de l'agent = « Lis et exécute ce brief ». Un fichier commun de règles d'équipe. Dossiers réservés par équipe.
- Aucune opération git par les agents.
- Ne jamais laisser l'appli cassée (le propriétaire teste en direct).
- Claude vérifie lui-même les captures avant de dire « c'est bon ».

## Lancement (en arrière-plan)
- Antigravity : `bash <plugin>/scripts/agent-run.sh <modèle> <brief.md> <petite|grande>` ; commande sous-jacente : `agy -p "<prompt>" --model <slug> --mode auto --output-format json` (jamais `--dangerously-skip-permissions`, refusé par Claude Code).
- Codex : `codex exec "<prompt>"`. Gemini CLI : `gemini -p "<prompt>"`.

## Navigateur
Quand le propriétaire signale un problème, ouvrir l'appli dans un onglet Chrome du groupe Claude pour lire l'état réel avant de rédiger le brief.

Arguments : $ARGUMENTS
