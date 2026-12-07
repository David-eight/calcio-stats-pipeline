#!/bin/bash
# Sul BOX: scarica lo stato più recente prodotto da GitHub Actions (prima di pubblicare a mano dal box,
# per non sovrascrivere il sito con dati vecchi, o per tornare all'aggiornamento sul box).
# Uso: gha/ci/pull_state.sh            (sovrascrive data/, webapp/data/, corner/data/ del box)
set -euo pipefail
cd /workspace/football-app
REPO=David-eight/calcio-stats-pipeline
A=$(gh api repos/$REPO/releases/tags/state-cache --jq '[.assets[]|select(.name|test("^state-.*\\.tar\\.gz$"))]|sort_by(.created_at)|last|.name')
echo "archivio: $A"; gh release download state-cache -R $REPO -p "$A" -O /tmp/$A --clobber
tar -xzf /tmp/$A && rm -f /tmp/$A
T=$(mktemp -d); gh api repos/$REPO/tarball/state > $T/s.tgz && tar -xzf $T/s.tgz -C $T && cp -a $T/*/critical/. ./ && rm -rf $T
echo "PULL_OK: stato di Actions copiato sul box"
