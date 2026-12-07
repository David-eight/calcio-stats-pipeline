# Aggiornamento su GitHub Actions

Il workflow `.github/workflows/update.yml` esegue `run_update.sh` sui server di GitHub alle **05:02, 18:02 e 23:02 ora di Roma**
(due serie di cron UTC: `2 4,17,22` per l'ora solare, `2 3,16,21` per l'ora legale; il job `gate` scarta quella sbagliata).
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
