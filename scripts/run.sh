#!/usr/bin/env bash
# Quiet dev tasks: one line per step, full output only for a step that fails.
# Usage: scripts/run.sh check | apk | aab | phone | debug | pr <number>
set -uo pipefail
cd "$(dirname "$0")/.."
export JAVA_HOME="${JOULE_JAVA_HOME:-$HOME/Android/jdk}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
ADB="$ANDROID_HOME/platform-tools/adb"
APK=android/app/build/outputs/apk/release/app-release.apk
APP_ID=app.joule.tracker
LOGS="$(mktemp -d)"
trap 'rm -rf "$LOGS"' EXIT

step() { # step <name> <command...>
  local name=$1 start=$SECONDS; shift
  if "$@" >"$LOGS/$name" 2>&1; then
    echo "ok   $name ($((SECONDS - start))s)"
  else
    echo "FAIL $name"; tail -n 40 "$LOGS/$name"; return 1
  fi
}

check() { # typecheck, tests and web build, in parallel
  local pids=() failed=0 pid
  step typecheck npm run -s typecheck & pids+=($!)
  step test npm test -s & pids+=($!)
  step build npm run -s bundle & pids+=($!)
  for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
  return "$failed"
}

apk() {
  check && step sync npx cap sync android &&
    step gradle ./android/gradlew -p android --parallel --build-cache assembleRelease
}

play_key() { # the upload key for Google Play, outside of the repository. Keep a copy of this folder!
  local dir="$HOME/.joule" password
  [ -f "$dir/play-upload.properties" ] && return
  mkdir -p "$dir" && chmod 700 "$dir" && password=$(openssl rand -hex 24) &&
    KEY_PASSWORD=$password "$JAVA_HOME/bin/keytool" -genkeypair -keystore "$dir/play-upload.jks" -storetype PKCS12 -alias upload \
      -keyalg RSA -keysize 4096 -validity 10950 -dname CN=Joule -storepass:env KEY_PASSWORD &&
    (umask 077; printf 'storeFile=%s\nalias=upload\npassword=%s\n' "$dir/play-upload.jks" "$password" >"$dir/play-upload.properties") &&
    chmod 600 "$dir/play-upload.jks"
}

aab() { # the signed bundle for Google Play
  check && step key play_key && step sync npx cap sync android &&
    step gradle ./android/gradlew -p android --parallel --build-cache bundlePlay &&
    ls -lh android/app/build/outputs/bundle/play/app-play.aab | awk '{print $5, $9}'
}

phone() {
  [ "$("$ADB" get-state 2>/dev/null)" = device ] ||
    { echo "FAIL no single authorized phone on adb (USB debugging on?)"; return 1; }
  # -r keeps the app's data
  apk && step install "$ADB" install -r "$APK" &&
    step compile "$ADB" shell cmd package compile -m speed -f "$APP_ID" &&
    step launch "$ADB" shell am start -W -n "$APP_ID/.MainActivity"
}

debug() { # the same app and data on the phone, readable by scripts/ui/phone.mjs; end with `phone`
  local config=android/app/src/main/assets/capacitor.config.json
  step build npm run -s bundle && step sync npx cap sync android &&
    node -e 'const f=require("fs"),p=process.argv[1],c=JSON.parse(f.readFileSync(p));(c.android??={}).webContentsDebuggingEnabled=true;f.writeFileSync(p,JSON.stringify(c))' "$config" &&
    step gradle ./android/gradlew -p android --parallel --build-cache assembleRelease &&
    step install "$ADB" install -r "$APK" &&
    step compile "$ADB" shell cmd package compile -m speed -f "$APP_ID"
}

pr() { # check out a PR and test it; never merges. Runs the PR's code.
  [ -n "${1:-}" ] || { echo "usage: npm run pr -- <number>"; return 1; }
  [ -z "$(git status --porcelain)" ] || { echo "FAIL working tree not clean"; return 1; }
  gh pr view "$1" --json title,author,mergeStateStatus,reviewDecision,additions,deletions \
    --jq '"\(.title) by \(.author.login) +\(.additions) -\(.deletions) \(.mergeStateStatus) \(.reviewDecision)"' &&
    step checkout gh pr checkout "$1" &&
    step deps npm ci --ignore-scripts && check
}

case "${1:-}" in
  check | apk | aab | phone | debug | pr) "$@" ;;
  *) echo "usage: scripts/run.sh check | apk | aab | phone | debug | pr <number>"; exit 1 ;;
esac
