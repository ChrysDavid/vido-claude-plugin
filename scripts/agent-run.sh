#!/usr/bin/env bash
# Lance un agent Antigravity sur un brief si le quota de son groupe le permet, puis note la conso.
# Usage : bash agent-run.sh <modele> <brief.md> <petite|grande> [consigne en plus]
# Seuils (quota 5 h restant) : grande >= 40 %, petite >= 15 %, sinon refus (code 3).
# Lancer depuis la racine du projet. Journal : .projetmemory/quota.md (ou docs/quota.md si pas de .projetmemory).
set -u
model="${1:?modele}"; brief="${2:?brief}"; size="${3:-petite}"; extra="${4:-}"
if [ -d .projetmemory ]; then ledger=".projetmemory/quota.md"; else mkdir -p docs; ledger="docs/quota.md"; fi
logdir=".agent-logs"; mkdir -p "$logdir"
case "$model" in gemini*|*neon*|*carbon*|*hydrogen*|*orchestrator*) pool="Gemini Models";; *) pool="Claude and GPT models";; esac

five_hour() { agy usage 2>/dev/null | grep "^$pool" | grep "Five Hour" | grep -o '[0-9]\+%' | head -1 | tr -d '%'; }
left=$(five_hour); left=${left:-0}
need=15; [ "$size" = "grande" ] && need=40
if [ "$left" -lt "$need" ]; then
  echo "REFUS : $pool à $left % sur 5 h (il faut $need % pour une tâche $size). Choisir un autre groupe."; exit 3
fi
[ -f "$ledger" ] || echo "| date | tâche | modèle | taille | tokens | cache | durée | quota 5 h |
|---|---|---|---|---|---|---|---|" > "$ledger"

tag=$(basename "$brief" .md)
out="$logdir/$tag-$(date +%H%M).json"
agy -p "Lis et exécute le brief $brief (lis aussi le fichier commun de règles d'équipe s'il existe). $extra Travaille jusqu'au bout sans question, aucune opération git. Si le quota s'épuise, écris ton avancement dans le rapport et arrête-toi. Réponds en français, rapport final ≤ 6 lignes." \
  --model "$model" --mode auto --output-format json > "$out" 2>&1
code=$?
tokens=$(grep -o '"total_tokens":[0-9]*' "$out" | tail -1 | cut -d: -f2)
cache=$(grep -o '"cache_read_tokens":[0-9]*' "$out" | tail -1 | cut -d: -f2)
dur=$(grep -o '"duration_seconds":[0-9.]*' "$out" | tail -1 | cut -d: -f2 | cut -d. -f1)
after=$(five_hour)
echo "| $(date +%F' '%H:%M) | $tag | $model | $size | ${tokens:-?} | ${cache:-?} | ${dur:-?} s | $left % → ${after:-?} % |" >> "$ledger"
echo "exit $code ; tokens ${tokens:-?} ; quota $pool : $left % → ${after:-?} %"
tail -c 900 "$out"
