#!/bin/bash
# Copia la web app nel progetto Android e compila l'APK debug -> /workspace/football-app/apk-release/
set -e
export JAVA_HOME=/workspace/jdk ANDROID_HOME=/workspace/android-sdk PATH=/workspace/jdk/bin:$PATH
A=/workspace/football-app/android
W=/workspace/football-app/webapp
if [ ! -f "$W/data/archive/index.json" ]; then
  TA=$(mktemp -d)
  if git clone -q --depth 1 "${FA_PUSH_URL:-https://github.com/David-eight/calcio-stats-data.git}" "$TA/r" >/dev/null 2>&1 && [ -f "$TA/r/archive/index.json" ]; then
    mkdir -p "$W/data/archive" && cp -a "$TA/r/archive/." "$W/data/archive/" && echo "APK_ARCHIVE_RESTORED: archivio recuperato per APK e cache"
  fi
  rm -rf "$TA"
fi
rm -rf $A/app/src/main/assets/www && mkdir -p $A/app/src/main/assets/www
cp -r /workspace/football-app/webapp/index.html /workspace/football-app/webapp/*.js /workspace/football-app/webapp/style.css /workspace/football-app/webapp/data $A/app/src/main/assets/www/
rm -f $A/app/src/main/assets/www/data/app_data.json $A/app/src/main/assets/www/data/matches.json $A/app/src/main/assets/www/data/fanta.json $A/app/src/main/assets/www/data/bets.json $A/app/src/main/assets/www/data/combo.json $A/app/src/main/assets/www/data/odds_live.json   # nell'APK basta app_data.js
# competizioni aggiuntive: nell'APK solo l'indice; i file per lega si scaricano da GitHub Pages al primo uso
find $A/app/src/main/assets/www/data/lg -type f ! -name index.js -delete 2>/dev/null || true
KF=/workspace/football-app/secrets/odds_api_key; OKEY="${ODDS_API_KEY:-$([ -s $KF ] && cat $KF || true)}"; if [ -n "$OKEY" ] && grep -rqF -- "$OKEY" $A/app/src/main/assets; then echo "APK_FAILED: chiave Odds API negli asset"; exit 1; fi
PKF=/workspace/football-app/secrets/oddspapi_api_key; PKEY="${ODDSPAPI_API_KEY:-$([ -s $PKF ] && tr -d '\r\n' < $PKF || true)}"; if [ -n "$PKEY" ] && grep -rqF -- "$PKEY" $A/app/src/main/assets; then echo "APK_FAILED: chiave OddsPapi negli asset"; exit 1; fi
echo "sdk.dir=$ANDROID_HOME" > $A/local.properties
cd $A && /workspace/gradle-8.9/bin/gradle --no-daemon -q assembleDebug
mkdir -p /workspace/football-app/apk-release
cp $A/app/build/outputs/apk/debug/app-debug.apk /workspace/football-app/apk-release/CalcioStats-debug.apk
ls -la /workspace/football-app/apk-release/
