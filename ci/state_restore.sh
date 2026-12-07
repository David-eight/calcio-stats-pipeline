#!/bin/bash
# Ripristina lo stato tra un giro e l'altro:
#  1) archivio grande (cache FotMob, storico, partite, output) dall'ultimo asset della release "state-cache"
#  2) sopra, i file critici (registro crediti Odds API, previsioni corner congelate) dal branch "state" (più recenti per costruzione)
set -euo pipefail
REPO=${GITHUB_REPOSITORY:-David-eight/calcio-stats-pipeline}
A=$(gh api repos/$REPO/releases/tags/state-cache --jq '[.assets[]|select(.name|test("^state-.*\\.tar\\.gz$"))]|sort_by(.created_at)|last|.name')
[ -n "$A" ] && [ "$A" != null ] || { echo "STATE_RESTORE_FAILED: nessun archivio di stato"; exit 1; }
echo "archivio di stato: $A"
gh release download state-cache -R $REPO -p "$A" -O /tmp/state.tar.gz --clobber
tar -xzf /tmp/state.tar.gz && rm -f /tmp/state.tar.gz
git fetch -q origin state:refs/remotes/origin/state
git archive refs/remotes/origin/state critical | tar -xf - -C /tmp && cp -a /tmp/critical/. ./ && rm -rf /tmp/critical
echo "STATE_RESTORED $(du -sh data | cut -f1) · crediti: $(tail -1 data/odds/odds_api_log.jsonl | cut -c1-160)"
