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
