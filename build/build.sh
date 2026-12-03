#!/usr/bin/env bash
# 无需 Gradle / Android Studio 的 APK 构建脚本
set -e

# 仓库根目录自动推导，tools 可用 PLATINUM_TOOLS 覆盖（也可自行指定 JDK / SDK 路径）
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TOOLS="${PLATINUM_TOOLS:-$ROOT/tools}"
APP="$ROOT/app"
WORK="$ROOT/build/work"
DIST="$ROOT/dist"
VER="$(grep -oE 'versionName="[^"]+"' "$APP/AndroidManifest.xml" | head -1 | sed 's/.*="//;s/"//')"
APK="$DIST/PlatinumWishlist-$VER-full.apk"

mkdir -p "$WORK" "$DIST"

# ---------- 1. 解压工具链 ----------
# 三种情况都支持：用 PEP 提供的 tools/*.zip 自解压、用系统已装 JDK、或手工指定路径
JAVA_HOME="${JAVA_HOME:-$TOOLS/jdk}"
if [ ! -x "$JAVA_HOME/bin/javac" ] && [ -f "$TOOLS/jdkfast.zip" ]; then
  echo ">> 解压 JDK"
  mkdir -p "$TOOLS/jdk_tmp" "$TOOLS/jdk"
  unzip -q -o "$TOOLS/jdkfast.zip" -d "$TOOLS/jdk_tmp"
  mv "$TOOLS"/jdk_tmp/*/ "$TOOLS/jdk/"
  JAVA_HOME="$TOOLS/jdk"
fi
JAVAC="$JAVA_HOME/bin/javac"
JAVA="$JAVA_HOME/bin/java"
KEYTOOL="$JAVA_HOME/bin/keytool"
[ -x "$JAVAC" ] || { echo "javac not found（装 JDK 17 并设置 JAVA_HOME，或放置 tools/jdkfast.zip）"; exit 1; }

BUILD_TOOLS="${ANDROID_BUILD_TOOLS:-$TOOLS/buildtools}"
if [ ! -d "$BUILD_TOOLS" ] && [ -f "$TOOLS/bt.zip" ]; then
  echo ">> 解压 build-tools"
  mkdir -p "$BUILD_TOOLS"
  unzip -q -o "$TOOLS/bt.zip" -d "$BUILD_TOOLS"
fi
AAPT2="$(find "$BUILD_TOOLS" \( -name aapt2.exe -o -name aapt2 \) -type f | head -1)"
ZIPALIGN="$(find "$BUILD_TOOLS" \( -name zipalign.exe -o -name zipalign \) -type f | head -1)"
APKSIGNER_JAR="$(find "$BUILD_TOOLS" -name apksigner.jar -type f | head -1)"
[ -n "$AAPT2" ] || { echo "aapt2 not found（需 Android SDK build-tools 34+，或放置 tools/bt.zip）"; exit 1; }

ANDROID_PLATFORM="${ANDROID_PLATFORM:-$TOOLS/platform}"
if [ ! -d "$ANDROID_PLATFORM" ] && [ -f "$TOOLS/plat.zip" ]; then
  echo ">> 解压 platform"
  mkdir -p "$ANDROID_PLATFORM"
  unzip -q -o "$TOOLS/plat.zip" -d "$ANDROID_PLATFORM"
fi
ANDROID_JAR="$(find "$ANDROID_PLATFORM" -name android.jar -type f | head -1)"
[ -n "$ANDROID_JAR" ] || { echo "android.jar not found（需 Android SDK platform 34+，或放置 tools/plat.zip）"; exit 1; }

echo ">> JDK   : $JAVA_HOME"
echo ">> aapt2 : $AAPT2"
echo ">> jar   : $ANDROID_JAR"

# ---------- 2. 编译资源 ----------
rm -rf "$WORK" && mkdir -p "$WORK/gen" "$WORK/classes" "$WORK/dex"
echo ">> aapt2 compile"
"$AAPT2" compile --dir "$APP/res" -o "$WORK/res.zip"

echo ">> aapt2 link"
"$AAPT2" link \
  -o "$WORK/base.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$APP/AndroidManifest.xml" \
  -A "$APP/assets" \
  --java "$WORK/gen" \
  --min-sdk-version 24 \
  --target-sdk-version 34 \
  --auto-add-overlay \
  -0 html -0 json -0 png \
  "$WORK/res.zip"

# ---------- 3. 编译 Java ----------
echo ">> javac"
"$JAVAC" -encoding UTF-8 -source 8 -target 8 -nowarn \
  -bootclasspath "$ANDROID_JAR" \
  -classpath "$ANDROID_JAR" \
  -d "$WORK/classes" \
  $(find "$APP/java" "$WORK/gen" -name "*.java")

# ---------- 4. dex ----------
echo ">> d8"
D8_JAR="$(find "$BUILD_TOOLS" -name d8.jar -type f | head -1)"
"$JAVA" -cp "$D8_JAR" com.android.tools.r8.D8 --release --min-api 24 --lib "$ANDROID_JAR" \
  --output "$WORK/dex" \
  $(find "$WORK/classes" -name "*.class") 2>&1 | tail -5

# ---------- 5. 打包 dex ----------
echo ">> package"
python - "$WORK/base.apk" "$WORK/dex/classes.dex" "$WORK/unsigned.apk" <<'PY'
import sys, zipfile, shutil, os
base, dex, out = sys.argv[1], sys.argv[2], sys.argv[3]
shutil.copyfile(base, out)
with zipfile.ZipFile(out, 'a', zipfile.ZIP_DEFLATED) as z:
    z.write(dex, 'classes.dex')
print("  classes.dex added")
PY

# ---------- 6. 对齐 + 签名 ----------
echo ">> zipalign"
"$ZIPALIGN" -f 4 "$WORK/unsigned.apk" "$WORK/aligned.apk"

KS="$ROOT/build/debug.keystore"
if [ ! -f "$KS" ]; then
  echo ">> 生成签名证书"
  "$KEYTOOL" -genkeypair -v -keystore "$KS" -storepass android -keypass android \
    -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Platinum Wishlist, OU=App, O=Personal, L=CN, C=CN" >/dev/null 2>&1
fi

echo ">> apksigner"
"$JAVA" -jar "$APKSIGNER_JAR" sign \
  --ks "$KS" --ks-pass pass:android --key-pass pass:android \
  --ks-key-alias androiddebugkey \
  --out "$APK" \
  "$WORK/aligned.apk"

echo ">> verify"
"$JAVA" -jar "$APKSIGNER_JAR" verify --print-certs "$APK" | head -6
ls -lh "$APK"
