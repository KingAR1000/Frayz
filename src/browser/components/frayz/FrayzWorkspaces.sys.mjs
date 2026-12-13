/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  SessionStore: "resource:///modules/sessionstore/SessionStore.sys.mjs",
});

const PREF_LIST = "frayz.workspaces";
const KEY = "frayzWorkspace";
const DEFAULT_ID = "default";
const HIDDEN_BY = "frayz-workspaces";
const MAX_WORKSPACES = 9;
const MAX_NAME = 24;
const PREF_HOME = "frayz.workspaces.home";
const HTML_COLOR = /^#[0-9a-f]{6}$/i;
const ACCENTS = [
  "#e5484d",
  "#f76b15",
  "#f5c518",
  "#30a46c",
  "#12a594",
  "#3e63dd",
  "#8e4ec6",
  "#d6409f",
];

function look(item) {
  let out = {};
  if (typeof item?.accent == "string" && HTML_COLOR.test(item.accent)) {
    out.accent = item.accent.toLowerCase();
  }
  if (item?.scheme == "light" || item?.scheme == "dark") {
    out.scheme = item.scheme;
  }
  return out;
}

/**
 * Workspaces are named sets of tabs. A window shows the tabs of one workspace
 * at a time; the others stay open but hidden. Pinned tabs belong to every
 * workspace.
 */
export const FrayzWorkspaces = {
  _windows: new WeakSet(),
  _lastSelected: new WeakMap(),

  get list() {
    let list = [];
    try {
      list = JSON.parse(Services.prefs.getStringPref(PREF_LIST, "[]"));
    } catch (e) {}
    if (!Array.isArray(list)) {
      list = [];
    }
    list = list
      .filter(
        item =>
          item &&
          typeof item.id == "string" &&
          typeof item.name == "string" &&
          item.id != DEFAULT_ID
      )
      .slice(0, MAX_WORKSPACES - 1)
      .map(item => ({
        id: item.id,
        name: item.name.slice(0, MAX_NAME),
        ...look(item),
      }));
    let home = {};
    try {
      home = look(JSON.parse(Services.prefs.getStringPref(PREF_HOME, "{}")));
    } catch (e) {}
    return [{ id: DEFAULT_ID, name: "Home", ...home }, ...list];
  },

  save(list) {
    let home = look(list.find(item => item.id == DEFAULT_ID));
    if (Object.keys(home).length) {
      Services.prefs.setStringPref(PREF_HOME, JSON.stringify(home));
    } else {
      Services.prefs.clearUserPref(PREF_HOME);
    }
    Services.prefs.setStringPref(
      PREF_LIST,
      JSON.stringify(list.filter(item => item.id != DEFAULT_ID))
    );
    for (let win of Services.wm.getEnumerator("navigator:browser")) {
      if (this._windows.has(win)) {
        this.apply(win);
      }
    }
  },

  active(win, list = this.list) {
    let id = DEFAULT_ID;
    try {
      id = lazy.SessionStore.getCustomWindowValue(win, KEY) || DEFAULT_ID;
    } catch (e) {}
    return list.some(item => item.id == id) ? id : DEFAULT_ID;
  },

  of(tab, list = this.list) {
    let id = lazy.SessionStore.getCustomTabValue(tab, KEY) || DEFAULT_ID;
    return list.some(item => item.id == id) ? id : DEFAULT_ID;
  },

  assign(tab, id) {
    if (id == DEFAULT_ID) {
      lazy.SessionStore.deleteCustomTabValue(tab, KEY);
    } else {
      lazy.SessionStore.setCustomTabValue(tab, KEY, id);
    }
  },

  attach(win) {
    if (
      this._windows.has(win) ||
      !win.gBrowser ||
      !win.toolbar.visible ||
      win.document.documentElement.hasAttribute("privatebrowsingmode")
    ) {
      return;
    }
    this._windows.add(win);
    this._lastSelected.set(win, new Map());
    let container = win.gBrowser.tabContainer;
    container.addEventListener("TabOpen", event => {
      let tab = event.target;
      if (!lazy.SessionStore.getCustomTabValue(tab, KEY)) {
        this.assign(tab, this.active(win));
      }
    });
    container.addEventListener("TabSelect", event => {
      let tab = event.target;
      if (tab.pinned) {
        return;
      }
      let id = this.of(tab);
      this._lastSelected.get(win).set(id, tab);
      if (id != this.active(win)) {
        // A tab of another workspace was selected, for example from the
        // address bar's "switch to tab".
        this.switchTo(win, id);
      }
    });
    let pending = false;
    let later = () => {
      if (pending) {
        return;
      }
      pending = true;
      win.setTimeout(() => {
        pending = false;
        if (!win.closed) {
          this.apply(win);
        }
      }, 0);
    };
    container.addEventListener("SSTabRestoring", later);
    container.addEventListener("TabUnpinned", later);
    this.buildBar(win);
    this.apply(win);
  },

  /**
   * Shows the tabs of the window's active workspace and hides the rest.
   *
   * @param {Window} win
   */
  apply(win) {
    let gBrowser = win.gBrowser;
    let list = this.list;
    let active = this.active(win, list);
    let available = tab =>
      tab && !tab.pinned && !tab.closing && tab.isConnected &&
      (!tab.hidden || lazy.SessionStore.getCustomTabValue(tab, "hiddenBy") == HIDDEN_BY) &&
      this.of(tab, list) == active;
    let selected = gBrowser.selectedTab;
    if (!selected.pinned && this.of(selected, list) != active) {
      let target = this._lastSelected.get(win)?.get(active);
      if (!available(target)) {
        target = gBrowser.tabs.find(available);
      }
      if (target) {
        gBrowser.selectedTab = target;
      } else {
        target = gBrowser.addTrustedTab(win.BROWSER_NEW_TAB_URL, {
          skipAnimation: true,
        });
        this.assign(target, active);
        gBrowser.selectedTab = target;
      }
    }
    for (let tab of gBrowser.tabs) {
      if (tab.pinned || tab.closing) {
        continue;
      }
      if (this.of(tab, list) != active) {
        if (!tab.hidden) {
          gBrowser.hideTab(tab, HIDDEN_BY);
        }
      } else if (
        tab.hidden &&
        lazy.SessionStore.getCustomTabValue(tab, "hiddenBy") == HIDDEN_BY
      ) {
        gBrowser.showTab(tab);
      }
    }
    this.updateBar(win);
    this.applyLook(win);
  },

  /**
   * Gives the window the accent colour and light or dark look of its
   * workspace.
   *
   * @param {Window} win
   */
  applyLook(win) {
    let root = win.document.documentElement;
    let list = this.list;
    let active = this.active(win, list);
    let item = list.find(entry => entry.id == active) ?? {};
    if (item.accent) {
      let [r, g, b] = [1, 3, 5].map(i =>
        parseInt(item.accent.substr(i, 2), 16)
      );
      root.style.setProperty("--frayz-accent", item.accent);
      root.style.setProperty(
        "--frayz-on-accent",
        r * 0.299 + g * 0.587 + b * 0.114 > 150 ? "#000000" : "#ffffff"
      );
      root.setAttribute("frayz-accent", "true");
    } else {
      root.style.removeProperty("--frayz-accent");
      root.style.removeProperty("--frayz-on-accent");
      root.removeAttribute("frayz-accent");
    }
    if (item.scheme) {
      root.setAttribute("frayz-scheme", item.scheme);
    } else {
      root.removeAttribute("frayz-scheme");
    }
    try {
      win.browsingContext.prefersColorSchemeOverride = item.scheme || "none";
    } catch (e) {}
  },

  /**
   * Switches to the workspace that holds a tab this module hid.
   *
   * @param {Window} win
   * @param {MozTabbrowserTab} tab
   */
  reveal(win, tab) {
    if (
      this._windows.has(win) &&
      lazy.SessionStore.getCustomTabValue(tab, "hiddenBy") == HIDDEN_BY
    ) {
      this.switchTo(win, this.of(tab));
    }
  },

  setLook(id, change) {
    let list = this.list;
    let item = list.find(entry => entry.id == id);
    if (!item) {
      return;
    }
    Object.assign(item, change);
    this.save(list);
  },

  switchTo(win, id) {
    if (!this._windows.has(win) || !this.list.some(item => item.id == id)) {
      return;
    }
    lazy.SessionStore.setCustomWindowValue(win, KEY, id);
    this.apply(win);
  },

  cycle(win, step) {
    if (!this._windows.has(win)) {
      return;
    }
    let list = this.list;
    let index = list.findIndex(item => item.id == this.active(win));
    this.switchTo(win, list[(index + step + list.length) % list.length].id);
  },

  askName(win, title, value = "") {
    let input = { value };
    let ok = Services.prompt.prompt(
      win,
      title,
      "Workspace name",
      input,
      null,
      {}
    );
    let name = input.value.trim().slice(0, MAX_NAME);
    return ok && name ? name : null;
  },

  create(win) {
    if (!this._windows.has(win)) {
      return;
    }
    let list = this.list;
    if (list.length >= MAX_WORKSPACES) {
      Services.prompt.alert(
        win,
        "Workspaces",
        `Frayz supports up to ${MAX_WORKSPACES} workspaces.`
      );
      return;
    }
    let name = this.askName(win, "New workspace");
    if (!name) {
      return;
    }
    let id = "w" + Date.now().toString(36);
    list.push({ id, name });
    this.save(list);
    this.switchTo(win, id);
  },

  /**
   * Removes a workspace. Its tabs move to the Home workspace.
   *
   * @param {Window} win
   * @param {string} id
   */
  remove(win, id) {
    if (id == DEFAULT_ID) {
      return;
    }
    let item = this.list.find(entry => entry.id == id);
    if (
      !item ||
      !Services.prompt.confirm(
        win,
        "Delete workspace",
        `Delete "${item.name}"? Its tabs move to Home.`
      )
    ) {
      return;
    }
    for (let other of Services.wm.getEnumerator("navigator:browser")) {
      if (!this._windows.has(other)) {
        continue;
      }
      for (let tab of other.gBrowser.tabs) {
        if (lazy.SessionStore.getCustomTabValue(tab, KEY) == id) {
          this.assign(tab, DEFAULT_ID);
        }
      }
      if (this.active(other) == id) {
        lazy.SessionStore.setCustomWindowValue(other, KEY, DEFAULT_ID);
      }
    }
    this.save(this.list.filter(entry => entry.id != id));
  },

  moveTab(win, tab, id) {
    if (tab.pinned || this.of(tab) == id) {
      return;
    }
    this.assign(tab, id);
    this.apply(win);
  },

  buildBar(win) {
    let doc = win.document;
    let host = doc.getElementById("vertical-tabs");
    if (!host || doc.getElementById("frayz-workspaces")) {
      return;
    }
    let bar = doc.createElement("div");
    bar.id = "frayz-workspaces";
    bar.setAttribute("role", "tablist");
    bar.setAttribute("aria-label", "Workspaces");
    bar.addEventListener("click", event => {
      let button = event.target.closest("button");
      if (!button) {
        return;
      }
      if (button.dataset.id) {
        this.switchTo(win, button.dataset.id);
      } else {
        this.create(win);
      }
    });
    bar.addEventListener("contextmenu", event => {
      let id = event.target.closest("button")?.dataset.id;
      if (!id) {
        return;
      }
      event.preventDefault();
      this.openEditor(win, id);
    });
    let shield = doc.getElementById("frayz-shield");
    if (shield) {
      shield.before(bar);
    } else {
      host.append(bar);
    }
  },

  closeEditor(win) {
    win.document.getElementById("frayz-workspace-edit")?.remove();
  },

  /**
   * Shows the name, colour and look of a workspace above the workspace bar.
   *
   * @param {Window} win
   * @param {string} id
   */
  openEditor(win, id) {
    let doc = win.document;
    let bar = doc.getElementById("frayz-workspaces");
    let item = this.list.find(entry => entry.id == id);
    this.closeEditor(win);
    if (!bar || !item) {
      return;
    }
    let box = doc.createElement("div");
    box.id = "frayz-workspace-edit";
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", `Workspace ${item.name}`);

    let name = doc.createElement("input");
    name.type = "text";
    name.maxLength = MAX_NAME;
    name.value = item.name;
    name.disabled = id == DEFAULT_ID;
    name.setAttribute("aria-label", "Workspace name");
    let commit = () => {
      let value = name.value.trim().slice(0, MAX_NAME);
      if (value && value != item.name && id != DEFAULT_ID) {
        item.name = value;
        this.setLook(id, { name: value });
      }
    };
    name.addEventListener("change", commit);

    let swatches = doc.createElement("div");
    swatches.className = "frayz-swatches";
    swatches.setAttribute("role", "radiogroup");
    swatches.setAttribute("aria-label", "Accent colour");
    for (let color of ["", ...ACCENTS]) {
      let swatch = doc.createElement("button");
      swatch.setAttribute("role", "radio");
      swatch.setAttribute("aria-checked", (item.accent ?? "") == color);
      swatch.setAttribute("aria-label", color || "No accent colour");
      swatch.title = color ? "Accent colour" : "No accent colour";
      swatch.style.setProperty("--swatch", color || "transparent");
      swatch.addEventListener("click", () => {
        this.setLook(id, { accent: color || undefined });
        for (let other of swatches.children) {
          other.setAttribute("aria-checked", other == swatch);
        }
      });
      swatches.append(swatch);
    }

    let schemes = doc.createElement("div");
    schemes.className = "frayz-schemes";
    schemes.setAttribute("role", "radiogroup");
    schemes.setAttribute("aria-label", "Light or dark");
    for (let [value, label] of [
      ["", "Auto"],
      ["light", "Light"],
      ["dark", "Dark"],
    ]) {
      let button = doc.createElement("button");
      button.textContent = label;
      button.setAttribute("role", "radio");
      button.setAttribute("aria-checked", (item.scheme ?? "") == value);
      button.addEventListener("click", () => {
        this.setLook(id, { scheme: value || undefined });
        for (let other of schemes.children) {
          other.setAttribute("aria-checked", other == button);
        }
      });
      schemes.append(button);
    }

    let actions = doc.createElement("div");
    actions.className = "frayz-workspace-actions";
    if (id != DEFAULT_ID) {
      let remove = doc.createElement("button");
      remove.textContent = "Delete";
      remove.addEventListener("click", () => {
        this.closeEditor(win);
        this.remove(win, id);
      });
      actions.append(remove);
    }
    let done = doc.createElement("button");
    done.textContent = "Done";
    done.addEventListener("click", () => {
      commit();
      this.closeEditor(win);
    });
    actions.append(done);

    box.addEventListener("keydown", event => {
      if (
        event.key == "Escape" ||
        (event.key == "Enter" && event.target == name)
      ) {
        event.preventDefault();
        commit();
        this.closeEditor(win);
      }
    });
    box.append(name, swatches, schemes, actions);
    bar.before(box);
    if (id != DEFAULT_ID) {
      name.select();
    } else {
      swatches.firstElementChild.focus();
    }
  },

  updateBar(win) {
    let doc = win.document;
    let bar = doc.getElementById("frayz-workspaces");
    if (!bar) {
      return;
    }
    let active = this.active(win);
    let list = this.list;
    bar.replaceChildren();
    for (let item of list) {
      let button = doc.createElement("button");
      button.dataset.id = item.id;
      button.textContent = item.name;
      button.title = `${item.name} (right-click to edit)`;
      if (item.accent) {
        button.style.setProperty("--frayz-dot", item.accent);
      }
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", item.id == active);
      button.toggleAttribute("active", item.id == active);
      bar.append(button);
    }
    if (list.length < MAX_WORKSPACES) {
      let add = doc.createElement("button");
      add.className = "frayz-workspace-add";
      add.textContent = "+";
      add.title = "New workspace";
      add.setAttribute("aria-label", "New workspace");
      bar.append(add);
    }
  },
};
