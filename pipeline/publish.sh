#!/bin/bash
# Pubblica dati + web app su GitHub Pages (repo pubblico calcio-stats-data).
# Richiede `gh` autenticato sul box (gh auth login). Se non lo è, salta senza errore.
# Ogni pubblicazione sostituisce il contenuto con un solo commit (force push) per non far crescere il repo di ~6 MB al giorno.
OWNER=${FA_GH_OWNER:-David-eight}; REPO=${FA_GH_REPO:-calcio-stats-data}
W=/workspace/football-app/webapp; P=/workspace/football-app/publish-repo
if ! gh auth status >/dev/null 2>&1; then echo "PUBLISH_SKIPPED: gh non autenticato (esegui 'gh auth login')"; exit 0; fi
if [ -z "$FA_PUSH_URL" ] && ! gh repo view $OWNER/$REPO >/dev/null 2>&1; then   # su GitHub Actions (FA_PUSH_URL = deploy key) il repo esiste già
  gh repo create $OWNER/$REPO --public --description "Dati Calcio Stats (FotMob/Opta, uso personale)" || { echo "PUBLISH_FAILED: impossibile creare il repo"; exit 1; }
fi
rm -rf $P && mkdir -p $P/data && cd $P
cp $W/index.html $W/*.js $W/style.css $P/ && cp $W/data/app_data.js $W/data/matches.js $W/data/fanta.js $W/data/bets.js $W/data/combo.js $W/data/odds_live.js $W/data/sim.js $P/data/ && cp $W/data/combo.json $P/combo.json && cp $W/data/odds_live.json $P/odds_live.json && cp $W/data/app_data.json $P/app_data.json && cp $W/data/matches.json $P/matches.json && cp $W/data/fanta.json $P/fanta.json && cp $W/data/bets.json $P/bets.json
# competizioni aggiuntive (file per lega caricati a richiesta)
mkdir -p $P/data/lg && cp $W/data/lg/*.js $W/data/lg/index.json $P/data/lg/ 2>/dev/null || true
# NB-22: indice di posizione dell'archivio (locate.json/.js) e copie .js per l'APK offline; rigenerati se mancano o vecchi
if [ -f $W/data/archive/index.json ]; then python3 /workspace/football-app/pipeline/archive_locate.py >/dev/null 2>&1 || echo "LOCATE_WARN: indice archivio non rigenerato"; fi
# archivio stagioni passate (fase 1): copiato da webapp/data/archive; se manca in locale (es. stato ripristinato
# da una cache precedente all'archivio) si recupera quello già pubblicato, così il giro quotidiano non lo cancella
if [ -f $W/data/archive/index.json ]; then
  mkdir -p $P/archive && cp -a $W/data/archive/. $P/archive/
else
  TA=$(mktemp -d)
  if git clone -q --depth 1 ${FA_PUSH_URL:-https://github.com/$OWNER/$REPO.git} $TA/r >/dev/null 2>&1 && [ -f $TA/r/archive/index.json ]; then
    cp -a $TA/r/archive $P/archive && mkdir -p $W/data/archive && cp -a $TA/r/archive/. $W/data/archive/ && echo "ARCHIVE_KEPT: archivio recuperato dal sito pubblicato"
  fi
  rm -rf $TA
fi
# appendice Corner PL
mkdir -p $P/corner/data $P/corner/icons && cp /workspace/football-app/corner/index.html /workspace/football-app/corner/*.js /workspace/football-app/corner/style.css /workspace/football-app/corner/manifest.webmanifest $P/corner/ && cp /workspace/football-app/corner/data/corners.js /workspace/football-app/corner/data/corners.json /workspace/football-app/corner/data/verify.js /workspace/football-app/corner/data/verify.json $P/corner/data/ 2>/dev/null || true && cp -a /workspace/football-app/corner/icons/. $P/corner/icons/
touch .nojekyll
# la chiave The Odds API non deve mai uscire dalla box
KF=/workspace/football-app/secrets/odds_api_key; OKEY="${ODDS_API_KEY:-$([ -s $KF ] && cat $KF || true)}"; if [ -n "$OKEY" ] && grep -rqF -- "$OKEY" $P; then echo "PUBLISH_FAILED: chiave Odds API trovata nei file da pubblicare"; rm -rf $P; exit 1; fi
PKF=/workspace/football-app/secrets/oddspapi_api_key; PKEY="${ODDSPAPI_API_KEY:-$([ -s $PKF ] && tr -d '\r\n' < $PKF || true)}"; if [ -n "$PKEY" ] && grep -rqF -- "$PKEY" $P; then echo "PUBLISH_FAILED: chiave OddsPapi trovata nei file da pubblicare"; rm -rf $P; exit 1; fi
git init -q -b main && git add -A && git -c user.name="Calcio Stats bot" -c user.email="bot@localhost" commit -qm "Dati aggiornati $(date '+%F %H:%M')"
gh auth setup-git >/dev/null 2>&1
git push -q -f ${FA_PUSH_URL:-https://github.com/$OWNER/$REPO.git} main || { echo "PUBLISH_FAILED: push"; exit 1; }
gh api -X POST repos/$OWNER/$REPO/pages -f "source[branch]=main" -f "source[path]=/" >/dev/null 2>&1 || true   # abilita Pages (se già attivo, ignora)
URL="https://$(echo $OWNER | tr A-Z a-z).github.io/$REPO/app_data.json"
for i in $(seq 1 30); do
  AG=$(curl -s "$URL?t=$(date +%s)" | sha1sum | cut -c1-12)
  LOCAL=$(sha1sum $W/data/app_data.json | cut -c1-12)
  FAG=$(curl -s "${URL%app_data.json}fanta.json?t=$(date +%s)" | sha1sum | cut -c1-12); FLOC=$(sha1sum $W/data/fanta.json | cut -c1-12)
  JAG=$(curl -s "${URL%app_data.json}app.js?t=$(date +%s)" | sha1sum | cut -c1-12); JLOC=$(sha1sum $W/app.js | cut -c1-12)
  BAG=$(curl -s "${URL%app_data.json}bets.json?t=$(date +%s)" | sha1sum | cut -c1-12); BLOC=$(sha1sum $W/data/bets.json | cut -c1-12)
  XAG=$(curl -s "${URL%app_data.json}data/lg/index.json?t=$(date +%s)" | sha1sum | cut -c1-12); XLOC=$(sha1sum $W/data/lg/index.json 2>/dev/null | cut -c1-12)
  if [ "$AG" = "$LOCAL" ] && [ "$FAG" = "$FLOC" ] && [ "$JAG" = "$JLOC" ] && [ "$BAG" = "$BLOC" ] && [ "$XAG" = "$XLOC" ]; then
    NBAD=0; for f in $W/data/lg/*.js; do b=$(basename $f); R=$(curl -s "${URL%app_data.json}data/lg/$b?t=$(date +%s)" | sha1sum | cut -c1-12); [ "$R" = "$(sha1sum $f | cut -c1-12)" ] || NBAD=$((NBAD+1)); done
    CR=$(curl -s "${URL%app_data.json}data/combo.js?t=$(date +%s)" | sha1sum | cut -c1-12); [ "$CR" = "$(sha1sum $W/data/combo.js | cut -c1-12)" ] || NBAD=$((NBAD+1))
    for b in index.html style.css charts.js nav.js scatter.js ui.js xl.js proj.js form.js fanta.js app.js bet.js slip.js odds.js sheet.js lgstats.js; do R=$(curl -s "${URL%app_data.json}$b?t=$(date +%s)" | sha1sum | cut -c1-12); [ "$R" = "$(sha1sum $W/$b | cut -c1-12)" ] || { NBAD=$((NBAD+1)); echo "SHA_DIFF $b"; }; done
    CRN=/workspace/football-app/corner
    for b in index.html style.css app.js scatter.js charts.js manifest.webmanifest; do R=$(curl -s "${URL%app_data.json}corner/$b?t=$(date +%s)" | sha1sum | cut -c1-12); [ "$R" = "$(sha1sum $CRN/$b | cut -c1-12)" ] || { NBAD=$((NBAD+1)); echo "SHA_DIFF corner/$b"; }; done
    R=$(curl -s "${URL%app_data.json}corner/data/corners.js?t=$(date +%s)" | sha1sum | cut -c1-12); [ "$R" = "$(sha1sum $CRN/data/corners.js | cut -c1-12)" ] || { NBAD=$((NBAD+1)); echo "SHA_DIFF corner/data/corners.js"; }
    R=$(curl -s "${URL%app_data.json}corner/data/verify.js?t=$(date +%s)" | sha1sum | cut -c1-12); [ "$R" = "$(sha1sum $CRN/data/verify.js | cut -c1-12)" ] || { NBAD=$((NBAD+1)); echo "SHA_DIFF corner/data/verify.js"; }
    [ $NBAD -eq 0 ] || { sleep 20; continue; }
    echo "PUBLISH_OK_LG $(ls $W/data/lg/*.js | wc -l) file competizioni verificati (index.json sha1 $XAG)"
    echo "PUBLISH_OK_CORNER ${URL%app_data.json}corner/"; echo "PUBLISH_OK $URL (sha1 $AG, fanta.json sha1 $FAG, bets.json sha1 $BAG, dati del $(python3 -c "import json;print(json.load(open('$W/data/app_data.json'))['meta']['agg'])"))"; exit 0
  fi
  sleep 20
done
echo "PUBLISH_PUSHED: push riuscito, Pages non ancora aggiornato dopo 10 minuti ($URL)"
