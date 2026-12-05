/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { XPCOMUtils } from "resource://gre/modules/XPCOMUtils.sys.mjs";

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  BrowserWindowTracker: "resource:///modules/BrowserWindowTracker.sys.mjs",
  webrtcUI: "resource:///modules/webrtcUI.sys.mjs",
});

XPCOMUtils.defineLazyPreferenceGetter(
  lazy,
  "enabled",
  "frayz.tabsleep.enabled",
  true
);
XPCOMUtils.defineLazyPreferenceGetter(
  lazy,
  "minutes",
  "frayz.tabsleep.minutes",
  20
);

const CHECK_INTERVAL_MS = 60 * 1000;

/**
 * Unloads background tabs that have not been looked at for a while, so their
 * content processes and memory are released. A sleeping tab stays in the tab
 * list and reloads where it was when selected again.
 */
export const FrayzTabSleeper = {
  _timer: null,

  init() {
    if (this._timer) {
      return;
    }
    this._timer = Cc["@mozilla.org/timer;1"].createInstance(Ci.nsITimer);
    this._timer.initWithCallback(
      () => this.sweep(),
      CHECK_INTERVAL_MS,
      Ci.nsITimer.TYPE_REPEATING_SLACK_LOW_PRIORITY
    );
  },

  canSleep(tab, now = Date.now()) {
    if (
      tab.selected ||
      tab.multiselected ||
      tab.pinned ||
      tab.undiscardable ||
      tab.soundPlaying ||
      tab.pictureinpicture ||
      tab.closing ||
      !tab.linkedPanel ||
      tab.hasAttribute("busy") ||
      tab.splitview
    ) {
      return false;
    }
    let browser = tab.linkedBrowser;
    let uri = browser?.currentURI;
    if (!uri || !(uri.schemeIs("http") || uri.schemeIs("https"))) {
      return false;
    }
    if (
      lazy.webrtcUI.browserHasStreams(browser) ||
      browser.browsingContext?.currentWindowGlobal?.hasActivePeerConnections()
    ) {
      return false;
    }
    return now - tab.lastAccessed >= lazy.minutes * 60 * 1000;
  },

  sweep() {
    if (!lazy.enabled || lazy.minutes <= 0) {
      return 0;
    }
    let slept = 0;
    let now = Date.now();
    for (let win of lazy.BrowserWindowTracker.orderedWindows) {
      let gBrowser = win.gBrowser;
      if (!gBrowser) {
        continue;
      }
      for (let tab of gBrowser.tabs) {
        if (this.canSleep(tab, now) && gBrowser.discardBrowser(tab)) {
          slept++;
        }
      }
    }
    return slept;
  },
};
