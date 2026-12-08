#!/bin/bash
# Dopo un aggiornamento riuscito: scrive la fascia "AAAA-MM-GG FF" (output "slot" del job gate) in
# slots/last_slot.txt sul branch "state". Fuori da critical/, che ci/state_save.sh ricrea da zero a ogni giro.
# Non retrocede mai il marcatore (se sul branch c'è già una fascia più recente, non lo tocca).
# Uso: slot_mark.sh "AAAA-MM-GG FF"
set -euo pipefail
SLOT=$(printf '%s' "${1:-}" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')
[[ "$SLOT" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}\ (03|18|23)$ ]] || { echo "SLOT_MARK_SKIPPED: fascia non valida '$SLOT'"; exit 0; }
git fetch -q origin +refs/heads/state:refs/remotes/origin/state
LAST=$(git show refs/remotes/origin/state:slots/last_slot.txt 2>/dev/null | head -1 | tr -d '\r' | sed 's/[[:space:]]*$//' || true)
key() { printf '%s' "$1" | tr -cd '0-9'; }
if [ -n "$LAST" ] && [[ "$(key "$LAST")" =~ ^[0-9]{10}$ ]] && [ "$(key "$LAST")" -ge "$(key "$SLOT")" ]; then
  echo "SLOT_MARK_UNCHANGED: sul branch state c'è già '$LAST' (questa fascia '$SLOT')"; exit 0
fi
W=$(mktemp -d); git worktree add -q --detach "$W" refs/remotes/origin/state
mkdir -p "$W/slots"; printf '%s\n' "$SLOT" > "$W/slots/last_slot.txt"
(cd "$W" && git add slots/last_slot.txt && git -c user.name="Calcio Stats bot" -c user.email="bot@localhost" commit -qm "fascia aggiornata $SLOT" && git push -q origin HEAD:state)
git worktree remove --force "$W"
echo "SLOT_MARKED $SLOT"
