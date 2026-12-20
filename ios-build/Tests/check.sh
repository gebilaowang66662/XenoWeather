#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
build=${DERIVED_DATA:-"$tmp/DerivedData"}
xcodebuild -quiet -project XenoWeather.xcodeproj -scheme XenoWeather \
  -configuration Debug -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath "$build" CODE_SIGNING_ALLOWED=NO build
app="$build/Build/Products/Debug-iphonesimulator/XenoWeather.app"
test -x "$app/XenoWeather"
for item in index.html js css assets; do
  diff -qr -x .DS_Store "../$item" "$app/Web/$item"
done
xcrun --sdk macosx swiftc -module-cache-path "$tmp/modules" \
  XenoWeather/WeatherClient.swift Tests/main.swift -o "$tmp/check"
"$tmp/check" "$app"
