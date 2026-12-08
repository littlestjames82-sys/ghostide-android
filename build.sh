#!/bin/bash
# GhostIDE standalone Android APK - house manual recipe (aapt2 + javac
# + d8 + zipalign + apksigner; sandbox Gradle has no network).
# Framework-only Java: NO AndroidX, NO Gradle.
#
# The app is fully on-device:
# - Web IDE frontend copied from $WS/ghost-ide/web (built bundle)
# - In-app HTTP server (IdeServer) implementing the same /api contract
# - llama.cpp engine via the prebuilt JNI bridge + libs from the
#   MrGhosty on-device build ($WS/ghostbot/phone/native/libs)
# - Model (Qwen2.5-Coder-1.5B Q4_K_M, 986,048,800 bytes) is NOT in the
#   APK; the app downloads it once into private storage.
set -e
# I20: refuse to build a half-bumped release - the five
# version sources must agree before anything compiles.
python3 "$(dirname "$0")/check_versions.py"
# Workspace root: every input lives under $WS (BUILDING.md
# lists them all). Override GHOSTIDE_WS to build from a
# clean tree assembled by assemble_inputs.sh.
WS=${GHOSTIDE_WS:-$HOME/workspace}
export GHOSTIDE_WS="$WS"
BT=$WS/android-sdk/build-tools/36.0.0
AJAR=$WS/android-sdk/platforms/android-36/android.jar
JDK=$WS/jdk17
export JAVA_HOME="$JDK"
export PATH="$JDK/bin:$PATH"
SRC=$WS/ghostide-apk-build/app/src/main
OUT=$WS/ghostide-apk-build/out
APKDIR=$WS/ghostide-apk
NATIVE_LIBS=$WS/ghostbot/phone/native/libs/arm64-v8a
rm -rf "$OUT"; mkdir -p "$OUT/gen" "$OUT/classes" "$APKDIR" "$OUT/apkroot/lib/arm64-v8a"

echo '[0/8] generating launcher icons'
python3 $WS/ghostide-apk-build/make_icons.py

echo '[0.5/8] copying web IDE bundle into assets/www'
mkdir -p "$SRC/assets/www"
cp $WS/ghost-ide/web/index.html "$SRC/assets/www/"
cp $WS/ghost-ide/web/style.css "$SRC/assets/www/"
cp $WS/ghost-ide/web/app.js "$SRC/assets/www/"
cp $WS/ghost-ide/web/classroom.html "$SRC/assets/www/"
cp $WS/ghost-ide/web/changelog.json "$SRC/assets/www/"
cp $WS/ghost-ide/web/dep-snapshot.json "$SRC/assets/www/"
# v3.34.0: esbuild code-split chunks (shared CodeMirror
# core + the four lazy language packs) ship beside
# app.js; the module loader resolves them relatively.
rm -rf "$SRC/assets/www/chunks"
mkdir -p "$SRC/assets/www/chunks"
cp $WS/ghost-ide/web/chunks/*.js "$SRC/assets/www/chunks/"
mkdir -p "$SRC/assets/www/packs"
cp $WS/ghost-ide/web/packs/*.json "$SRC/assets/www/packs/"
# v3.45.0: bundled font faces (woff2 + OFL licenses)
rm -rf "$SRC/assets/www/fonts"
mkdir -p "$SRC/assets/www/fonts"
cp $WS/ghost-ide/web/fonts/*.woff2 "$SRC/assets/www/fonts/"
cp $WS/ghost-ide/web/fonts/*.txt "$SRC/assets/www/fonts/"
ls -lh "$SRC/assets/www" "$SRC/assets/www/packs" "$SRC/assets/www/chunks"

echo '[0.6/8] staging bundled Python stdlib asset (Roadmap G9)'
cp $WS/ghostide-apk-build/python-runtime/stage/assets/pyhome.zip "$SRC/assets/pyhome.zip"
ls -lh "$SRC/assets/pyhome.zip"

echo '[0.7/8] staging git templates asset (Roadmap G11)'
# stage/ is produced by python-runtime/assemble.py THEN
# python-runtime/assemble_git.py (order matters).
cp $WS/ghostide-apk-build/python-runtime/stage/assets/git-templates.zip "$SRC/assets/git-templates.zip"
ls -lh "$SRC/assets/git-templates.zip"

echo '[0.8/8] staging offline reference docs (Roadmap G28)'
cp $WS/ghost-ide/refdocs.json "$SRC/assets/refdocs.json"
ls -lh "$SRC/assets/refdocs.json"

echo '[0.9/8] staging ecosystem tools (Roadmap ECO E1+E2)'
# The audited phone-safe bundle (E2): every tool whose suite
# passed the vendoring gate (ghost-ide/tools/eco_bundle_gate.py)
# plus GhostSlice as the shared library. eco.zip holds the
# package trees + eco-manifest.json (version / test counts /
# sizes from the gate state); IdeServer extracts it on first
# use and runs tools with the bundled interpreter.
python3 - <<'PYEOF'
import json, os, sys, zipfile
from pathlib import Path
sys.path.insert(0, str(Path(os.environ["GHOSTIDE_WS"]) / "ghost-ide/tools"))
from eco_bundle_gate import BUNDLED, LIBRARY
state_path = Path(os.environ["GHOSTIDE_WS"]) / "ghost-ide/tools/eco-bundle-state.json"
state = json.loads(state_path.read_text())["tools"] if state_path.exists() else {}
out = Path(os.environ["GHOSTIDE_WS"]) / "ghostide-apk-build/app/src/main/assets/eco.zip"
count = 0
manifest = {}
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for tool in LIBRARY + BUNDLED:
        src = Path(os.environ["GHOSTIDE_WS"]) / tool / "src"
        for f in sorted(src.rglob("*")):
            if not f.is_file():
                continue
            rel = f.relative_to(src)
            if any(p.endswith(".egg-info") or p == "__pycache__"
                   for p in rel.parts):
                continue
            if f.suffix in (".pyc", ".pyo"):
                continue
            z.write(f, str(rel))
            count += 1
        info = state.get(tool, {})
        manifest[tool] = {"version": info.get("version", "?"),
                          "tests": info.get("tests_passed", 0),
                          "bytes": info.get("src_bytes", 0),
                          "library": tool in LIBRARY}
    _zi = zipfile.ZipInfo("eco-manifest.json",
        date_time=(1980, 1, 1, 0, 0, 0))
    z.writestr(_zi, json.dumps(manifest, indent=1))
print(f"eco.zip: {count} python files, {len(manifest)} packages")
missing = [t for t in LIBRARY + BUNDLED if t not in state]
if missing:
    print("WARNING: no gate state for", missing, "- run eco_bundle_gate.py")
PYEOF
ls -lh "$SRC/assets/eco.zip"

echo '[0.95/8] staging signed provenance record (studio key, local builds only)'
python3 $WS/ghostide-apk-build/tools/make_provenance.py

echo '[1/8] compiling resources'
"$BT/aapt2" compile --dir "$SRC/res" -o "$OUT/compiled_res.zip"

echo '[2/8] linking'
"$BT/aapt2" link -o "$OUT/base.apk" \
  -I "$AJAR" \
  --manifest "$SRC/AndroidManifest.xml" \
  -A "$SRC/assets" \
  --java "$OUT/gen" \
  --min-sdk-version 24 --target-sdk-version 36 \
  "$OUT/compiled_res.zip"

echo '[3/8] compiling java'
find "$OUT/gen" "$SRC/java" -name '*.java' > "$OUT/sources.txt"
"$JDK/bin/javac" -encoding UTF-8 -source 8 -target 8 -bootclasspath "$AJAR" \
  -d "$OUT/classes" @"$OUT/sources.txt"

echo '[4/8] dexing'
"$BT/d8" --min-api 24 --output "$OUT" \
  $(find "$OUT/classes" -name '*.class' | tr '\n' ' ')

echo '[5/8] adding dex + native libs'
cp "$NATIVE_LIBS"/*.so "$OUT/apkroot/lib/arm64-v8a/"
echo '[5.5/8] adding bundled Python runtime libs (Roadmap G9)'
cp $WS/ghostide-apk-build/python-runtime/stage/lib/*.so "$OUT/apkroot/lib/arm64-v8a/"
ls -lh "$OUT/apkroot/lib/arm64-v8a" | head -8
ls "$OUT/apkroot/lib/arm64-v8a" | wc -l
cd "$OUT" && "$JDK/bin/jar" uf base.apk classes.dex && cd - >/dev/null
cd "$OUT/apkroot" && "$JDK/bin/jar" uf "$OUT/base.apk" lib && cd - >/dev/null

echo '[6/8] zipalign'
"$BT/zipalign" -f 4 "$OUT/base.apk" "$APKDIR/ghostide-unsigned.apk"

echo '[7/8] signing'
if [ ! -f $WS/ghostide-apk/debug.keystore ]; then
  "$JDK/bin/keytool" -genkeypair -keystore $WS/ghostide-apk/debug.keystore \
    -alias ghostide -keyalg RSA -keysize 2048 -validity 10950 \
    -storepass ghostide -keypass ghostide \
    -dname "CN=GhostIDE Debug, OU=Ghost Developer Studio, O=Ghost Developer Studio, C=US"
fi
"$BT/apksigner" sign --ks $WS/ghostide-apk/debug.keystore \
  --ks-pass pass:ghostide --key-pass pass:ghostide \
  --out "$APKDIR/ghostide.apk" "$APKDIR/ghostide-unsigned.apk"

echo '[8/8] verify'
"$BT/apksigner" verify --print-certs "$APKDIR/ghostide.apk" | head -3
# Cycle 2 I20: staged-asset self-check. The bundle inside
# the signed APK must byte-match the web sources; a stale
# or half-copied asset fails the build loudly instead of
# shipping a phone that runs yesterday's UI.
echo '[self-check] staged assets vs web sources'
SC_DIR=$(mktemp -d)
for f in app.js changelog.json index.html style.css dep-snapshot.json; do
  (cd "$SC_DIR" && unzip -o -q "$APKDIR/ghostide.apk" "assets/www/$f")
  if ! cmp -s "$SC_DIR/assets/www/$f" "$WS/ghost-ide/web/$f"; then
    echo "SELF-CHECK FAILED: assets/www/$f differs from web/$f" >&2
    rm -rf "$SC_DIR"
    exit 1
  fi
done
for f in $WS/ghost-ide/web/fonts/*.woff2 $WS/ghost-ide/web/fonts/*.txt; do
  b=$(basename "$f")
  (cd "$SC_DIR" && unzip -o -q "$APKDIR/ghostide.apk" "assets/www/fonts/$b")
  if ! cmp -s "$SC_DIR/assets/www/fonts/$b" "$f"; then
    echo "SELF-CHECK FAILED: assets/www/fonts/$b differs from web/fonts/$b" >&2
    rm -rf "$SC_DIR"
    exit 1
  fi
done
rm -rf "$SC_DIR"
# Cycle 3 I12: the eco bundle inside the APK must match
# the gate's pins - tool count plus the versions of the
# tools the current cycle touched.
echo '[self-check] eco bundle vs gate pins'
python3 - "$APKDIR/ghostide.apk" "$WS/ghost-ide/tools/eco-bundle-state.json" << 'PYEOF'
import io, json, sys, zipfile
apk = zipfile.ZipFile(sys.argv[1])
state = json.load(open(sys.argv[2]))["tools"]
eco = zipfile.ZipFile(io.BytesIO(apk.read("assets/eco.zip")))
tops = sorted({n.split("/")[0] for n in eco.namelist()
               if "/" in n})
if len(tops) != len(state):
    print("SELF-CHECK FAILED: eco.zip holds %d tools, "
          "gate state has %d" % (len(tops), len(state)))
    sys.exit(1)
for tool in ("ghostmcp", "ghostdata"):
    init = eco.read(tool + "/__init__.py").decode()
    want = state[tool]["version"]
    if want not in init:
        print("SELF-CHECK FAILED: bundled %s is not %s"
              % (tool, want))
        sys.exit(1)
print("[self-check] eco bundle matches gate pins "
      "(%d tools)" % len(tops))
PYEOF
if [ $? -ne 0 ]; then exit 1; fi
echo '[self-check] staged assets match'
cp "$APKDIR/ghostide.apk" $WS/your_files/ghostide.apk
cp "$APKDIR/ghostide.apk" "$APKDIR/ghostide-v1.0.1.apk"
ls -la "$APKDIR/ghostide.apk" $WS/your_files/ghostide.apk
echo BUILD-OK
