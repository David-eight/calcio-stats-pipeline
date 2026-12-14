#!/bin/bash
# Aggiornamento quotidiano: scarica i dati del giorno, ricostruisce dataset, web app e APK.
# Uso: /workspace/football-app/run_update.sh   (log in /workspace/football-app/logs/)
set -e
cd /workspace/football-app
mkdir -p logs; L=logs/update_$(date +%F).log
T0=$(date +%s)
{
  echo "== $(date) fetch"; ./venv/bin/python pipeline/fetch.py
  echo "== $(date) storico"; FA_GAP=0.2 ./venv/bin/python pipeline/fetch_history.py
  echo "== $(date) partite"; ./venv/bin/python pipeline/matches.py
  echo "== $(date) build"; ./venv/bin/python pipeline/build.py
  echo "== $(date) squadre"; ./venv/bin/python pipeline/teams.py
  echo "== $(date) scommesse (modello, quote football-data.co.uk, backtest)"; ./venv/bin/python pipeline/betting.py || echo "betting: errore, mantengo i dati precedenti"
  echo "== $(date) altre competizioni (download: partite ogni giorno, rose e schede giocatore a rotazione settimanale)"; ./venv/bin/python pipeline/extra_fetch.py || echo "extra_fetch: errore, uso le copie precedenti"
  echo "== $(date) altre competizioni (pacchetti, scommesse, forza campionati)"; ./venv/bin/python pipeline/extra.py || echo "extra: errore, mantengo i file precedenti"
  echo "== $(date) mercati combinati (quota 1° tempo, calibrazione combo/multigol, corner-gol)"; ./venv/bin/python pipeline/combo.py || echo "combo: errore, mantengo i dati precedenti"
  echo "== $(date) quote bookmaker (The Odds API: solo competizioni con partite entro 36 h, tetto 20 crediti/giorno, stop sotto 40 rimasti)"; ./venv/bin/python pipeline/odds_api.py || echo "ODDS_API_ERRORE: quote reali non aggiornate (restano le ultime in cache) — vedi data/odds/odds_api_log.jsonl"
  echo "== $(date) fantacalcio (download)"; ./venv/bin/python pipeline/fanta_fetch.py || echo "fanta_fetch: errore, uso l'ultima copia"
  echo "== $(date) fantacalcio (modello)"; ./venv/bin/python pipeline/fanta.py || echo "fanta: errore, mantengo i dati precedenti"
  echo "== $(date) impatto e valore (WAR, on/off, curve d'età)"; ./venv/bin/python pipeline/impact.py || echo "impact: errore, schede senza blocco Impatto e valore"
  echo "== $(date) giocatori simili (vettori di stile per ruolo)"; ./venv/bin/python pipeline/sim.py || echo "sim: errore, mantengo il file precedente"
  echo "== $(date) corner PL (modello Laurens-Pålsson, solo Premier League)"; ./venv/bin/python pipeline/corners.py || echo "corners: errore, mantengo i dati precedenti"
  echo "== $(date) quote corner PL (The Odds API, una volta a giornata se partite entro 36 h)"; ./venv/bin/python pipeline/corners_odds.py || echo "corners_odds: salto o errore — uso la cache se c'è"
  echo "== $(date) verifica corner PL (freeze pre-kickoff + confronti)"; ./venv/bin/python pipeline/corners_verify.py || echo "corners_verify: errore, mantengo verify.js precedente"
  echo "== $(date) ottimizza schedina (dati compatti)"; ./venv/bin/python pipeline/slipopt.py --cal || echo "slipopt: errore, mantengo i dati precedenti"
  echo "== $(date) indice squadre per la ricerca"; node tools/build_search_teams.js || echo "indice ricerca: errore, mantengo il file precedente"
  echo "== $(date) apk"; ./pipeline/make_apk.sh
  echo "== $(date) apk Corner PL"; ./pipeline/make_apk_corner.sh || echo "apk corner: errore"
  ./venv/bin/python pipeline/page_summary.py > data/page_summary.json
  echo "== $(date) pubblicazione"; ./pipeline/publish.sh
  # pulizia cache grezze più vecchie di 3 giorni
  find data/raw -mindepth 1 -maxdepth 1 -type d -mtime +3 -exec rm -rf {} +
  echo "== $(date) FATTO in $(( ($(date +%s)-T0)/60 )) min"
} >> $L 2>&1
tail -3 $L
grep -h "ODDS_API_ERRORE\|odds errore\|riserva mensile" $L | tail -3 || true
