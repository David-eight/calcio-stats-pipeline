#!/bin/bash
# Job "gate" del workflow update.yml: decide se un giro programmato deve fare l'aggiornamento.
# Fasce (ora di Roma): 03, 18, 23. Un giro programmato appartiene alla fascia più recente rispetto all'ora di Roma
# in cui parte davvero (GitHub può ritardare i cron di ore): ore 03–17 → 03 di oggi, 18–22 → 18 di oggi,
# 23 → 23 di oggi, 00–02 → 23 del giorno prima. Si salta solo se quella fascia risulta già aggiornata
# nel marcatore slots/last_slot.txt del branch "state". L'avvio manuale (workflow_dispatch) parte sempre.
# Uso: slot_gate.sh   (variabili: EVENT_NAME, STATE_REF=origin/state, NOW opzionale "YYYY-MM-DD HH:MM" ora di Roma per le prove)
# Scrive su stdout righe "chiave=valore": run=0|1, slot="AAAA-MM-GG FF", last="..."
set -uo pipefail
EVENT_NAME=${EVENT_NAME:-schedule}
STATE_REF=${STATE_REF:-origin/state}
NOW=${NOW:-$(TZ=Europe/Rome date '+%F %H:%M')}
DAY=${NOW%% *}; HM=${NOW##* }; H=$((10#${HM%%:*}))
if   [ "$H" -le 2 ];  then SLOT="$(TZ=Europe/Rome date -d "$DAY -1 day" +%F) 23"
elif [ "$H" -le 17 ]; then SLOT="$DAY 03"
elif [ "$H" -le 22 ]; then SLOT="$DAY 18"
else                       SLOT="$DAY 23"
fi
# marcatore: LAST_SLOT se passato (contenuto di slots/last_slot.txt sul branch state), altrimenti dal ref git locale
if [ -z "${LAST_SLOT+x}" ]; then
  LAST_SLOT=""
  if git rev-parse -q --verify "$STATE_REF" >/dev/null; then
    LAST_SLOT=$(git show "$STATE_REF:slots/last_slot.txt" 2>/dev/null || true)
  fi
fi
LAST=$(printf '%s' "$LAST_SLOT" | head -1 | tr -d '\r' | sed 's/[[:space:]]*$//')
# confronto numerico AAAAMMGGFF (slot non riconosciuto = ignorato)
key() { local k; k=$(printf '%s' "$1" | tr -cd '0-9'); [[ "$k" =~ ^[0-9]{10}$ ]] && [[ "${k:8:2}" =~ ^(03|18|23)$ ]] && echo "$k" || echo ""; }
LK=$(key "$LAST"); SK=$(key "$SLOT")
RUN=1; WHY="fascia non ancora aggiornata"
if [ "$EVENT_NAME" != schedule ]; then
  WHY="avvio manuale: parte sempre"
elif [ -n "$LK" ] && [ "$LK" -ge "$SK" ]; then
  RUN=0; WHY="fascia già aggiornata"
fi
echo "Roma $NOW · evento $EVENT_NAME · fascia '$SLOT' · ultimo giro riuscito '${LAST:-nessuno}' · run=$RUN ($WHY)" >&2
echo "run=$RUN"
echo "slot=$SLOT"
echo "last=$LAST"
