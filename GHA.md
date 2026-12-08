# Aggiornamento su GitHub Actions

Il workflow `.github/workflows/update.yml` esegue `run_update.sh` sui server di GitHub per le fasce **03:17, 18:17 e 23:17 ora di Roma**
(due serie di cron UTC: `17 2,17,22` per l'ora solare, `17 1,16,21` per l'ora legale; GitHub può far partire i cron con ore di ritardo).
Il job `gate` (`ci/slot_gate.sh`) non guarda quale cron è partito né l'ora legale: assegna ogni giro programmato alla **fascia più recente**
rispetto all'ora di Roma in cui parte davvero (ore 03–17 → 03 di oggi, 18–22 → 18 di oggi, 23 → 23 di oggi, 00–02 → 23 del giorno prima)
e lo salta solo se quella fascia risulta già aggiornata nel marcatore **`slots/last_slot.txt` del branch `state`** (fuori da `critical/`,
che `ci/state_save.sh` ricrea da zero). Il marcatore lo scrive `ci/slot_mark.sh` alla fine del job update, solo se la pipeline è riuscita
e non era una prova "Non pubblicare"; non retrocede mai. L'avvio manuale parte sempre. Il gruppo di concorrenza `calcio-stats-update`
mette in fila i giri, così il secondo legge il marcatore scritto dal primo.
Avvio manuale: Actions → "Aggiornamento Calcio Stats" → Run workflow (opzione "Non pubblicare" per una prova).

## Segreti (Settings → Secrets → Actions)
- `ODDS_API_KEY`: chiave The Odds API. Gli script la leggono da questa variabile, sul box dal file `secrets/odds_api_key`. Mai nei file.
- `PAGES_DEPLOY_KEY`: chiave SSH privata; la pubblica è una *deploy key* con scrittura solo sul repo `calcio-stats-data`.
- `ANDROID_DEBUG_KEYSTORE_B64`: keystore debug del box, così gli APK si installano sopra quelli già presenti.

## Stato tra un giro e l'altro
- **Branch `state`**, cartella `critical/`: `data/odds/` (registro crediti `odds_api_log.jsonl`, ledger, cache quote),
  `data/corner_predictions.jsonl` (previsioni congelate, solo aggiunte), `data/corners/`. Commit normali: la storia resta.
- **Release `state-cache`** (prerelease): archivio `state-<data>-<run>.tar.gz` con `data/`, `webapp/data/`, `corner/data/`
  (cache FotMob, storico stagioni — non più riscaricabile perché l'API playerStats risponde 401 —, partite, output). Si tengono gli ultimi 2.
- Ripristino: `ci/state_restore.sh` (archivio, poi i file critici del branch sopra). Salvataggio: `ci/state_save.sh`.

## Crediti Odds API: niente doppia spesa
Il file `data/odds/ODDS_ON_ACTIONS` sul box fa saltare le chiamate a `odds_api.py` e `corners_odds.py` fuori da GitHub Actions
(usano la cache). Le quote le spende solo Actions, che legge il proprio registro ripristinato. Per tornare al box: cancellare il file
e riportare sul box `critical/data/odds` dal branch `state`.

## Percorsi
Il codice usa percorsi assoluti `/workspace/football-app`, `/workspace/jdk`, `/workspace/android-sdk`, `/workspace/gradle-8.9`:
sul runner sono collegamenti simbolici (passo "Ambiente"), così box e Actions eseguono lo stesso codice senza modifiche.

## Sorgente
Il sorgente vive sul box. Dopo ogni modifica: `gha/ci/sync_source.sh --push "messaggio"` (copia pipeline/, tools/, webapp/ senza data,
corner/ senza data, android/ senza build, controlla che la chiave non ci sia e fa push su `main`). Il giro successivo usa il nuovo codice.

## Riportare lo stato sul box
`gha/ci/pull_state.sh` scarica sul box l'archivio e i file critici più recenti (da fare prima di pubblicare a mano dal box, o per tornare all'aggiornamento sul box).

## APK
Link fissi: https://github.com/David-eight/calcio-stats-pipeline/releases/download/apk/CalcioStats-debug.apk
e https://github.com/David-eight/calcio-stats-pipeline/releases/download/apk/CornerPL-debug.apk

## Nota
GitHub sospende i cron di un repo pubblico dopo 60 giorni senza attività; i commit sul branch `state` a ogni giro dovrebbero bastare,
altrimenti basta riattivare il workflow dalla scheda Actions.
