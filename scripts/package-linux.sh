#!/usr/bin/env bash
# Usage: scripts/package-linux.sh <frayz tarball> <version>
# Repackages the Linux tarball as .deb, .rpm and .AppImage in dist/.
# Needs dpkg-deb, rpmbuild and appimagetool (or APPIMAGETOOL=/path/to/it).
. "$(dirname "$0")/common.sh"

tarball="$(realpath "$1")"
version="$2"
# Package managers order "1.1.0~beta" before "1.1.0".
pkgver="${version/-/\~}"
out="$FRAYZ_ROOT/dist"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir -p "$out"

desktop() {
  cat <<DESKTOP
[Desktop Entry]
Type=Application
Name=Frayz
GenericName=Web Browser
Comment=Private, fast browser with built-in ad and tracker blocking
Exec=$1 %u
Icon=frayz
Terminal=false
Categories=Network;WebBrowser;
MimeType=text/html;text/xml;application/xhtml+xml;x-scheme-handler/http;x-scheme-handler/https;
StartupNotify=true
StartupWMClass=frayz
Actions=new-window;new-private-window;

[Desktop Action new-window]
Name=New Window
Exec=$1 --new-window %u

[Desktop Action new-private-window]
Name=New Private Window
Exec=$1 --private-window %u
DESKTOP
}

# The package manager or a new AppImage replaces these installs, so the
# built-in updater is switched off for them.
no_self_update() {
  mkdir -p "$1/distribution"
  echo '{"policies": {"DisableAppUpdate": true}}' > "$1/distribution/policies.json"
}

# System layout shared by .deb and .rpm.
root="$work/root"
mkdir -p "$root/opt" "$root/usr/bin" "$root/usr/share/applications"
tar -xf "$tarball" -C "$root/opt"
no_self_update "$root/opt/frayz"
ln -s /opt/frayz/frayz "$root/usr/bin/frayz"
desktop frayz > "$root/usr/share/applications/frayz.desktop"
for size in 16 32 48 64 128; do
  dir="$root/usr/share/icons/hicolor/${size}x${size}/apps"
  mkdir -p "$dir"
  cp "$root/opt/frayz/browser/chrome/icons/default/default$size.png" "$dir/frayz.png"
done

deb="$work/deb"
cp -a "$root" "$deb"
mkdir "$deb/DEBIAN"
cat > "$deb/DEBIAN/control" <<CONTROL
Package: frayz
Version: $pkgver
Architecture: amd64
Maintainer: Frayz <support@frayz.lol>
Installed-Size: $(du -sk "$root" | cut -f1)
Depends: libgtk-3-0 | libgtk-3-0t64, libasound2 | libasound2t64, libx11-xcb1, libxtst6
Provides: www-browser, gnome-www-browser
Section: web
Priority: optional
Homepage: https://frayz.lol
Description: Private, fast browser with built-in ad and tracker blocking
 Frayz is a black and white browser built on Firefox.
CONTROL
dpkg-deb --root-owner-group -Zxz --build "$deb" "$out/frayz-$version-linux-amd64.deb"

cat > "$work/frayz.spec" <<SPEC
Name: frayz
Version: $pkgver
Release: 1
Summary: Private, fast browser with built-in ad and tracker blocking
License: MPL-2.0
URL: https://frayz.lol
AutoReqProv: no
Requires: gtk3, alsa-lib, libXtst
%define _build_id_links none
%define __strip /bin/true
%define debug_package %{nil}
%description
Frayz is a black and white browser built on Firefox.
%install
cp -a "$root/." %{buildroot}/
%files
/opt/frayz
/usr/bin/frayz
/usr/share/applications/frayz.desktop
/usr/share/icons/hicolor/*/apps/frayz.png
SPEC
rpmbuild -bb --quiet --target x86_64 --define "_topdir $work/rpm" --define "_rpmdir $work/rpmout" "$work/frayz.spec"
cp "$work"/rpmout/x86_64/*.rpm "$out/frayz-$version-linux-x86_64.rpm"

app="$work/Frayz.AppDir"
mkdir -p "$app"
tar -xf "$tarball" -C "$app" --strip-components=1
no_self_update "$app"
desktop frayz > "$app/frayz.desktop"
cp "$app/browser/chrome/icons/default/default128.png" "$app/frayz.png"
cat > "$app/AppRun" <<'APPRUN'
#!/bin/sh
exec "$(dirname "$(readlink -f "$0")")/frayz" "$@"
APPRUN
chmod +x "$app/AppRun"
ARCH=x86_64 "${APPIMAGETOOL:-appimagetool}" --appimage-extract-and-run "$app" "$out/frayz-$version-linux-x86_64.AppImage"

ls -lh "$out"
