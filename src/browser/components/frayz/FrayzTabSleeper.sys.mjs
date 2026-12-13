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

XPCOMUtils.defineLazyPreferenceGetter(
  lazy,
  "archiveDays",
  "frayz.tabarchive.days",
  0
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

  canSleep(tab, now = Date.now(), minAge = lazy.minutes * 60000) {
    if (
      now - tab.lastAccessed < minAge ||
      tab.hidden ||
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
    return !this.needsAttention(browser);
  },

  needsAttention(browser) {
    let global = browser.browsingContext?.currentWindowGlobal;
    return global?.hasBeforeUnload || global?.hasActivePeerConnections() ||
      lazy.webrtcUI.browserHasStreams(browser);
  },

  canArchive(tab, now = Date.now()) {
    if (lazy.archiveDays <= 0 || now - tab.lastAccessed < lazy.archiveDays * 86400000) {
      return false;
    }
    let browser = tab.linkedBrowser;
    if (browser && this.needsAttention(browser)) {
      return false;
    }
    return (
      !tab.hidden &&
      !tab.hasAttribute("busy") &&
      !tab.undiscardable &&
      !tab.selected &&
      !tab.multiselected &&
      !tab.pinned &&
      !tab.soundPlaying &&
      !tab.pictureinpicture &&
      !tab.closing &&
      !tab.group &&
      !tab.splitview
    );
  },

  sweep() {
    let sleep = lazy.enabled && lazy.minutes > 0;
    if (!sleep && lazy.archiveDays <= 0) {
      return 0;
    }
    let slept = 0;
    let now = Date.now();
    for (let win of lazy.BrowserWindowTracker.orderedWindows) {
      let gBrowser = win.gBrowser;
      if (!gBrowser || win.PrivateBrowsingUtils.isWindowPrivate(win)) {
        continue;
      }
      // Recently closed tabs only keeps this many per window. Entries older
      // than the archive period may be pushed out.
      let cutoff = now - lazy.archiveDays * 86400 * 1000;
      let room = 0;
      if (lazy.archiveDays > 0) {
        room =
          Services.prefs.getIntPref("browser.sessionstore.max_tabs_undo", 25) -
          win.SessionStore.getClosedTabDataForWindow(win).filter(
            closed => closed.closedAt > cutoff
          ).length;
      }
      for (let tab of Array.from(gBrowser.tabs)) {
        if (room > 0 && this.canArchive(tab, now)) {
          room--;
          gBrowser.removeTab(tab, { animate: false });
        } else if (
          sleep &&
          this.canSleep(tab, now) &&
          gBrowser.discardBrowser(tab)
        ) {
          slept++;
        }
      }
    }
    return slept;
  },
};
