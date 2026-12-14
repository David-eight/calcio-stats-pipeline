#!/bin/bash
# Compila l'APK debug di Corner PL -> apk-release/CornerPL-debug.apk
set -e
export JAVA_HOME=/workspace/jdk ANDROID_HOME=/workspace/android-sdk PATH=/workspace/jdk/bin:$PATH
SRC=/workspace/football-app/android
A=/workspace/football-app/android-corner
# ricrea il progetto da quello principale, senza la cartella build
rm -rf $A
mkdir -p $A
cp $SRC/build.gradle $SRC/settings.gradle $SRC/gradle.properties $A/
mkdir -p $A/app/src/main
cp $SRC/app/build.gradle $A/app/
cp -a $SRC/app/src/main/res $A/app/src/main/
cp $SRC/app/src/main/AndroidManifest.xml $A/app/src/main/
# package e nome
sed -i 's/namespace "it.calciostats.app"/namespace "it.calciostats.corner"/' $A/app/build.gradle
sed -i 's/applicationId "it.calciostats.app"/applicationId "it.calciostats.corner"/' $A/app/build.gradle
sed -i 's/rootProject.name = "CalcioStats"/rootProject.name = "CornerPL"/' $A/settings.gradle
sed -i 's/android:label="Calcio Stats"/android:label="Corner PL"/' $A/app/src/main/AndroidManifest.xml
mkdir -p $A/app/src/main/java/it/calciostats/corner
sed 's/package it.calciostats.app/package it.calciostats.corner/' $SRC/app/src/main/java/it/calciostats/app/MainActivity.java > $A/app/src/main/java/it/calciostats/corner/MainActivity.java
# assets = solo l'app corner
rm -rf $A/app/src/main/assets/www
mkdir -p $A/app/src/main/assets/www/data $A/app/src/main/assets/www/icons
cp /workspace/football-app/corner/index.html /workspace/football-app/corner/app.js /workspace/football-app/corner/style.css /workspace/football-app/corner/scatter.js /workspace/football-app/corner/charts.js /workspace/football-app/corner/refresh.js /workspace/football-app/corner/manifest.webmanifest $A/app/src/main/assets/www/
cp /workspace/football-app/corner/data/corners.js /workspace/football-app/corner/data/verify.js $A/app/src/main/assets/www/data/
cp -a /workspace/football-app/corner/icons/. $A/app/src/main/assets/www/icons/
# icona Android (mipmap + adaptive + vector)
cp -a /workspace/football-app/corner/android-res/. $A/app/src/main/res/
sed -i 's/android:icon="@drawable\/ic_launcher"/android:icon="@mipmap\/ic_launcher" android:roundIcon="@mipmap\/ic_launcher_round"/' $A/app/src/main/AndroidManifest.xml
# niente JSON se esiste anche .js (leggero)
KF=/workspace/football-app/secrets/odds_api_key
OKEY="${ODDS_API_KEY:-$([ -s $KF ] && cat $KF || true)}"; if [ -n "$OKEY" ] && grep -rqF -- "$OKEY" $A/app/src/main/assets; then echo "APK_FAILED: chiave Odds API negli asset"; exit 1; fi
PKF=/workspace/football-app/secrets/oddspapi_api_key; PKEY="${ODDSPAPI_API_KEY:-$([ -s $PKF ] && tr -d '\r\n' < $PKF || true)}"; if [ -n "$PKEY" ] && grep -rqF -- "$PKEY" $A/app/src/main/assets; then echo "APK_FAILED: chiave OddsPapi negli asset"; exit 1; fi
echo "sdk.dir=$ANDROID_HOME" > $A/local.properties
cd $A && /workspace/gradle-8.9/bin/gradle --no-daemon -q assembleDebug
mkdir -p /workspace/football-app/apk-release
cp $A/app/build/outputs/apk/debug/app-debug.apk /workspace/football-app/apk-release/CornerPL-debug.apk
ls -l --time-style=+%H:%M:%S /workspace/football-app/apk-release/CornerPL-debug.apk
