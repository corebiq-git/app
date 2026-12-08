#!/usr/bin/env bash
set -euo pipefail

if ! command -v gradle >/dev/null 2>&1; then
  echo "Gradle is not installed. Open this folder in Android Studio or install Gradle 9.6.0."
  exit 1
fi

gradle --no-daemon :app:assembleDebug
mkdir -p output
cp app/build/outputs/apk/debug/app-debug.apk output/CM-Browser-Pro-debug.apk
echo "APK created at output/CM-Browser-Pro-debug.apk"
