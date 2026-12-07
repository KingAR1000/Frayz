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
      .map(item => ({ id: item.id, name: item.name.slice(0, MAX_NAME) }));
    return [{ id: DEFAULT_ID, name: "Home" }, ...list];
  },

  save(list) {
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

  active(win) {
    let id = DEFAULT_ID;
    try {
      id = lazy.SessionStore.getCustomWindowValue(win, KEY) || DEFAULT_ID;
    } catch (e) {}
    return this.list.some(item => item.id == id) ? id : DEFAULT_ID;
  },

  of(tab) {
    let id = lazy.SessionStore.getCustomTabValue(tab, KEY) || DEFAULT_ID;
    return this.list.some(item => item.id == id) ? id : DEFAULT_ID;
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
    let active = this.active(win);
    let selected = gBrowser.selectedTab;
    if (!selected.pinned && this.of(selected) != active) {
      let target =
        this._lastSelected.get(win)?.get(active) ??
        gBrowser.tabs.find(
          tab => !tab.pinned && !tab.closing && this.of(tab) == active
        );
      if (
        !target ||
        target.closing ||
        !target.isConnected ||
        this.of(target) != active
      ) {
        target = gBrowser.tabs.find(
          tab => !tab.pinned && !tab.closing && this.of(tab) == active
        );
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
      if (this.of(tab) != active) {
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

  rename(win, id) {
    let list = this.list;
    let item = list.find(entry => entry.id == id);
    if (!item || id == DEFAULT_ID) {
      return;
    }
    let name = this.askName(win, "Rename workspace", item.name);
    if (name) {
      item.name = name;
      this.save(list);
    }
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
      if (!id || id == DEFAULT_ID) {
        return;
      }
      event.preventDefault();
      let choice = Services.prompt.confirmEx(
        win,
        "Workspace",
        "What do you want to do with this workspace?",
        Services.prompt.BUTTON_POS_0 * Services.prompt.BUTTON_TITLE_IS_STRING +
          Services.prompt.BUTTON_POS_1 * Services.prompt.BUTTON_TITLE_CANCEL +
          Services.prompt.BUTTON_POS_2 * Services.prompt.BUTTON_TITLE_IS_STRING,
        "Rename",
        null,
        "Delete",
        null,
        {}
      );
      if (choice == 0) {
        this.rename(win, id);
      } else if (choice == 2) {
        this.remove(win, id);
      }
    });
    let shield = doc.getElementById("frayz-shield");
    if (shield) {
      shield.before(bar);
    } else {
      host.append(bar);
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
      button.title =
        item.id == DEFAULT_ID
          ? item.name
          : `${item.name} (right-click to rename or delete)`;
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
