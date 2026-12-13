/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

{
  const { MigrationUtils } = ChromeUtils.importESModule(
    "resource:///modules/MigrationUtils.sys.mjs"
  );
  const { ShellService } = ChromeUtils.importESModule(
    "moz-src:///browser/components/shell/ShellService.sys.mjs"
  );
  const chromeWindow = window.browsingContext.topChromeWindow;
  const links = [...document.querySelectorAll("nav a")];
  function showPage() {
    let active = links.find(link => link.hash == location.hash) ?? links[0];
    for (let link of links) {
      let current = link == active;
      link.setAttribute("aria-current", current ? "page" : "false");
      document.getElementById(link.hash.slice(1)).hidden = !current;
    }
    document.title = `${active.textContent} · Frayz Hub`;
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", showPage);
  showPage();

  const options = {
    compact: "frayz.sidebar.compact",
    rounded: "frayz.sidebar.rounded",
    quiet: "frayz.sidebar.quiet",
    autohide: "frayz.sidebar.autohide",
    clock: "frayz.home.clock",
    stats: "frayz.home.stats",
    art: "frayz.home.art",
    shortcuts: "browser.newtabpage.activity-stream.feeds.topsites",
  };
  let prefs = Services.prefs;
  function sync() {
    for (let [id, pref] of Object.entries(options)) {
      let input = document.getElementById(id);
      input.disabled = prefs.prefIsLocked(pref);
      if (id == "art") {
        input.value = prefs.getStringPref(pref, "contour");
      } else {
        input.checked = prefs.getBoolPref(pref, false);
      }
    }
  }
  for (let [id, pref] of Object.entries(options)) {
    let input = document.getElementById(id);
    input.addEventListener("change", () => {
      if (id == "art") {
        prefs.setStringPref(pref, input.value);
      } else {
        prefs.setBoolPref(pref, input.checked);
      }
    });
  }
  document.getElementById("reset").addEventListener("click", () => {
    for (let pref of Object.values(options)) {
      if (!prefs.prefIsLocked(pref)) {
        prefs.clearUserPref(pref);
      }
    }
    sync();
  });
  document.getElementById("preview").addEventListener("click", () => {
    chromeWindow.openTrustedLinkIn("about:newtab", "tab");
  });
  window.addEventListener("focus", sync);
  sync();

  document.getElementById("import").addEventListener("click", () => {
    MigrationUtils.showMigrationWizard(chromeWindow, {
      entrypoint: MigrationUtils.MIGRATION_ENTRYPOINTS.UNKNOWN,
    });
  });

  document.getElementById("settings").addEventListener("click", () => {
    chromeWindow.openPreferences();
  });

  document.getElementById("shields").addEventListener("click", () => {
    window.location.href = "about:shields";
  });

  document.getElementById("start").addEventListener("click", () => {
    window.location.href = "about:home";
  });

  let makeDefault = document.getElementById("default");
  let isDefault = true;
  try {
    isDefault = ShellService.isDefaultBrowser(false);
  } catch (e) {}
  makeDefault.hidden = isDefault;
  makeDefault.addEventListener("click", async () => {
    await ShellService.setDefaultBrowser(false);
    makeDefault.hidden = true;
  });
}
