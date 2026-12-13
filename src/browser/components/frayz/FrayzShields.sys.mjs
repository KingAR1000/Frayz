/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  ContentBlockingAllowList:
    "resource://gre/modules/ContentBlockingAllowList.sys.mjs",
  FrayzCosmetics: "moz-src:///browser/components/frayz/FrayzCosmetics.sys.mjs",
  FrayzPalette: "moz-src:///browser/components/frayz/FrayzPalette.sys.mjs",
  FrayzSidebar: "moz-src:///browser/components/frayz/FrayzSidebar.sys.mjs",
  FrayzWorkspaces:
    "moz-src:///browser/components/frayz/FrayzWorkspaces.sys.mjs",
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

const PREF_CUSTOM_LISTS = "frayz.shields.customLists";
const USER_RULES_FILE = "userrules.txt";
const STATS_FILE = "stats.json";
const STATS_SAVE_MS = 30 * 1000;
const STATS_DAYS = 60;
const STATS_HOSTS = 300;
const MAX_CUSTOM_LISTS = 20;
const MAX_LIST_BYTES = 40 * 1024 * 1024;

const PREF_NO_SCRIPT = "frayz.shields.noScript";
const PREF_FP_OVERRIDES = "privacy.fingerprintingProtection.granularOverrides";
const MAX_SITE_RULES = 500;
const SCRIPT_TOPICS = [
  "http-on-examine-response",
  "http-on-examine-cached-response",
  "http-on-examine-merged-response",
];
const SITE_CONTROLS = [
  [
    "cookies",
    "Cookies",
    [
      ["allow", "Allow"],
      ["session", "Session"],
      ["block", "Block"],
    ],
  ],
  [
    "scripts",
    "Scripts",
    [
      ["allow", "Allow"],
      ["block", "Block"],
    ],
  ],
  [
    "fingerprint",
    "Fingerprinting",
    [
      ["standard", "Standard"],
      ["strict", "Strict"],
      ["off", "Off"],
    ],
  ],
];

function readList(pref) {
  try {
    let list = JSON.parse(Services.prefs.getStringPref(pref, "[]"));
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];
  }
}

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
    await this.loadStats();
    Services.obs.addObserver(this, "quit-application-granted");
    Services.obs.addObserver(this, "browser:purge-session-history");
    this.loadNoScript();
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
    try {
      lazy.FrayzWorkspaces.attach(win);
    } catch (e) {
      console.error(e);
    }
    try {
      lazy.FrayzSidebar.attach(win);
    } catch (e) {
      console.error(e);
    }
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
    let details = doc.createElement("button");
    details.className = "frayz-shield-toggle frayz-shield-details";
    details.textContent = "Open Shields dashboard";
    details.addEventListener("click", () => {
      win.switchToTabHavingURI("about:shields", true);
      setOpen(false);
    });
    let controls = doc.createElement("div");
    controls.className = "frayz-site-controls";
    for (let [kind, label, options] of SITE_CONTROLS) {
      let name = doc.createElement("span");
      name.textContent = label;
      let group = doc.createElement("div");
      group.dataset.kind = kind;
      group.setAttribute("role", "radiogroup");
      group.setAttribute("aria-label", `${label} on this site`);
      for (let [value, text] of options) {
        let button = doc.createElement("button");
        button.dataset.value = value;
        button.textContent = text;
        button.setAttribute("role", "radio");
        group.append(button);
      }
      controls.append(name, group);
    }
    controls.addEventListener("click", event => {
      let button = event.target.closest("button");
      let browser = win.gBrowser.selectedBrowser;
      if (!button || !this.siteOf(browser)) {
        return;
      }
      this.setSiteControl(
        browser,
        button.parentNode.dataset.kind,
        button.dataset.value
      );
      browser.reload();
      this.updatePanel(win);
    });
    more.append(total, controls, toggle, details);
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
      let controls = panel.querySelector(".frayz-site-controls");
      let state = this.siteControls(browser);
      controls.hidden = !state;
      if (state) {
        for (let button of controls.querySelectorAll("button")) {
          button.setAttribute(
            "aria-checked",
            state[button.parentNode.dataset.kind] == button.dataset.value
          );
        }
      }
    }
    panel.toggleAttribute("bump", bump);
  },

  /**
   * The web site a tab shows, or null for pages that have no site settings.
   *
   * @param {MozBrowser} browser
   * @returns {?{host: string, domain: string, principal: nsIPrincipal}}
   */
  siteOf(browser) {
    let principal = browser.contentPrincipal;
    if (
      !principal?.isContentPrincipal ||
      !(principal.schemeIs("https") || principal.schemeIs("http"))
    ) {
      return null;
    }
    try {
      let host = principal.host.replace(/^www\./, "");
      let domain = principal.baseDomain || host;
      return host ? { host, domain, principal } : null;
    } catch (e) {
      return null;
    }
  },

  siteControls(browser) {
    let site = this.siteOf(browser);
    if (!site) {
      return null;
    }
    let cookie = Services.perms.testExactPermissionFromPrincipal(
      site.principal,
      "cookie"
    );
    let override = readList(PREF_FP_OVERRIDES).find(
      item => item?.firstPartyDomain == site.domain && !item.thirdPartyDomain
    )?.overrides;
    let cookies = "allow";
    if (cookie == Ci.nsICookiePermission.ACCESS_DENY) {
      cookies = "block";
    } else if (cookie == Ci.nsICookiePermission.ACCESS_SESSION) {
      cookies = "session";
    }
    let fingerprint = "standard";
    if (override == "+AllTargets") {
      fingerprint = "strict";
    } else if (override == "-AllTargets") {
      fingerprint = "off";
    }
    return {
      cookies,
      scripts: this._noScript.has(site.host) ? "block" : "allow",
      fingerprint,
    };
  },

  setSiteControl(browser, kind, value) {
    let site = this.siteOf(browser);
    if (!site) {
      return;
    }
    let privateWindow = !!site.principal.privateBrowsingId;
    if (kind == "cookies") {
      let principal = privateWindow
        ? Services.scriptSecurityManager.principalWithOA(site.principal, {})
        : site.principal;
      if (value == "allow") {
        Services.perms.removeFromPrincipal(principal, "cookie");
      } else {
        Services.perms.addFromPrincipal(
          principal,
          "cookie",
          value == "block"
            ? Ci.nsICookiePermission.ACCESS_DENY
            : Ci.nsICookiePermission.ACCESS_SESSION
        );
      }
    } else if (kind == "scripts") {
      if (value == "block") {
        if (this._noScript.size >= MAX_SITE_RULES) {
          return;
        }
        this._noScript.add(site.host);
      } else {
        this._noScript.delete(site.host);
      }
      Services.prefs.setStringPref(
        PREF_NO_SCRIPT,
        JSON.stringify([...this._noScript])
      );
      this.watchScripts();
    } else if (kind == "fingerprint") {
      let list = readList(PREF_FP_OVERRIDES).filter(
        item =>
          !(item?.firstPartyDomain == site.domain && !item.thirdPartyDomain)
      );
      if (value != "standard" && list.length < MAX_SITE_RULES) {
        list.push({
          firstPartyDomain: site.domain,
          overrides: value == "strict" ? "+AllTargets" : "-AllTargets",
        });
      }
      Services.prefs.setStringPref(PREF_FP_OVERRIDES, JSON.stringify(list));
    }
  },

  loadNoScript() {
    this._noScript = new Set(
      readList(PREF_NO_SCRIPT)
        .filter(host => typeof host == "string" && host)
        .slice(0, MAX_SITE_RULES)
    );
    this.watchScripts();
  },

  watchScripts() {
    let wanted = !!this._noScript.size;
    if (wanted == !!this._watchingScripts) {
      return;
    }
    this._watchingScripts = wanted;
    for (let topic of SCRIPT_TOPICS) {
      if (wanted) {
        Services.obs.addObserver(this, topic);
      } else {
        Services.obs.removeObserver(this, topic);
      }
    }
  },

  scriptsBlockedFor(host) {
    host = host.replace(/^www\./, "");
    if (this._noScript.has(host)) {
      return true;
    }
    for (let entry of this._noScript) {
      if (host.endsWith("." + entry)) {
        return true;
      }
    }
    return false;
  },

  // Sites with scripts switched off get a policy that forbids them.
  blockScripts(subject) {
    let channel = subject.QueryInterface(Ci.nsIHttpChannel);
    let type = channel.loadInfo.externalContentPolicyType;
    let host = "";
    try {
      if (type == Ci.nsIContentPolicy.TYPE_DOCUMENT) {
        host = channel.URI.host;
      } else if (type == Ci.nsIContentPolicy.TYPE_SUBDOCUMENT) {
        host =
          channel.loadInfo.browsingContext?.top?.currentWindowGlobal
            ?.documentURI?.host ?? "";
      }
      if (host && this.scriptsBlockedFor(host)) {
        channel.setResponseHeader(
          "Content-Security-Policy",
          "script-src 'none'",
          true
        );
      }
    } catch (e) {}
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
    if (topic.startsWith("http-on-examine-")) {
      this.blockScripts(subject);
      return;
    }
    if (topic == "quit-application-granted") {
      this.saveStats();
      return;
    }
    if (topic == "browser:purge-session-history") {
      if (this._stats) {
        this._stats.hosts = {};
        this.saveStats();
      }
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
    this.record(browser);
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

  get statsPath() {
    return PathUtils.join(this.dir, STATS_FILE);
  },

  async loadStats() {
    let stats = null;
    try {
      stats = await IOUtils.readJSON(this.statsPath);
    } catch (e) {}
    let clean = source => {
      let out = {};
      if (source && typeof source == "object") {
        for (let [key, value] of Object.entries(source)) {
          if (Number.isSafeInteger(value) && value > 0) {
            out[key] = value;
          }
        }
      }
      return out;
    };
    this._stats = { days: clean(stats?.days), hosts: clean(stats?.hosts) };
  },

  // Counts one blocked request against today and the page's site.
  record(browser) {
    let stats = this._stats;
    if (!stats) {
      return;
    }
    let day = new Date().toLocaleDateString("sv");
    stats.days[day] = (stats.days[day] ?? 0) + 1;
    let host = "";
    try {
      host = browser?.currentURI.host.replace(/^www\./, "") ?? "";
    } catch (e) {}
    if (host) {
      stats.hosts[host] = (stats.hosts[host] ?? 0) + 1;
    }
    if (!this._statsTimer) {
      this._statsTimer = Cc["@mozilla.org/timer;1"].createInstance(Ci.nsITimer);
      this._statsTimer.initWithCallback(
        () => {
          this._statsTimer = null;
          this.saveStats();
        },
        STATS_SAVE_MS,
        Ci.nsITimer.TYPE_ONE_SHOT
      );
    }
  },

  saveStats() {
    let stats = this._stats;
    if (!stats) {
      return Promise.resolve();
    }
    let days = Object.keys(stats.days).sort();
    for (let day of days.slice(0, Math.max(0, days.length - STATS_DAYS))) {
      delete stats.days[day];
    }
    let hosts = Object.entries(stats.hosts);
    if (hosts.length > STATS_HOSTS) {
      hosts.sort((a, b) => b[1] - a[1]);
      stats.hosts = Object.fromEntries(hosts.slice(0, STATS_HOSTS));
    }
    return IOUtils.makeDirectory(this.dir, { ignoreExisting: true })
      .then(() =>
        IOUtils.writeJSON(this.statsPath, stats, {
          tmpPath: this.statsPath + ".tmp",
        })
      )
      .catch(console.error);
  },

  /** What the dashboard shows. */
  get stats() {
    let days = [];
    let now = new Date();
    for (let back = 6; back >= 0; back--) {
      let date = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - back
      );
      let key = date.toLocaleDateString("sv");
      days.push({ date: key, count: this._stats?.days[key] ?? 0 });
    }
    let hosts = Object.entries(this._stats?.hosts ?? {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([host, count]) => ({ host, count }));
    return { total: this.blocked, days, hosts };
  },

  async resetStats() {
    this._stats = { days: {}, hosts: {} };
    this._blocked = 0;
    Services.prefs.setIntPref(PREF_BLOCKED, 0);
    Services.ppmm.sharedData.set(BLOCKED_SHARED_KEY, 0);
    Services.ppmm.sharedData.flush();
    await this.saveStats();
  },

  get customLists() {
    let urls = [];
    try {
      urls = JSON.parse(Services.prefs.getStringPref(PREF_CUSTOM_LISTS, "[]"));
    } catch (e) {}
    if (!Array.isArray(urls)) {
      return [];
    }
    return urls
      .filter(url => typeof url == "string" && this.validListURL(url))
      .slice(0, MAX_CUSTOM_LISTS);
  },

  validListURL(text) {
    let url = URL.parse(text);
    return !!url && url.protocol == "https:" && !url.username && !url.password;
  },

  customId(url) {
    let hash = 0;
    for (let i = 0; i < url.length; i++) {
      hash = (Math.imul(hash, 31) + url.charCodeAt(i)) >>> 0;
    }
    return (
      "custom" +
      Array.from(hash.toString(16).padStart(8, "0"), digit =>
        String.fromCharCode(97 + parseInt(digit, 16))
      ).join("")
    );
  },

  get lists() {
    return [
      ...LISTS,
      ...this.customLists.map(url => ({
        id: this.customId(url),
        url,
        custom: true,
      })),
    ];
  },

  /**
   * @param {string} text Address of a filter list in Adblock Plus syntax.
   * @returns {Promise<string|null>} An error message, or null when added.
   */
  async addCustomList(text) {
    let url = text.trim();
    if (!this.validListURL(url)) {
      return "Enter an https:// address of a filter list.";
    }
    let current = this.customLists;
    if (current.includes(url) || LISTS.some(list => list.url == url)) {
      return "That list is already added.";
    }
    if (current.length >= MAX_CUSTOM_LISTS) {
      return `Frayz supports up to ${MAX_CUSTOM_LISTS} extra lists.`;
    }
    let list = { id: this.customId(url), url, custom: true };
    let body;
    try {
      body = await this.fetchList(list);
    } catch (e) {
      return "That address did not return a filter list.";
    }
    // Other lists may have been added or removed during the download.
    current = this.customLists;
    if (current.includes(url)) {
      return "That list is already added.";
    }
    if (current.length >= MAX_CUSTOM_LISTS) {
      return `Frayz supports up to ${MAX_CUSTOM_LISTS} extra lists.`;
    }
    await IOUtils.makeDirectory(this.dir, { ignoreExisting: true });
    let path = PathUtils.join(
      this.dir,
      `${list.id}-${Math.floor(Date.now() / 1000)}.txt`
    );
    await IOUtils.writeUTF8(path, body, { tmpPath: path + ".tmp" });
    Services.prefs.setStringPref(
      PREF_CUSTOM_LISTS,
      JSON.stringify([...current, url])
    );
    await this.applyListURLs();
    return null;
  },

  async removeCustomList(url) {
    let id = this.customId(url);
    Services.prefs.setStringPref(
      PREF_CUSTOM_LISTS,
      JSON.stringify(this.customLists.filter(item => item != url))
    );
    await this.applyListURLs();
    let path = (await this.downloadedLists(true)).get(id);
    if (path) {
      await IOUtils.remove(path, { ignoreAbsent: true });
    }
  },

  get userRulesPath() {
    return PathUtils.join(this.dir, USER_RULES_FILE);
  },

  async getUserRules() {
    try {
      return await IOUtils.readUTF8(this.userRulesPath);
    } catch (e) {
      return "";
    }
  },

  async setUserRules(text) {
    text = String(text).slice(0, 512 * 1024);
    await IOUtils.makeDirectory(this.dir, { ignoreExisting: true });
    if (text.trim()) {
      await IOUtils.writeUTF8(this.userRulesPath, text, {
        tmpPath: this.userRulesPath + ".tmp",
      });
    } else {
      await IOUtils.remove(this.userRulesPath, { ignoreAbsent: true });
    }
    await this.applyListURLs();
  },

  get lastUpdate() {
    return Services.prefs.getIntPref(PREF_LAST_UPDATE, 0);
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

  // Newest downloaded copy of each list, keyed by list id.
  async downloadedLists(includeUnlisted = false) {
    let found = new Map();
    let lists = this.lists;
    let children = [];
    try {
      children = await IOUtils.getChildren(this.dir);
    } catch (e) {
      return found;
    }
    for (let path of children.sort()) {
      let match = /^([a-z]+)-(\d+)\.txt$/.exec(PathUtils.filename(path));
      if (
        match &&
        (includeUnlisted || lists.some(list => list.id == match[1]))
      ) {
        found.set(match[1], path);
      }
    }
    return found;
  },

  async applyListURLs() {
    let downloaded = await this.downloadedLists();
    let urls = this.lists
      .filter(list => !list.custom || downloaded.has(list.id))
      .map(list =>
        downloaded.has(list.id)
          ? PathUtils.toFileURI(downloaded.get(list.id))
          : this.bundledURL(list.id)
      );
    if (await IOUtils.exists(this.userRulesPath)) {
      // The address changes with the file so that the blocker reloads it.
      let { lastModified } = await IOUtils.stat(this.userRulesPath);
      urls.push(`${PathUtils.toFileURI(this.userRulesPath)}?${lastModified}`);
    }
    urls = urls.join("|");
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
    if (URL.parse(response.url)?.protocol != "https:") {
      throw new Error(`${list.id}: redirected away from https`);
    }
    let reader = response.body.getReader();
    let decoder = new TextDecoder();
    let text = "";
    let bytes = 0;
    for (;;) {
      let { done, value } = await reader.read();
      if (done) {
        break;
      }
      bytes += value.byteLength;
      if (bytes > MAX_LIST_BYTES) {
        await reader.cancel();
        throw new Error(`${list.id}: response is too large`);
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    let head = text.slice(0, 200).trimStart();
    if (
      text.length > MAX_LIST_BYTES ||
      (list.custom
        ? !text.trim() || head.startsWith("<")
        : text.length < MIN_LIST_BYTES ||
          !(head.startsWith("[Adblock") || head.startsWith("!")))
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
    for (let list of this.lists) {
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
