#!/usr/bin/env bash
# 无需 Gradle 的 Android APK 构建脚本
# 工具链位置可通过环境变量覆盖：ANDROID_DEV / JDK_HOME / SDK_HOME / GYM_KEYSTORE
set -e

DEV="${ANDROID_DEV:-$HOME/AndroidDev}"
: "${FORM_ATLAS_SIGNING_PASSWORD:?Set FORM_ATLAS_SIGNING_PASSWORD in the build environment}"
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

# 版本号唯一来源：data.js 里的 APP_VERSION / APP_VERSION_CODE
VERSION="$(grep -o 'APP_VERSION[[:space:]]*=[[:space:]]*"[^"]*"' "$ROOT/data.js" | head -1 | sed 's/.*"\(.*\)"/\1/')"
VCODE="$(grep -o 'APP_VERSION_CODE[[:space:]]*=[[:space:]]*[0-9]*' "$ROOT/data.js" | head -1 | sed 's/.*=[[:space:]]*//')"
if [ -z "$VERSION" ] || [ -z "$VCODE" ]; then
  echo "读不到 APP_VERSION / APP_VERSION_CODE（应在 data.js 顶部）" >&2
  exit 1
fi
APK_NAME="FormAtlas-v${VERSION}.apk"
echo "版本：v${VERSION}（versionCode ${VCODE}）→ dist/${APK_NAME}"

mkdir -p "$OUT/assets" "$OUT/gen" "$OUT/classes" "$OUT/dex" "$DIST"
cp "$ROOT/index.html" "$ROOT/styles.css" "$ROOT/data.js" "$ROOT/store.js" \
  "$ROOT/ui.js" "$ROOT/atlas.js" "$ROOT/interactions.js" "$ROOT/screens.js" "$ROOT/settings.js" "$ROOT/settings.css" \
   "$ROOT/review.js" "$ROOT/review.css" "$ROOT/lens.js" "$ROOT/lens.css" \
   "$ROOT/feedback.js" "$ROOT/feedback.css" "$ROOT/share-muscles.js" "$ROOT/share.js" "$ROOT/share.css" \
   "$ROOT/health-data.js" "$ROOT/health.js" "$ROOT/health.css" "$ROOT/plans.js" "$ROOT/plans.css" "$ROOT/templates.js" "$ROOT/delivery.js" "$ROOT/templates.css" "$ROOT/main.js" "$OUT/assets/"
cp -R "$ROOT/assets" "$OUT/assets/"
# v5.3：App 已全部指向 assets/v5.3；旧 v5.2 仅留仓库作历史对照，不随 APK 打包。
rm -rf "$OUT/assets/assets/v5.2"

echo "[1/6] 编译资源"
"$BT/aapt2.exe" compile --dir "$APP/res" -o "$OUT/res.zip"

echo "[2/6] 链接资源"
"$BT/aapt2.exe" link -o "$OUT/base.apk" \
  -I "$PLATFORM" \
  --manifest "$APP/AndroidManifest.xml" \
  "$OUT/res.zip" \
  --java "$OUT/gen" \
  --min-sdk-version 26 \
  --target-sdk-version 34 \
  --version-code "$VCODE" \
  --version-name "$VERSION"

echo "[3/6] 编译 Java"
find "$OUT/gen" -name "*.java" > "$OUT/sources.txt"
find "$APP/java" -name "*.java" >> "$OUT/sources.txt"
if ! "$JDK/bin/javac" -encoding UTF-8 -source 17 -target 17 \
  -classpath "$PLATFORM" -d "$OUT/classes" @"$OUT/sources.txt" > "$OUT/javac.log" 2>&1; then
  grep -a -v "bootstrap class path" "$OUT/javac.log" || true
  echo "Java 编译失败" >&2
  exit 1
fi
grep -a -v "bootstrap class path" "$OUT/javac.log" || true

echo "[4/6] 转换为 dex"
classes=$(find "$OUT/classes" -name "*.class" | tr '\n' ' ')
"$JDK/bin/java" -cp "$BT/lib/d8.jar" com.android.tools.r8.D8 \
  --release --min-api 26 --lib "$PLATFORM" --output "$OUT/dex" $classes

echo "[5/6] 组装 APK"
cp "$OUT/base.apk" "$OUT/app-unsigned.apk"
# Windows aapt2 会用反斜杠写入嵌套资源路径，由 jar 统一生成 APK 路径。
"$JDK/bin/jar" uf "$OUT/app-unsigned.apk" -C "$OUT/dex" classes.dex -C "$OUT" assets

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
  --ks "$KS" --ks-pass env:FORM_ATLAS_SIGNING_PASSWORD --key-pass env:FORM_ATLAS_SIGNING_PASSWORD \
  --out "$DIST/$APK_NAME" "$OUT/app-aligned.apk"

"$JDK/bin/java" -jar "$BT/lib/apksigner.jar" verify --print-certs "$DIST/$APK_NAME" | head -4
echo "--- 产物 ---"
ls -lh "$DIST/$APK_NAME"
