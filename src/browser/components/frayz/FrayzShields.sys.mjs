/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  ContentBlockingAllowList:
    "resource://gre/modules/ContentBlockingAllowList.sys.mjs",
  FrayzCosmetics: "moz-src:///browser/components/frayz/FrayzCosmetics.sys.mjs",
  FrayzPalette: "moz-src:///browser/components/frayz/FrayzPalette.sys.mjs",
});

const LISTS = [
  {
    id: "easylist",
    url: "https://easylist.to/easylist/easylist.txt",
  },
  {
    id: "easyprivacy",
    url: "https://easylist.to/easylist/easyprivacy.txt",
  },
  {
    id: "peterlowe",
    url: "https://pgl.yoyo.org/adservers/serverlist.php?hostformat=adblockplus&showintro=1&mimetype=plaintext",
  },
];

const PREF_ENABLED = "privacy.trackingprotection.content.protection.enabled";
const PREF_LIST_URLS =
  "privacy.trackingprotection.content.protection.test_list_urls";
const PREF_AUTOUPDATE = "frayz.shields.autoupdate";
const PREF_LAST_UPDATE = "frayz.shields.lastUpdate";
const PREF_UPDATE_DAYS = "frayz.shields.updateIntervalDays";
const PREF_BLOCKED = "frayz.shields.blockedTotal";
const BLOCKED_SHARED_KEY = "frayz:blocked";
const BLOCKED_PUBLISH_MS = 2000;

const PREF_UI_VERSION = "frayz.ui.version";

// Profiles from 1.0.0 have the tab list button in the toolbar, where it
// forced the overflow chevron onto the extensions button.
function migrateToolbar() {
  if (Services.prefs.getIntPref(PREF_UI_VERSION, 0) >= 1) {
    return;
  }
  Services.prefs.setIntPref(PREF_UI_VERSION, 1);
  const { CustomizableUI } = ChromeUtils.importESModule(
    "moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs"
  );
  if (
    CustomizableUI.getPlacementOfWidget("alltabs-button")?.area ==
    CustomizableUI.AREA_NAVBAR
  ) {
    CustomizableUI.removeWidgetFromArea("alltabs-button");
  }
}

const MIN_LIST_BYTES = 10 * 1024;
const STARTUP_UPDATE_DELAY_MS = 60 * 1000;
const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

/**
 * Frayz Shields feeds ad and tracker filter lists to the browser's native
 * request blocker. Each release bundles a copy of the lists, and newer copies
 * are downloaded into the profile every few days.
 */
export const FrayzShields = {
  _initialized: false,
  _perTab: new WeakMap(),
  _watched: new WeakSet(),
  _seenChannels: new Set(),

  get dir() {
    return PathUtils.join(PathUtils.profileDir, "frayz-shields");
  },

  bundledURL(id) {
    return `chrome://browser/content/frayz/shields/${id}.txt`;
  },

  async init() {
    if (this._initialized) {
      return;
    }
    this._initialized = true;
    migrateToolbar();
    this._blocked = Services.prefs.getIntPref(PREF_BLOCKED, 0);
    Services.ppmm.sharedData.set(BLOCKED_SHARED_KEY, this._blocked);
    Cc["@mozilla.org/url-classifier/channel-classifier-service;1"]
      .getService(Ci.nsIChannelClassifierService)
      .addListener(this);
    for (let win of Services.wm.getEnumerator("navigator:browser")) {
      this.watchWindow(win);
    }
    Services.obs.addObserver(this, "browser-delayed-startup-finished");
    await this.applyListURLs();
    let updateIfDue = () => {
      if (this.updateDue()) {
        this.update().catch(console.error);
      }
    };
    this._startupTimer = Cc["@mozilla.org/timer;1"].createInstance(Ci.nsITimer);
    this._startupTimer.initWithCallback(
      updateIfDue,
      STARTUP_UPDATE_DELAY_MS,
      Ci.nsITimer.TYPE_ONE_SHOT
    );
    this._timer = Cc["@mozilla.org/timer;1"].createInstance(Ci.nsITimer);
    this._timer.initWithCallback(
      updateIfDue,
      UPDATE_CHECK_INTERVAL_MS,
      Ci.nsITimer.TYPE_REPEATING_SLACK_LOW_PRIORITY
    );
  },

  QueryInterface: ChromeUtils.generateQI(["nsIObserver"]),

  get blocked() {
    return this._blocked ?? 0;
  },

  /**
   * Keeps the per-tab count in step with the page the tab shows.
   *
   * @param {Window} win
   */
  watchWindow(win) {
    if (!win.gBrowser || this._watched.has(win)) {
      return;
    }
    this._watched.add(win);
    this.buildPanel(win);
    lazy.FrayzPalette.attach(win);
    if (
      !Services.prefs.getBoolPref("frayz.welcome.shown", false) &&
      !win.document.documentElement.hasAttribute("privatebrowsingmode")
    ) {
      Services.prefs.setBoolPref("frayz.welcome.shown", true);
      let first = win.gBrowser.selectedTab;
      let replace = win.gBrowser.tabs.length == 1 && first.isEmpty;
      win.gBrowser.selectedTab = win.gBrowser.addTrustedTab("about:frayz");
      if (replace) {
        win.gBrowser.removeTab(first);
      }
    }
    let navBar = win.document.getElementById("nav-bar");
    new win.ResizeObserver(() =>
      win.document.documentElement.style.setProperty(
        "--frayz-nav-h",
        navBar.getBoundingClientRect().height + "px"
      )
    ).observe(navBar);
    win.gBrowser.tabContainer.addEventListener("TabSelect", () =>
      this.updatePanel(win)
    );
    win.gBrowser.addTabsProgressListener({
      onLocationChange: (browser, progress, request, uri, flags) => {
        if (
          progress.isTopLevel &&
          !(flags & Ci.nsIWebProgressListener.LOCATION_CHANGE_SAME_DOCUMENT)
        ) {
          this.setTabBlocked(browser, 0);
        }
        if (progress.isTopLevel && browser == win.gBrowser.selectedBrowser) {
          this.updatePanel(win);
        }
      },
    });
  },

  /**
   * Adds the panel under the tabs that shows what the current page blocked.
   *
   * @param {Window} win
   */
  buildPanel(win) {
    let doc = win.document;
    let tabs = doc.getElementById("tabbrowser-tabs");
    if (!tabs || doc.getElementById("frayz-shield")) {
      return;
    }
    let panel = doc.createElement("div");
    panel.id = "frayz-shield";
    for (let name of ["count", "label", "host", "mark"]) {
      let part = doc.createElement("span");
      part.className = `frayz-shield-${name}`;
      panel.append(part);
    }
    panel.setAttribute("role", "button");
    panel.setAttribute("tabindex", "0");
    panel.setAttribute("aria-expanded", "false");
    let more = doc.createElement("div");
    more.className = "frayz-shield-more";
    let total = doc.createElement("span");
    total.className = "frayz-shield-total";
    let toggle = doc.createElement("button");
    toggle.className = "frayz-shield-toggle";
    more.append(total, toggle);
    panel.append(more);
    let setOpen = open => {
      panel.toggleAttribute("open", open);
      panel.setAttribute("aria-expanded", open);
      this.updatePanel(win);
    };
    panel.addEventListener("click", event => {
      if (!more.contains(event.target)) {
        setOpen(!panel.hasAttribute("open"));
      }
    });
    panel.addEventListener("keydown", event => {
      if (event.target == panel && (event.key == "Enter" || event.key == " ")) {
        event.preventDefault();
        setOpen(!panel.hasAttribute("open"));
      } else if (event.key == "Escape") {
        setOpen(false);
      }
    });
    toggle.addEventListener("click", () => {
      let browser = win.gBrowser.selectedBrowser;
      if (!lazy.ContentBlockingAllowList.canHandle(browser)) {
        return;
      }
      if (lazy.ContentBlockingAllowList.includes(browser)) {
        lazy.ContentBlockingAllowList.remove(browser);
      } else {
        lazy.ContentBlockingAllowList.add(browser);
      }
      browser.reload();
      setOpen(false);
    });
    panel.addEventListener("animationend", () => panel.removeAttribute("bump"));
    doc.getElementById("vertical-tabs").append(panel);
    this.updatePanel(win);
  },

  updatePanel(win, bump = false) {
    let panel = win.document.getElementById("frayz-shield");
    if (!panel) {
      return;
    }
    let browser = win.gBrowser.selectedBrowser;
    let host = "";
    try {
      host = browser.currentURI.host.replace(/^www\./, "");
    } catch (e) {}
    panel.querySelector(".frayz-shield-count").textContent =
      this._perTab.get(browser) ?? 0;
    panel.querySelector(".frayz-shield-host").textContent = host || "Frayz";
    let canPause = lazy.ContentBlockingAllowList.canHandle(browser);
    let paused = canPause && lazy.ContentBlockingAllowList.includes(browser);
    panel.toggleAttribute("paused", paused);
    panel.querySelector(".frayz-shield-label").textContent = paused
      ? "Blocking paused"
      : "Blocked here";
    if (panel.hasAttribute("open")) {
      panel.querySelector(".frayz-shield-total").textContent =
        `${new Intl.NumberFormat().format(this.blocked)} blocked in total`;
      let toggle = panel.querySelector(".frayz-shield-toggle");
      toggle.hidden = !canPause;
      toggle.textContent = paused
        ? "Resume blocking on this site"
        : "Pause blocking on this site";
    }
    panel.toggleAttribute("bump", bump);
  },

  setTabBlocked(browser, count) {
    this._perTab.set(browser, count);
    let win = browser.documentGlobal;
    if (win?.gBrowser?.selectedBrowser == browser) {
      this.updatePanel(win, !!count);
    }
    let content = browser
      .getTabBrowser()
      ?.getTabForBrowser(browser)
      ?.querySelector(".tab-content");
    if (!content) {
      return;
    }
    if (count) {
      content.setAttribute("frayz-blocked", count);
    } else {
      content.removeAttribute("frayz-blocked");
    }
  },

  observe(subject, topic) {
    if (topic == "browser-delayed-startup-finished") {
      this.watchWindow(subject);
      return;
    }
    if (topic != "urlclassifier-before-block-channel") {
      return;
    }
    let blocked = subject.QueryInterface(Ci.nsIUrlClassifierBlockedChannel);
    // Each blocker that matches a request notifies separately.
    let id = blocked.channelId;
    if (id) {
      if (this._seenChannels.has(id)) {
        return;
      }
      this._seenChannels.add(id);
      if (this._seenChannels.size > 512) {
        this._seenChannels.delete(this._seenChannels.values().next().value);
      }
    }
    let browser;
    try {
      browser = BrowsingContext.getCurrentTopByBrowserId(
        blocked.browserId
      )?.embedderElement;
    } catch (e) {
      // Worker requests have no target tab.
    }
    if (browser?.getTabBrowser?.()) {
      this.setTabBlocked(browser, (this._perTab.get(browser) ?? 0) + 1);
    }
    if (blocked.isPrivateBrowsing) {
      return;
    }
    this._blocked++;
    if (this._publishTimer) {
      return;
    }
    this._publishTimer = Cc["@mozilla.org/timer;1"].createInstance(Ci.nsITimer);
    this._publishTimer.initWithCallback(
      () => {
        this._publishTimer = null;
        Services.prefs.setIntPref(PREF_BLOCKED, this._blocked);
        Services.ppmm.sharedData.set(BLOCKED_SHARED_KEY, this._blocked);
        Services.ppmm.sharedData.flush();
      },
      BLOCKED_PUBLISH_MS,
      Ci.nsITimer.TYPE_ONE_SHOT
    );
  },

  get enabled() {
    return Services.prefs.getBoolPref(PREF_ENABLED, false);
  },

  set enabled(value) {
    Services.prefs.setBoolPref(PREF_ENABLED, !!value);
  },

  updateDue() {
    if (!Services.prefs.getBoolPref(PREF_AUTOUPDATE, true)) {
      return false;
    }
    let last = Services.prefs.getIntPref(PREF_LAST_UPDATE, 0);
    let days = Services.prefs.getIntPref(PREF_UPDATE_DAYS, 4);
    return Date.now() / 1000 - last >= days * 86400;
  },

  /** Newest downloaded copy of each list, keyed by list id. */
  async downloadedLists() {
    let found = new Map();
    let children = [];
    try {
      children = await IOUtils.getChildren(this.dir);
    } catch (e) {
      return found;
    }
    for (let path of children.sort()) {
      let match = /^([a-z]+)-(\d+)\.txt$/.exec(PathUtils.filename(path));
      if (match && LISTS.some(list => list.id == match[1])) {
        found.set(match[1], path);
      }
    }
    return found;
  },

  async applyListURLs() {
    let downloaded = await this.downloadedLists();
    let urls = LISTS.map(list =>
      downloaded.has(list.id)
        ? PathUtils.toFileURI(downloaded.get(list.id))
        : this.bundledURL(list.id)
    ).join("|");
    if (Services.prefs.getStringPref(PREF_LIST_URLS, "") != urls) {
      Services.prefs.setStringPref(PREF_LIST_URLS, urls);
    }
    let texts = await Promise.all(
      urls.split("|").map(url =>
        fetch(url)
          .then(response => response.text())
          .catch(() => "")
      )
    );
    lazy.FrayzCosmetics.load(texts);
  },

  async fetchList(list) {
    let response = await fetch(list.url, {
      credentials: "omit",
      cache: "no-store",
    });
    if (!response.ok) {
      throw new Error(`${list.id}: HTTP ${response.status}`);
    }
    let text = await response.text();
    let head = text.slice(0, 200).trimStart();
    if (
      text.length < MIN_LIST_BYTES ||
      !(head.startsWith("[Adblock") || head.startsWith("!"))
    ) {
      throw new Error(`${list.id}: response is not a filter list`);
    }
    return text;
  },

  /**
   * Downloads every list. A list that fails to download keeps its current
   * copy. Returns the ids that were refreshed.
   */
  async update() {
    await IOUtils.makeDirectory(this.dir, { ignoreExisting: true });
    let stamp = Math.floor(Date.now() / 1000);
    let previous = await this.downloadedLists();
    let refreshed = [];
    for (let list of LISTS) {
      try {
        let text = await this.fetchList(list);
        let path = PathUtils.join(this.dir, `${list.id}-${stamp}.txt`);
        await IOUtils.writeUTF8(path, text, { tmpPath: path + ".tmp" });
        refreshed.push(list.id);
      } catch (e) {
        console.error("Frayz Shields list update failed:", e);
      }
    }
    await this.applyListURLs();
    for (let id of refreshed) {
      if (previous.has(id)) {
        await IOUtils.remove(previous.get(id), { ignoreAbsent: true });
      }
    }
    if (refreshed.length) {
      Services.prefs.setIntPref(PREF_LAST_UPDATE, stamp);
    }
    return refreshed;
  },
};
