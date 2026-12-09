#!/usr/bin/env bash
# Usage: FRAYZ_UPDATE_KEY=/path/to/primary.key scripts/make-update.sh <version> [linux|windows]
# Normally run by scripts/release.sh. Builds the signed complete update (.mar) in
# dist/ and writes the update manifest the browser polls into website/updates/.
# Needs openssl and the "mar" Python package (pip install mar).
. "$(dirname "$0")/common.sh"

version="$1"
key="${FRAYZ_UPDATE_KEY:?set FRAYZ_UPDATE_KEY to the update signing key}"
platform="${2:-linux}"
case "$platform" in
  linux) obj="$FRAYZ_TREE/obj-frayz"; binary=frayz; target="Linux_x86_64-gcc3"; suffix="linux-x86_64" ;;
  windows) obj="$FRAYZ_TREE/obj-frayz-win"; binary=xul.dll; target="WINNT_x86_64-msvc-x64"; suffix="win64" ;;
  *) echo "Unknown platform: $platform" >&2; exit 1 ;;
esac
app="$obj/dist/frayz"
ini() { sed -n "s/^$1=//p" "$app/application.ini" | head -1; }
app_version="$(ini Version)"
build_id="$(ini BuildID)"
grep -aq "$build_id" "$app/$binary" ||
  { echo "Build ID $build_id is not the one compiled into the browser; use scripts/release.sh" >&2; exit 1; }
channel="$(sed -n 's/^ACCEPTED_MAR_CHANNEL_IDS=//p' "$app/update-settings.ini")"
name="frayz-$version-$suffix.complete.mar"
out="$FRAYZ_ROOT/dist"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir -p "$out"

MAR="$obj/dist/host/bin/mar" MOZ_PRODUCT_VERSION="$app_version" MAR_CHANNEL_ID="$channel" \
  "$FRAYZ_TREE/tools/update-packaging/make_full_update.sh" "$work/unsigned.mar" "$app"

mar --hash sha384 "$work/unsigned.mar" | base64 -d > "$work/digest"
openssl pkeyutl -sign -inkey "$key" -pkeyopt digest:sha384 -in "$work/digest" -out "$work/sig"
mar --add-signature "$work/unsigned.mar" "$out/$name" "$work/sig"
openssl x509 -inform DER -pubkey -noout -out "$work/pub.pem" \
  -in "$FRAYZ_ROOT/src/toolkit/mozapps/update/updater/release_primary.der"
mar -k "$work/pub.pem" -v "$out/$name" | grep -q "Verification OK" ||
  { echo "Signature does not match release_primary.der" >&2; exit 1; }

manifest="$FRAYZ_ROOT/website/updates/release/$target/update.xml"
mkdir -p "$(dirname "$manifest")"
cat > "$manifest" <<XML
<?xml version="1.0" encoding="UTF-8"?>
<updates>
  <update type="minor" displayVersion="$version" appVersion="$app_version" platformVersion="$app_version" buildID="$build_id" detailsURL="https://github.com/KingAR1000/Frayz/releases/tag/v$version">
    <patch type="complete" URL="https://github.com/KingAR1000/Frayz/releases/download/v$version/$name" hashFunction="sha512" hashValue="$(sha512sum "$out/$name" | cut -d' ' -f1)" size="$(stat -c %s "$out/$name")"/>
  </update>
</updates>
XML
echo "Wrote $out/$name and $manifest"
