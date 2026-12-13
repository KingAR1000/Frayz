/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const PREF_AUTOHIDE = "frayz.sidebar.autohide";
const SIDEBAR_PREFS = "frayz.sidebar.";
const EDGE_PX = 4;
const LEAVE_PX = 24;
const CLOSE_DELAY_MS = 350;

/**
 * Sidebar extras: sliding the sidebar out of the way until the pointer
 * reaches the window edge, and a strip that controls media playing in
 * another tab.
 */
export const FrayzSidebar = {
  _windows: new Set(),
  _media: new WeakMap(),

  attach(win) {
    if (this._windows.has(win) || !win.gBrowser || !win.toolbar.visible) {
      return;
    }
    if (!this._windows.size) {
      Services.prefs.addObserver(SIDEBAR_PREFS, this);
    }
    this._windows.add(win);
    win.addEventListener(
      "unload",
      () => {
        this._windows.delete(win);
        if (!this._windows.size) {
          Services.prefs.removeObserver(SIDEBAR_PREFS, this);
        }
      },
      { once: true }
    );
    this.initAutohide(win);
    this.initMedia(win);
    this.initTools(win);
    this.applyLook(win);
  },

  observe(subject, topic, pref) {
    for (let win of this._windows) {
      if (pref == PREF_AUTOHIDE) {
        this.applyAutohide(win);
      } else {
        this.applyLook(win);
      }
    }
  },

  applyLook(win) {
    let root = win.document.documentElement;
    for (let pref of ["compact", "rounded", "quiet"]) {
      root.toggleAttribute(`frayz-${pref}`, Services.prefs.getBoolPref(SIDEBAR_PREFS + pref, false));
    }
  },

  initTools(win) {
    let doc = win.document;
    let host = doc.getElementById("vertical-tabs");
    if (!host) {
      return;
    }
    let bar = doc.createElement("div");
    bar.id = "frayz-tools";
    for (let [name, query] of [["find", ""], ["tidy", ">tidy"], ["hub", null]]) {
      let button = doc.createElement("button");
      doc.l10n.setAttributes(button, `frayz-bar-${name}`);
      button.addEventListener("click", () => {
        if (query === null) {
          win.switchToTabHavingURI("about:frayz#customize", true);
        } else {
          ChromeUtils.importESModule(
            "moz-src:///browser/components/frayz/FrayzPalette.sys.mjs"
          ).FrayzPalette.toggle(win, query);
        }
      });
      bar.append(button);
    }
    host.prepend(bar);
  },

  get autohide() {
    return Services.prefs.getBoolPref(PREF_AUTOHIDE, false);
  },

  toggleAutohide() {
    Services.prefs.setBoolPref(PREF_AUTOHIDE, !this.autohide);
  },

  initAutohide(win) {
    let root = win.document.documentElement;
    let timer = null;
    let setOpen = open => {
      win.clearTimeout(timer);
      timer = null;
      root.toggleAttribute("frayz-autohide-open", open);
    };
    let busy = () => {
      let doc = win.document;
      return (
        doc.getElementById("urlbar")?.hasAttribute("focused") ||
        doc.querySelector(
          "#nav-bar toolbarbutton[open], #sidebar-container [open='true'], #frayz-shield[open]"
        ) ||
        doc.getElementById("tabbrowser-tabs")?.hasAttribute("movingtab") ||
        doc.querySelector(
          "#tabContextMenu[state=open], #toolbar-context-menu[state=open]"
        )
      );
    };
    win.addEventListener("mousemove", event => {
      if (!root.hasAttribute("frayz-autohide")) {
        return;
      }
      if (event.clientX <= EDGE_PX) {
        if (timer || !root.hasAttribute("frayz-autohide-open")) {
          setOpen(true);
        }
      } else if (!root.hasAttribute("frayz-autohide-open")) {
        return;
      } else if (
        event.clientX > (win.document.getElementById("sidebar-container")?.getBoundingClientRect().width ?? 0) + LEAVE_PX
      ) {
        if (!timer && !busy()) {
          timer = win.setTimeout(() => {
            timer = null;
            if (!busy()) {
              setOpen(false);
            }
          }, CLOSE_DELAY_MS);
        }
      } else if (timer) {
        win.clearTimeout(timer);
        timer = null;
      }
    });
    win.addEventListener("dragover", event => {
      if (root.hasAttribute("frayz-autohide") && event.clientX <= EDGE_PX) {
        setOpen(true);
      }
    });
    win.document.addEventListener("mouseleave", event => {
      if (root.hasAttribute("frayz-autohide") && event.clientX <= 0) {
        setOpen(true);
      }
    });
    win.gBrowser.tabpanels.addEventListener("mousedown", () => {
      if (root.hasAttribute("frayz-autohide-open")) {
        setOpen(false);
      }
    });
    this.applyAutohide(win);
  },

  applyAutohide(win) {
    let root = win.document.documentElement;
    root.toggleAttribute("frayz-autohide", this.autohide);
    root.removeAttribute("frayz-autohide-open");
  },

  initMedia(win) {
    let doc = win.document;
    let host = doc.getElementById("vertical-tabs");
    if (!host || doc.getElementById("frayz-media")) {
      return;
    }
    let bar = doc.createElement("div");
    bar.id = "frayz-media";
    bar.hidden = true;
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "Media playing in another tab");
    let title = doc.createElement("button");
    title.className = "frayz-media-title";
    title.title = "Go to the tab";
    bar.append(title);
    let make = (name, label) => {
      let button = doc.createElement("button");
      button.className = `frayz-media-button frayz-media-${name}`;
      button.title = label;
      button.setAttribute("aria-label", label);
      bar.append(button);
      return button;
    };
    let prev = make("prev", "Previous track");
    let play = make("play", "Play or pause");
    let next = make("next", "Next track");
    let mute = make("mute", "Mute or unmute");
    let state = { tab: null, controller: null };
    this._media.set(win, state);

    let update = () => {
      let { tab, controller } = state;
      let live =
        tab &&
        tab.isConnected &&
        !tab.closing &&
        controller?.isActive &&
        tab.linkedBrowser?.browsingContext?.mediaController == controller;
      if (!live) {
        release();
        return;
      }
      bar.hidden = tab.selected;
      if (bar.hidden) {
        return;
      }
      let text = tab.label;
      try {
        let data = controller.getMetadata();
        if (data.title) {
          text = data.artist ? `${data.title} · ${data.artist}` : data.title;
        }
      } catch (e) {}
      title.textContent = text;
      bar.toggleAttribute("playing", controller.isPlaying);
      bar.toggleAttribute("muted", tab.muted);
      let keys = controller.supportedKeys;
      prev.hidden = !keys.includes("previoustrack");
      next.hidden = !keys.includes("nexttrack");
    };
    const EVENTS = [
      "playbackstatechange",
      "metadatachange",
      "supportedkeyschange",
      "deactivated",
    ];
    let release = () => {
      for (let name of EVENTS) {
        state.controller?.removeEventListener(name, update);
      }
      state.tab = null;
      state.controller = null;
      bar.hidden = true;
    };
    let follow = tab => {
      let controller = tab.linkedBrowser?.browsingContext?.mediaController;
      if (!controller || controller == state.controller) {
        return;
      }
      release();
      state.tab = tab;
      state.controller = controller;
      for (let name of EVENTS) {
        controller.addEventListener(name, update);
      }
    };

    let tabs = win.gBrowser.tabContainer;
    tabs.addEventListener("TabAttrModified", event => {
      let changed = event.detail.changed;
      if (changed.includes("soundplaying") && event.target.soundPlaying) {
        follow(event.target);
      }
      if (
        event.target == state.tab &&
        (changed.includes("soundplaying") ||
          changed.includes("muted") ||
          changed.includes("label"))
      ) {
        update();
      }
    });
    tabs.addEventListener("TabSelect", update);
    tabs.addEventListener("TabClose", event => {
      if (event.target == state.tab) {
        release();
      }
    });
    title.addEventListener("click", () => {
      if (!state.tab) {
        return;
      }
      let tab = state.tab;
      if (tab.hidden) {
        let { FrayzWorkspaces } = ChromeUtils.importESModule(
          "moz-src:///browser/components/frayz/FrayzWorkspaces.sys.mjs"
        );
        FrayzWorkspaces.reveal(win, tab);
      }
      if (!tab.hidden) {
        win.gBrowser.selectedTab = tab;
      }
    });
    play.addEventListener("click", () => {
      let controller = state.controller;
      if (controller?.isPlaying) {
        controller.pause();
      } else {
        controller?.play();
      }
    });
    prev.addEventListener("click", () => state.controller?.prevTrack());
    next.addEventListener("click", () => state.controller?.nextTrack());
    mute.addEventListener("click", () => state.tab?.toggleMuteAudio());

    let shield = doc.getElementById("frayz-shield");
    let spaces = doc.getElementById("frayz-workspaces");
    (spaces || shield)?.before(bar);
    if (!bar.isConnected) {
      host.append(bar);
    }
  },
};
