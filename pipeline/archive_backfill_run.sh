#!/bin/bash
# Backfill archivio stagioni (una tantum, sul box). Riprendibile: rilanciarlo continua da dove si era fermato.
# Log: logs/archive_backfill.log
cd /workspace/football-app
{
  echo "== $(date) meta"; ./venv/bin/python -u pipeline/archive_backfill.py meta
  echo "== $(date) classifiche"; ./venv/bin/python -u pipeline/archive_backfill.py lb
  echo "== $(date) partite"; ./venv/bin/python -u pipeline/archive_backfill.py matches
  echo "== $(date) FINE backfill"
} >> logs/archive_backfill.log 2>&1
