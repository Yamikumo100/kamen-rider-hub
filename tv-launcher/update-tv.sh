#!/usr/bin/env bash
# Builds TV Home and installs it on the TV.
#
#   bash tv-launcher/update-tv.sh          build + install once
#   bash tv-launcher/update-tv.sh --watch  keep running; rebuild + install
#                                                            every time a project file changes
# Stop watch mode with Ctrl+C.

TV="${TV:-192.168.1.249:5555}"   # the TV adb address (override: TV=ip:port bash update-tv.sh)
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT="$ROOT"
APK="$PROJECT/app/build/outputs/apk/debug/app-debug.apk"

say()  { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
fail() { printf '\n\033[1;31m!! %s\033[0m\n' "$*"; }

# --- Find Gradle 8.7 (Android Studio already downloaded it) ---
GRADLE="$(ls -d "$HOME"/.gradle/wrapper/dists/gradle-8.7-bin/*/gradle-8.7/bin/gradle 2>/dev/null | head -1)"
[ -z "$GRADLE" ] && GRADLE="$(command -v gradle)"
if [ -z "$GRADLE" ]; then fail "Couldn't find Gradle. Build once from Android Studio, then try again."; exit 1; fi

# --- Find Java 17-21 (Gradle 8.7 can't run on anything newer) ---
# Android Studio builds this project with ~/.jdks/jbr-21.x, so try that first.
java_major() { "$1/bin/java" -version 2>&1 | head -1 | sed -E 's/.*version "([0-9]+).*/\1/'; }
JAVA_HOME_FOUND=""
for j in "$HOME"/.jdks/jbr-21* "$HOME"/.jdks/* \
         "$HOME"/Downloads/android-studio*/android-studio/jbr "$HOME"/android-studio/jbr \
         /opt/android-studio/jbr /usr/lib/jvm/*; do
  [ -x "$j/bin/java" ] || continue
  v="$(java_major "$j")"
  if [ -n "$v" ] && [ "$v" -ge 17 ] && [ "$v" -le 21 ]; then JAVA_HOME_FOUND="$j"; break; fi
done
if [ -z "$JAVA_HOME_FOUND" ]; then fail "Couldn't find Java 17-21. In Android Studio: Settings > Build Tools > Gradle > Gradle JDK."; exit 1; fi
export JAVA_HOME="$JAVA_HOME_FOUND"
export PATH="$JAVA_HOME/bin:$PATH"
echo "Using Java: $JAVA_HOME"

# --- Find adb ---
ADB="$(command -v adb)"
[ -z "$ADB" ] && ADB="$(ls "$HOME"/Android/Sdk/platform-tools/adb "$HOME"/Downloads/platform-tools*/platform-tools/adb 2>/dev/null | head -1)"
if [ -z "$ADB" ]; then fail "Couldn't find adb."; exit 1; fi

build_and_install() {
  say "Building ($(date +%H:%M:%S))"
  ( cd "$PROJECT" && "$GRADLE" --quiet assembleDebug ) || { fail "Build failed. Copy the error above and paste it to Claude."; return 1; }

  say "Connecting to the TV"
  "$ADB" connect "$TV" >/dev/null 2>&1
  if ! "$ADB" -s "$TV" get-state >/dev/null 2>&1; then
    fail "Can't reach the TV at $TV. Is it on, and is wireless debugging still enabled?"; return 1
  fi

  say "Installing"
  "$ADB" -s "$TV" install -r "$APK" || { fail "Install failed (message above)."; return 1; }

  say "Restarting the launcher"
  "$ADB" -s "$TV" shell am force-stop com.myhome.tvlauncher
  "$ADB" -s "$TV" shell am start -n com.myhome.tvlauncher/.MainActivity >/dev/null
  say "Done. Check the TV."
}

# Fingerprint of every source file, so watch mode notices any change
fingerprint() {
  find "$PROJECT/app/src" "$PROJECT/app/build.gradle.kts" -type f -printf '%p %T@ %s\n' 2>/dev/null | sort | md5sum
}

build_and_install

if [ "$1" = "--watch" ]; then
  say "Watching for changes. Leave this window open; Ctrl+C to stop."
  last="$(fingerprint)"
  while true; do
    sleep 3
    now="$(fingerprint)"
    if [ "$now" != "$last" ]; then
      sleep 2            # let all files finish arriving
      last="$(fingerprint)"
      build_and_install
    fi
  done
fi
