#!/bin/bash
# Salva lo stato: file critici sul branch "state" (commit normale, storia conservata),
# poi archivio grande come nuovo asset della release "state-cache" (si tengono gli ultimi 2).
set -euo pipefail
REPO=${GITHUB_REPOSITORY:-David-eight/calcio-stats-pipeline}; TAG=${1:-$(date +%Y%m%d-%H%M)}
OKEY="${ODDS_API_KEY:-$([ -s secrets/odds_api_key ] && cat secrets/odds_api_key || true)}"
if [ -n "$OKEY" ] && grep -rqF -- "$OKEY" data webapp/data corner/data; then echo "STATE_SAVE_FAILED: chiave Odds API nei dati"; exit 1; fi
PKEY="${ODDSPAPI_API_KEY:-$([ -s secrets/oddspapi_api_key ] && tr -d '\r\n' < secrets/oddspapi_api_key || true)}"
if [ -n "$PKEY" ] && grep -rqF -- "$PKEY" data webapp/data corner/data; then echo "STATE_SAVE_FAILED: chiave OddsPapi nei dati"; exit 1; fi
# 1) critici
W=$(mktemp -d); git worktree add -q -B state $W refs/remotes/origin/state 2>/dev/null || { git fetch -q origin state:refs/remotes/origin/state; git worktree add -q -B state $W refs/remotes/origin/state; }
rm -rf $W/critical && mkdir -p $W/critical/data/corners
cp -a data/odds $W/critical/data/ && cp -a data/corner_predictions.jsonl $W/critical/data/ && cp -a data/corners/. $W/critical/data/corners/
(cd $W && git add -A && { git -c user.name="Calcio Stats bot" -c user.email="bot@localhost" commit -qm "stato $TAG" || echo "stato critico invariato"; } && git push -q origin state)
git worktree remove --force $W
# 2) archivio grande
F=state-$TAG.tar.gz
tar -czf /tmp/$F data webapp/data corner/data
gh release upload state-cache /tmp/$F -R $REPO --clobber
rm -f /tmp/$F
gh api repos/$REPO/releases/tags/state-cache --jq '[.assets[]|select(.name|test("^state-.*\\.tar\\.gz$"))]|sort_by(.created_at)|reverse|.[2:]|.[].name' | while read -r old; do gh release delete-asset state-cache "$old" -R $REPO -y; done
echo "STATE_SAVED $F"
