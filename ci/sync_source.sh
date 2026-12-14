#!/bin/bash
# Copia il SORGENTE del progetto dal box nel clone del repo calcio-stats-pipeline (niente dati, segreti, venv, build).
# Uso: gha/ci/sync_source.sh [--push "messaggio"]
set -e
SRC=/workspace/football-app; R=$SRC/gha/repo
[ -d $R/.git ] || git clone -q https://github.com/David-eight/calcio-stats-pipeline.git $R
cd $R && git checkout -q main && git pull -q --ff-only || true
# ripulisce le cartelle gestite, poi ricopia
rm -rf pipeline tools webapp corner android run_update.sh README.md
cd $SRC
tar -cf - --exclude='__pycache__' --exclude='*.bak' --exclude='*.bak*' --exclude='webapp/data' --exclude='corner/data' \
  --exclude='android/app/build' --exclude='android/.gradle' --exclude='android/local.properties' --exclude='android/app/src/main/assets/www' \
  pipeline tools webapp corner android run_update.sh README.md | tar -xf - -C $R
cp $SRC/gha/requirements-lock.txt $R/requirements.txt
mkdir -p $R/ci $R/.github/workflows
cp $SRC/gha/ci/*.sh $R/ci/ && cp $SRC/gha/workflows/*.yml $R/.github/workflows/ && cp $SRC/gha/GHA.md $R/GHA.md && cp $SRC/gha/gitignore $R/.gitignore
rm -f $R/.github/workflows/probe.yml $R/probe.py
# guardia: la chiave non deve mai entrare nel repo
if [ -s $SRC/secrets/odds_api_key ] && grep -rqF --exclude-dir=.git -- "$(cat $SRC/secrets/odds_api_key)" $R; then echo "SYNC_FAILED: chiave Odds API nel sorgente"; exit 1; fi
if [ -s $SRC/secrets/oddspapi_api_key ] && grep -rqF --exclude-dir=.git -- "$(tr -d '\r\n' < $SRC/secrets/oddspapi_api_key)" $R; then echo "SYNC_FAILED: chiave OddsPapi nel sorgente"; exit 1; fi
if [ -n "$(find $R -path $R/.git -prune -o \( -name '*.keystore' -o -name '*.jks' -o -name 'odds_api_key' -o -name 'oddspapi_api_key' -o -name 'id_*' \) -print)" ]; then echo "SYNC_FAILED: file sensibile nel sorgente"; exit 1; fi
cd $R && git add -A && git status --short | head -40
if [ "$1" = "--push" ]; then
  git -c user.name="Calcio Stats bot" -c user.email="bot@localhost" commit -qm "${2:-sync sorgente dal box $(date '+%F %H:%M')}" || echo "niente da committare"
  git push -q origin main && echo "SYNC_OK $(git rev-parse --short HEAD)"
fi
