# Archivio stagioni passate (fase 1: solo dati)

Contenuto pubblicato: `archive/index.json` e `archive/<stagione>/<lega>.json` sul sito dati
(https://david-eight.github.io/calcio-stats-data/archive/index.json). In locale: `webapp/data/archive/`.
Righe per partita (solo box, non pubblicate): `data/archive_box/<stagione>/<lega>.json`.
Cache grezza del backfill (solo box): `data/archive_raw/<stagione>/<lega>/`.

File per lega/stagione (colonne + righe): `players`, `teams`, `matches`, `starters` (allineati a `matches`),
`cov` (copertura), `nd` (dati non disponibili: es. `heatmap`, `xg`), `notes`.
Id: originali FotMob. Nell'app le coppe UEFA (42, 73, 10216) usano id spostati di lega*10000000 (`app_id_shift`).
Leghe ad anno solare: Brasile e MLS con etichetta "2025"/"2024"; Argentina "2025 - Apertura", "2025 - Clausura", "2024".

## Script (nessuno è chiamato da run_update.sh o dal workflow: solo manuali, sul box)
- `pipeline/archive_backfill_run.sh`: backfill una tantum (meta, classifiche, partite), riprendibile, log `logs/archive_backfill.log`.
- `pipeline/archive_build.py [stagione]`: costruisce i file compatti dalla cache grezza.
- `pipeline/archive_freeze.py [--dry-run] [--force]`: congelamento di FINE STAGIONE. Salva la stagione corrente
  dai dati già raccolti (data/raw, data/matches, app_data.json, lg/<id>.js) e tiene solo le 2 stagioni precedenti
  (elimina la più vecchia). Si rifiuta di partire se qualche campionato non è concluso (salvo `--force`).
  Non è pianificato. Dopo averlo eseguito: pubblicare con `flock /tmp/calcio-publish.lock ./pipeline/publish.sh`.
  Limite noto: per l'Argentina salva la fase selezionata dall'app (Clausura); l'Apertura dello stesso anno va
  aggiunta a parte se serve.

## Persistenza
`pipeline/publish.sh` copia `webapp/data/archive` in `archive/` del sito; se l'archivio locale manca
(stato ripristinato da una cache precedente) recupera quello già pubblicato, così il giro quotidiano non lo cancella.

## Nell'app (NB-22, fasi 2 e 3)
- `pipeline/archive_locate.py` scrive `archive/locate.json` (+ `locate.js` per l'APK): per ogni giocatore e squadra
  (id FotMob) le stagioni e competizioni in cui compare, così la scheda scarica solo i file che servono.
  Scrive anche `archive/<stagione>/<lega>.js` (`ARCHF(...)`), copia usata dall'APK senza rete (su file:// fetch è vietato).
  `publish.sh` lo rigenera se manca o è più vecchio di `index.json`. Da rieseguire dopo `archive_freeze.py`.
- `webapp/archive.js`: «Andamento per stagione» nella scheda giocatore (Carriera e simili) e squadra (Statistiche),
  e menu «Stagione» per lato in Confronta giocatori (`#/c/a/b/stagA/stagB`), squadre (`#/tc/a/b/stagA/stagB`) e profili.
