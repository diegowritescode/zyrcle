#!/usr/bin/env bash
# Publishes an APK built by build-apk.sh as the repository's latest GitHub release, where the web's
# guide, its bar and the welcome emails download it (docs/adr/0051). Until the app is on Google Play,
# this is how anyone gets it.
#
#   apps/mobile/scripts/release-apk.sh dist-apk/zyrcle-preview-<sha>.apk "what changed, in Spanish"
#
# The asset is always named zyrcle.apk, so the link never changes:
#   https://github.com/diegowritescode/zyrcle/releases/latest/download/zyrcle.apk
# "latest" skips drafts and pre-releases, so every release here is a full one. The tag is
# android-<versionCode>: EAS raises the version code on every build (ADR 0043), so a tag names one
# APK and cannot be reused by another.
#
# Publishing is public and lasts: run it only with the owner's go-ahead.
set -euo pipefail

cd "$(dirname "$0")/.."
apk="${1:?usage: release-apk.sh <apk> <notes>}"
notes="${2:?say what changed, in Spanish: the release page is what people read before installing}"
[[ -f "$apk" ]] || { echo "no such file: $apk" >&2; exit 1; }

export ANDROID_HOME="${ANDROID_HOME:-/opt/homebrew/share/android-commandlinetools}"
tools="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)"

# The same key check build-apk.sh makes: an APK signed with another key would not install over the
# app, and a phone that uninstalls to make room loses its account's key.
expected_key="0f3637b0ac3a7d122edc6c45d4527ce56fead9434835b555c745714f7ab4107d"
certs="$("$tools/apksigner" verify --print-certs "$apk")"
if [[ "$certs" != *"SHA-256 digest: $expected_key"* ]]; then
  echo "not signed with Expo's key ($expected_key): refusing to publish it" >&2
  exit 1
fi
badging="$("$tools/aapt2" dump badging "$apk")"
version_code="$(sed -n "s/.*versionCode='\([0-9]*\)'.*/\1/p" <<<"$badging")"
version_name="$(sed -n "s/.*versionName='\([^']*\)'.*/\1/p" <<<"$badging")"
[[ -n "$version_code" ]] || { echo "could not read the version code" >&2; exit 1; }
# build-apk.sh names the file after the commit it came from.
sha="$(basename "$apk" .apk | sed -n 's/.*-\([0-9a-f]\{12\}\)$/\1/p')"

tag="android-$version_code"
dir="$(mktemp -d)"
trap 'rm -rf "$dir"' EXIT
cp "$apk" "$dir/zyrcle.apk"
sum="$(shasum -a 256 "$dir/zyrcle.apk" | cut -d' ' -f1)"

body="$(cat <<EOF
$notes

**Cómo instalarla:** desde el celular Android, descarga \`zyrcle.apk\` y ábrela. Si ya tienes la app,
instálala encima: no la desinstales primero, porque desinstalarla borra la llave de tu cuenta en ese
teléfono. La guía tiene el paso a paso: https://zyrcle.deviego.xyz/guia#instalar

- Versión $version_name, compilación $version_code${sha:+, del commit \`$sha\`}
- Firmada con la llave de Expo, SHA-256 \`$expected_key\`
- SHA-256 del archivo: \`$sum\`
- Red de pruebas (Avalanche Fuji): los saldos no tienen valor real.
EOF
)"

gh release create "$tag" "$dir/zyrcle.apk" \
  --repo diegowritescode/zyrcle \
  --title "App de Android · compilación $version_code" \
  --notes "$body" \
  --latest \
  ${sha:+--target "$(git rev-parse "$sha")"}

echo
echo "Published $tag. The download link now serves it:"
echo "  https://github.com/diegowritescode/zyrcle/releases/latest/download/zyrcle.apk"
