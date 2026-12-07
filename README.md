# Frayz

A private, fast, black and white desktop browser for Windows and Linux, built on Firefox.

[frayz.lol](https://frayz.lol) · [support@frayz.lol](mailto:support@frayz.lol) · Made by [AR](https://kingar1000.xyz)

Frayz is a Firefox fork maintained the same way as LibreWolf and Zen: this repository holds
only what makes Frayz different (branding, default settings, interface, components, patches and
build scripts). The Firefox source is downloaded at build time from a pinned, checksum-verified
release (see `upstream.env`).

![Frayz](docs/frayz.png)

| New tab | Command palette (Ctrl+E) | Welcome page |
| --- | --- | --- |
| ![New tab page](docs/newtab.png) | ![Command palette](docs/palette.png) | ![Welcome page](docs/welcome.png) |

## What is different from Firefox

**Privacy and security**
- Frayz Shields: ad and tracker blocking built into the network stack. It uses Firefox's native
  Rust `adblock` engine (the engine Brave develops) with EasyList, EasyPrivacy and Peter Lowe's
  list. Lists ship with each build and refresh in the background every 4 days. No extension needed.
- Cosmetic filtering from the same lists hides the empty boxes blocked ads leave behind, in
  pages and frames, and collapses ad slots that were left empty.
- Shields dashboard (`about:shields`): totals, the last 7 days and the most-blocked sites, kept
  on the device. Add your own filter lists (https only) and your own rules there.
- Search suggestions, the region lookup, connectivity and captive-portal checks, remote download
  checks and Mozilla's experiment and ad feeds are off by default.
- Strict Enhanced Tracking Protection, total cookie protection, bounce tracking protection,
  tracking-parameter stripping, fingerprinting protection, Global Privacy Control.
- HTTPS-only mode, WebRTC IP leak protection, no speculative connections or link prefetching.
- No telemetry, studies, crash report upload, sponsored content, or built-in AI features.
- Per-site control: pause or resume blocking for a site from the shield panel in the sidebar.

**Interface**
- One sidebar holds navigation, the address bar, pinned sites and vertical tabs; nothing sits
  above the page. Collapsing the sidebar returns the toolbar to the top.
- The address bar opens as a centred command palette. Ctrl+E opens a second palette for actions
  and open tabs.
- Workspaces: separate sets of tabs, switched from the bar above the shield panel. Pinned tabs
  show in every workspace.
- Split view shows two pages side by side.
- A welcome page (`about:frayz`) opens once on a new profile.
- Each tab shows how many requests it blocked, and a panel under the tabs shows the count for
  the current site. The new tab page shows the running total.
- Pure black and white theme that follows the system light/dark setting.
- Short, eased transitions that respect the system reduced-motion setting.

**Performance**
- Tab sleeping: background tabs unused for 20 minutes are unloaded and restore on click
  (`frayz.tabsleep.minutes`, `frayz.tabsleep.enabled`). Pinned tabs and tabs playing audio,
  in a call or in picture-in-picture are never put to sleep. Optionally, tabs unused for a set
  number of days are closed (`frayz.tabarchive.days`, off by default).
- Fewer content processes, lazy session restore, and no telemetry or experiment services
  running in the background.
- Blocking ads and trackers before they load also saves memory and CPU on most pages.

The engine itself is Firefox's Gecko, which is already written in C++ and Rust.

Measured on Linux x86-64 against stock Firefox of the same version (153.8.0esr), fresh profiles,
the same six sites (The Verge, CNN, Speedtest, IMDb, Wikipedia, YouTube) opened at once, read
after 60 seconds, two runs each:

| | Memory (PSS) | Processes | CPU time |
| --- | --- | --- | --- |
| Firefox 153.8.0esr | 2.9 GB | 62 | 51-56 s |
| Frayz | 1.6 GB | 16 | 22 s |
| Frayz after background tabs sleep | 0.7 GB | 10 | |

Most of the difference comes from ads and trackers never loading. No comparison against Brave
or other browsers has been made.

Known limits: cosmetic filtering skips procedural filters (`:has-text` and similar), and the
interface text added by Frayz is English only.

## Building

Requirements: about 40 GB of free disk, 16 GB of RAM, Python 3.9+, git, curl.

```sh
scripts/fetch.sh          # download and verify the pinned Firefox source
scripts/apply.sh          # apply Frayz patches, files and filter lists
scripts/bootstrap.sh      # first time only: install Mozilla's build toolchain
scripts/build.sh linux    # or linux-release (LTO, slower build, faster browser)
scripts/run.sh
scripts/package.sh linux  # writes the archive to dist/
```

### Windows

Build on Windows 10/11 x64 from the [MozillaBuild](https://wiki.mozilla.org/MozillaBuild) shell:

```sh
scripts/fetch.sh && scripts/apply.sh && scripts/bootstrap.sh
scripts/build.sh windows
scripts/package.sh windows   # zip and installer in dist/
```

The Windows configuration has not yet been built or run; only Linux has been verified. Its
configure step also passes when cross-compiling from Linux (needs `msitools` and
`rustup target add x86_64-pc-windows-msvc`), but nothing has been compiled that way.

### Releases and updates

```sh
FRAYZ_UPDATE_KEY=/path/to/primary.key scripts/release.sh 1.5.0-beta
```

This writes the tar.xz, .deb, .rpm, .AppImage and the signed update file to `dist/`, and the
update manifest to `website/updates/`. It needs `dpkg-deb`, `rpmbuild`, `appimagetool`,
`openssl` and the `mar` Python package.

Frayz checks `frayz.lol/updates/` once a day and installs updates with Firefox's updater. An
update is accepted only if it is signed with the key matching the certificates in
`src/toolkit/mozapps/update/updater/`; the private key is not in this repository. Self-update
applies to the tar.xz install. The .deb, .rpm and AppImage builds have it switched off and are
updated by installing the newer package.

## Layout

| Path | Purpose |
| --- | --- |
| `upstream.env` | Pinned Firefox version and SHA-256 |
| `mozconfigs/` | Build configurations per platform |
| `patches/` | Changes to existing Firefox files, one patch per file |
| `src/` | New files, copied over the Firefox tree |
| `src/browser/app/profile/frayz.js` | Default settings |
| `src/browser/themes/shared/frayz/` | Interface theme |
| `src/browser/components/frayz/` | Shields, dashboard, cosmetic filtering, workspaces, tab sleeping, command palette, welcome page |
| `src/browser/branding/frayz/` | Name, icons, installer art (`scripts/gen-branding.py`) |
| `src/toolkit/mozapps/update/updater/` | Update signing certificates |
| `scripts/` | Fetch, apply, build, run, package, release |

To change an existing Firefox file, edit it in `build/firefox-*/` and run
`scripts/export-patches.sh`.

## Contributing

Bug reports and pull requests are welcome. Keep changes to Firefox files as small as possible,
one patch per file, so they stay easy to rebase onto new Firefox releases.

## License

Frayz's own code is under the Mozilla Public License 2.0, like Firefox. Filter lists are
downloaded at build time and keep their own licenses (EasyList/EasyPrivacy: GPLv3 or CC BY-SA 3.0;
Peter Lowe's list: McRae GPL). The Mozilla Public License does not cover Mozilla's trademarks, so
the build replaces the Firefox and Mozilla logos, mascots, product artwork and bundled new-tab
wallpapers in the source tree with blanks (`scripts/scrub-assets.txt`). Frayz is not affiliated with or endorsed by Mozilla.

Firefox and Mozilla are trademarks of the Mozilla Foundation. Frayz uses them only to say what it
is built on. Firefox-branded features are renamed or switched off (Firefox View, Labs, Suggest,
Relay, Mozilla accounts and Sync, Mozilla VPN and Monitor promotions, telemetry). What still
points at Mozilla: the `Firefox/153.0` user-agent token (sites need it), help pages on
frayz.lol that link on to Mozilla's guides for features inherited from Firefox, and extensions
from addons.mozilla.org.
