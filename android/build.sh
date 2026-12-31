#!/bin/sh
# Crea android/out/coliseo-de-trastos.apk sin Android Studio (Ubuntu):
#   apt install aapt apksigner zipalign dalvik-exchange libandroid-23-java default-jdk
# La firma se guarda en android/out/llave.jks. Consérvala: sin ella, para
# actualizar la app hay que desinstalar la anterior. Nunca la subas a git.
set -e
cd "$(dirname "$0")"
JAR=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
[ -f ../arena/lib/mano/hand_landmarker.task ] || sh ../arena/lib/descargar-mano.sh
rm -rf out/tmp; mkdir -p out/tmp/classes out/tmp/assets
(cd ../arena && cp -r index.html sim.js models.js hand.js game.js modelos lib ../android/out/tmp/assets/); rm out/tmp/assets/lib/*.sh out/tmp/assets/lib/*.mjs out/tmp/assets/lib/three-entrada.js
javac -nowarn -source 8 -target 8 -bootclasspath "$JAR" -d out/tmp/classes $(find src -name '*.java')
dalvik-exchange --dex --min-sdk-version=24 --output=out/tmp/classes.dex out/tmp/classes
aapt package -f -M AndroidManifest.xml -S res -A out/tmp/assets -I "$JAR" -F out/tmp/a.apk
(cd out/tmp && aapt add a.apk classes.dex >/dev/null)
zipalign -f 4 out/tmp/a.apk out/tmp/b.apk
[ -f out/llave.jks ] || keytool -genkeypair -keystore out/llave.jks -storepass coliseo -keypass coliseo -alias coliseo -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Coliseo de trastos"
apksigner sign --ks out/llave.jks --ks-pass pass:coliseo --min-sdk-version 24 --out out/coliseo-de-trastos.apk out/tmp/b.apk
rm -rf out/tmp; ls -l out
