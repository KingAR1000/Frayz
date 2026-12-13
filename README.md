# Frayz V2 Beta

A sidebar-first desktop browser for Windows and Linux, built on Firefox ESR 153.9.0.
This is a beta. Back up your profile before upgrading and [report issues](https://github.com/KingAR1000/Frayz/issues).

[frayz.lol](https://frayz.lol) · [support@frayz.lol](mailto:support@frayz.lol) · Made by [AR](https://kingar1000.xyz)

Frayz is a Firefox fork maintained the same way as LibreWolf and Zen: this repository holds
only what makes Frayz different (branding, default settings, interface, components, patches and
build scripts). The Firefox source is downloaded at build time from a pinned, checksum-verified
release (see `upstream.env`).

![Frayz](docs/frayz.png)

| New tab | Command palette (Ctrl+E) | Customize |
| --- | --- | --- |
| ![New tab page](docs/newtab.png) | ![Command palette](docs/palette.png) | ![Customize Frayz](docs/customize.png) |

| Welcome | Shields dashboard |
| --- | --- |
| ![Welcome page](docs/welcome.png) | ![Shields dashboard](docs/shields.png) |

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
- Per-site controls in the shield panel: pause blocking, set cookies (allow, session only,
  block), scripts (allow, block) and the fingerprinting protection level for the current site.

**Frayz Hub and tab tools**
- Open **Hub** in the sidebar to customize tab density, corners, blocking counts and auto-hide.
  Choose Contour, Wing or Plain for new tabs, with optional time, date, shortcuts and totals.
- Use **Tidy** to sleep background tabs or close duplicate addresses in the visible workspace.
  Review the count before confirming. Pages at the same address can have different unsaved
  changes. Pinned, playing, selected, split and active call tabs are protected.
- Press **Ctrl+E** and type `@` to limit results to tabs or `>` for commands. Move an
  ungrouped tab between workspaces, switch by name or copy visible web links to your clipboard.
- Find offline Terms, Privacy and Credits in `about:frayz` or via the About dialog.

**Interface**
- One sidebar holds navigation, the address bar, pinned sites and vertical tabs; nothing sits
  above the page. Collapsing the sidebar returns the toolbar to the top.
- The address bar opens as a centred command palette. Ctrl+E opens a second palette for actions
  and open tabs.
- Workspaces: separate sets of tabs, switched from the bar above the shield panel, each with
  an optional accent colour and light or dark look. Pinned tabs show in every workspace as a
  four-column icon grid.
- Auto-hide: the sidebar can stay off screen and slide in when the pointer reaches the window
  edge.
- Peek: Shift-click a link to open it in a floating card; keep it as a tab or close it.
- Media controls: when a background tab plays sound, the sidebar shows play/pause, mute and a
  jump to that tab.
- Split view shows two pages side by side.
- The Hub tour opens once on a new profile.
- Each tab shows how many requests it blocked, and a panel under the tabs shows the count for
  the current site. The new tab page shows the running total.
- Pure black and white theme that follows the system light/dark setting.
- Short, eased transitions that respect the system reduced-motion setting.

**Performance**
- Tab sleeping: background tabs unused for 20 minutes are unloaded and restore on click
  (`frayz.tabsleep.minutes`, `frayz.tabsleep.enabled`). Pinned tabs and tabs playing audio,
  in a call or in picture-in-picture are never put to sleep. Automatic cleanup skips hidden tabs
  and private windows. Optionally, tabs unused for a set
  number of days are closed (`frayz.tabarchive.days`, off by default).
- Release builds use link-time and profile-guided optimisation.
- Fewer content processes, lazy session restore, and no telemetry or experiment services
  running in the background.
- Frayz skips hidden new-tab counters, avoids repeated scans during page load and reads
  workspace settings once per tab visibility pass instead of once for every tab.

The engine itself is Firefox's Gecko, which is already written in C++ and Rust.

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

The Windows installer and zip are cross-compiled on Linux (needs `msitools` and
`rustup target add x86_64-pc-windows-msvc`; `scripts/bootstrap.sh` fetches the Windows SDK):

```sh
scripts/build.sh windows-release
scripts/package.sh windows-release   # zip and installer in dist/
```

The installer is not code-signed. `.github/workflows/windows-smoke.yml` checks installation,
startup and uninstallation on Windows Server. Building from the MozillaBuild
shell on Windows itself has not been tried.

### Releases and updates

```sh
FRAYZ_UPDATE_KEY=/path/to/primary.key scripts/release.sh 2.0.0-beta
```

This writes the tar.xz, .deb, .rpm, .AppImage and the signed update file to `dist/`, and the
update manifest to `website/updates/`. With `FRAYZ_WINDOWS=1` it also builds the Windows
installer, zip and update. It needs `dpkg-deb`, `rpmbuild`, `appimagetool`,
`openssl` and the `mar` Python package.

### Profile-guided builds

Release builds use cross-language LTO and, when a profile is supplied, profile-guided
optimisation for both the C++ and the Rust code. rustc must use the same LLVM version as
Mozilla's clang, so `mozconfigs/common` selects Rust 1.94.1
(`rustup toolchain install 1.94.1 -t x86_64-pc-windows-msvc`).

```sh
scripts/build.sh linux-pgo-generate                      # instrumented build in obj-frayz-pgo
T=build/firefox-153.9.0; python3 scripts/ci/pgo-train.py $T/obj-frayz-pgo/dist/bin/frayz $T profraw/
~/.mozbuild/clang/bin/llvm-profdata merge -o pgo/linux.profdata profraw/*.profraw
FRAYZ_PGO_DIR=$PWD/pgo scripts/release.sh 2.0.0-beta    # uses pgo/linux.profdata and pgo/windows.profdata
```

The training run loads the pages of Firefox's own PGO corpus (`build/pgo/index.html`). For
Windows, `windows-pgo-generate` is cross-built and packaged the same way and
`.github/workflows/windows-pgo.yml` runs the training on a Windows runner and uploads the
`.profraw` files. Mozilla also publishes the profiles of its own builds of the same source
revision on Taskcluster; V2 Beta uses those. Without `FRAYZ_PGO_DIR` the release configs build with LTO only.

Frayz checks `frayz.lol/updates/` once a day and installs updates with Firefox's updater. An
update is accepted only if it is signed with the key matching the certificates in
`src/toolkit/mozapps/update/updater/`; the private key is not in this repository. Self-update
applies to Windows and the Linux tar.xz install. The .deb, .rpm and AppImage builds have it switched off and are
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

Run `node --test scripts/ci/tab-tools.test.mjs` to check tab eligibility and cleanup.
After editing the website's Privacy or Terms text, run `python3 scripts/sync-legal.py`
to refresh the offline copies. The release script checks for drift.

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
