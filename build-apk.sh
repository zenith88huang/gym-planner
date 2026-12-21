#!/usr/bin/env bash
# 无需 Gradle 的 Android APK 构建脚本
# 工具链位置可通过环境变量覆盖：ANDROID_DEV / JAVA_HOME / ANDROID_HOME
set -e

DEV="${ANDROID_DEV:-C:/Users/CJY/AndroidDev}"
JDK="${JDK_HOME:-$DEV/jdk-17}"
SDK="${SDK_HOME:-$DEV/sdk}"
BT="$SDK/build-tools/34.0.0"
PLATFORM="$SDK/platforms/android-34/android.jar"
KS="${GYM_KEYSTORE:-$DEV/keys/gym.keystore}"
# 仓库根目录 = 脚本所在目录（clone 到任何位置都能直接构建）
ROOT="$(cd "$(dirname "$0")" && (pwd -W 2>/dev/null || pwd))"
APP="$ROOT/android"
OUT="$ROOT/build"
DIST="$ROOT/dist"
export PATH="$JDK/bin:$PATH"

mkdir -p "$OUT/assets" "$OUT/gen" "$OUT/classes" "$OUT/dex" "$DIST"
cp "$ROOT/index.html" "$ROOT/styles.css" "$ROOT/data.js" "$ROOT/store.js" \
   "$ROOT/ui.js" "$ROOT/interactions.js" "$ROOT/screens.js" "$ROOT/main.js" "$OUT/assets/"

echo "[1/6] 编译资源"
"$BT/aapt2.exe" compile --dir "$APP/res" -o "$OUT/res.zip"

echo "[2/6] 链接资源并打包 assets"
"$BT/aapt2.exe" link -o "$OUT/base.apk" \
  -I "$PLATFORM" \
  --manifest "$APP/AndroidManifest.xml" \
  "$OUT/res.zip" \
  --java "$OUT/gen" \
  -A "$OUT/assets" \
  --min-sdk-version 26 \
  --target-sdk-version 34 \
  --version-code 16 \
  --version-name "4.7.1-alpha"

echo "[3/6] 编译 Java"
find "$OUT/gen" -name "*.java" > "$OUT/sources.txt"
echo "$APP/java/com/cjy/gymplanner/MainActivity.java" >> "$OUT/sources.txt"
"$JDK/bin/javac" -encoding UTF-8 -source 17 -target 17 \
  -classpath "$PLATFORM" -d "$OUT/classes" @"$OUT/sources.txt" 2>&1 | grep -v "bootstrap class path" || true

echo "[4/6] 转换为 dex"
classes=$(find "$OUT/classes" -name "*.class" | tr '\n' ' ')
"$JDK/bin/java" -cp "$BT/lib/d8.jar" com.android.tools.r8.D8 \
  --release --min-api 26 --lib "$PLATFORM" --output "$OUT/dex" $classes

echo "[5/6] 组装 APK"
cp "$OUT/base.apk" "$OUT/app-unsigned.apk"
"$JDK/bin/jar" uf "$OUT/app-unsigned.apk" -C "$OUT/dex" classes.dex

echo "[6/6] 对齐与签名"
"$BT/zipalign.exe" -f 4 "$OUT/app-unsigned.apk" "$OUT/app-aligned.apk"
mkdir -p "$(dirname "$KS")"
if [ ! -f "$KS" ]; then
  "$JDK/bin/keytool" -genkeypair -keystore "$KS" -storetype PKCS12 \
    -alias gymplanner -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass gymplanner -keypass gymplanner \
    -dname "CN=GymPlanner,O=Personal,C=CN" 2>/dev/null
fi
"$JDK/bin/java" -jar "$BT/lib/apksigner.jar" sign \
  --ks "$KS" --ks-pass pass:gymplanner --key-pass pass:gymplanner \
  --out "$DIST/GymPlanner-v4.7.1-alpha.apk" "$OUT/app-aligned.apk"

"$JDK/bin/java" -jar "$BT/lib/apksigner.jar" verify --print-certs "$DIST/GymPlanner-v4.7.1-alpha.apk" | head -4
echo "--- 产物 ---"
ls -lh "$DIST"
