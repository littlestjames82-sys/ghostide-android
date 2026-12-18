#!/bin/bash
# JVM unit suites (no Android runtime needed):
# BkTest - backup crypto (v1 bounds + v2 AES-GCM),
# ZgTest - restore ZIP guard, PcTest - containment. Compiles the real app
# sources against an android.util.Base64 stub.
set -e
cd "$(dirname "$0")"
APP=../../app/src/main/java/com/ghostide/app
OUT=$(mktemp -d)
javac -d "$OUT" \
  android/util/Base64.java \
  android/content/Context.java \
  android/content/SharedPreferences.java \
  android/content/res/AssetManager.java \
  android/content/pm/ApplicationInfo.java \
  android/app/ActivityManager.java \
  android/system/Os.java \
  "$APP/Json.java" "$APP/BackupCrypto.java" \
  "$APP/ZipGuard.java" "$APP/PathCheck.java" \
  "$APP/PairHub.java" "$APP/BackupService.java" \
  "$APP/GitSupport.java" "$APP/GitTokenStore.java" \
  "$APP/Models.java" "$APP/PhoneGuard.java" \
  "$APP/VoiceSupport.java" "$APP/TaskStore.java" \
  "$APP/Supervision.java" "$APP/Pairing.java" \
  "$APP/CrashLog.java" "$APP/SshRemote.java" \
  "$APP/BackupSchedule.java" \
  "$APP/BackupScheduleStore.java" \
  "$APP/PreviewSupport.java" \
  "$APP/SnapshotSupport.java" \
  "$APP/DemoSupport.java" \
  "$APP/BatterySaver.java" \
  "$APP/RootsStore.java" \
  "$APP/CompanionHub.java" "$APP/AiLifecycle.java" \
  "$APP/AiProtocol.java" \
  BkTest.java ZgTest.java PcTest.java PhTest.java \
  RsTest.java GtTest.java PgTest.java VcTest.java \
  TkTest.java SvTest.java PrTest.java CrTest.java \
  SshTest.java SbTest.java PvTest.java SnTest.java \
  MrTest.java DmTest.java BsTest.java CpTest.java AiTest.java
java -cp "$OUT" com.ghostide.app.BkTest
java -cp "$OUT" com.ghostide.app.ZgTest
java -cp "$OUT" com.ghostide.app.PcTest
java -cp "$OUT" com.ghostide.app.PhTest
java -cp "$OUT" com.ghostide.app.RsTest
java -cp "$OUT" com.ghostide.app.GtTest
java -cp "$OUT" com.ghostide.app.PgTest
java -cp "$OUT" com.ghostide.app.VcTest
java -cp "$OUT" com.ghostide.app.TkTest
java -cp "$OUT" com.ghostide.app.SvTest
java -cp "$OUT" com.ghostide.app.PrTest
java -cp "$OUT" com.ghostide.app.CrTest
java -cp "$OUT" com.ghostide.app.SshTest
java -cp "$OUT" com.ghostide.app.SbTest
java -cp "$OUT" com.ghostide.app.PvTest
java -cp "$OUT" com.ghostide.app.SnTest
java -cp "$OUT" com.ghostide.app.MrTest
java -cp "$OUT" com.ghostide.app.DmTest
java -cp "$OUT" com.ghostide.app.BsTest
java -cp "$OUT" com.ghostide.app.CpTest
java -cp "$OUT" com.ghostide.app.AiTest
echo "JVM SUITES OK"
