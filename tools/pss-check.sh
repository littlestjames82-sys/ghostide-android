#!/bin/bash
# Phase 0 baseline: PSS for GhostIDE main + :ai_local (if present)
# Usage: tools/pss-check.sh [label] >> pss.csv
PKG=${PKG:-com.ghostide.app}
LABEL=${1:-sample}
TS=$(date -u +%FT%TZ)
for PROC in "$PKG" "$PKG:ai_local"; do
  PSS=$(adb shell dumpsys meminfo "$PROC" 2>/dev/null | awk '/TOTAL PSS:/{print $3; exit} /TOTAL:/{print $2; exit}')
  echo "$TS,$LABEL,$PROC,${PSS:-absent}"
done
adb shell dumpsys activity processes 2>/dev/null | grep -A2 "$PKG" | head -20 >&2
