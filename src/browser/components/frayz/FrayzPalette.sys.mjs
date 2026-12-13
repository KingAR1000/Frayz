/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const HTML = "http://www.w3.org/1999/xhtml";
const MAX_RESULTS = 60;
const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  FrayzTabSleeper: "moz-src:///browser/components/frayz/FrayzTabSleeper.sys.mjs",
  FrayzWorkspaces: "moz-src:///browser/components/frayz/FrayzWorkspaces.sys.mjs",
});

function webTabs(win) {
  return win.gBrowser.visibleTabs.filter(tab => {
    let uri = tab.linkedBrowser?.currentURI;
    return !tab.closing && (uri?.schemeIs("http") || uri?.schemeIs("https"));
  });
}

function tidyCandidates(win, duplicates) {
  if (win.PrivateBrowsingUtils.isWindowPrivate(win)) {
    return [];
  }
  let tabs = webTabs(win);
  let seen = new Set();
  let candidates = [];
  let now = Date.now();
  if (duplicates) {
    tabs.sort((a, b) =>
      Number(!!b.selected) - Number(!!a.selected) ||
      Number(!!b.pinned) - Number(!!a.pinned) ||
      b.lastAccessed - a.lastAccessed
    );
  }
  for (let tab of tabs) {
    if (duplicates) {
      let key = `${tab.userContextId}:${tab.linkedBrowser.currentURI.spec}`;
      if (!seen.has(key)) {
        seen.add(key);
        continue;
      }
      if (tab.group) {
        continue;
      }
    }
    if (lazy.FrayzTabSleeper.canSleep(tab, now, 0)) {
      candidates.push(tab);
    }
  }
  return candidates;
}

async function tidy(win, duplicates) {
  let candidates = tidyCandidates(win, duplicates);
  let { l10n } = win.document;
  let [title, message] = await l10n.formatValues([
    { id: duplicates ? "frayz-close-title" : "frayz-unload-title" },
    {
      id: !candidates.length
        ? "frayz-tidy-empty"
        : duplicates ? "frayz-close-confirm" : "frayz-unload-confirm",
      args: { count: candidates.length },
    },
  ]);
  if (win.closed || !win.gBrowser) {
    return;
  }
  if (!candidates.length) {
    Services.prompt.alert(win, title, message);
    return;
  }
  if (!Services.prompt.confirm(win, title, message)) {
    return;
  }
  let eligible = new Set(tidyCandidates(win, duplicates));
  for (let tab of candidates) {
    if (eligible.has(tab)) {
      if (duplicates) {
        win.gBrowser.removeTab(tab, { animate: false });
      } else {
        win.gBrowser.discardBrowser(tab);
      }
    }
  }
}

function copyLinks(win) {
  let links = webTabs(win).map(tab => tab.linkedBrowser.currentURI.displaySpec);
  if (links.length) {
    Cc["@mozilla.org/widget/clipboardhelper;1"]
      .getService(Ci.nsIClipboardHelper)
      .copyString(links.join("\n"));
  }
}

const COMMANDS = [
  ["New tab", "cmd_newNavigatorTab", "Ctrl+T"],
  ["Customize Frayz", win => win.openTrustedLinkIn("about:frayz#customize", "tab")],
  ["Tidy: sleep background tabs", win => tidy(win, false)],
  ["Tidy: close duplicate tabs", win => tidy(win, true)],
  ["Copy visible web tab links", copyLinks],
  ["Frayz Hub", win => win.switchToTabHavingURI("about:frayz", true)],
  ["Frayz Privacy Policy", win => win.openTrustedLinkIn("about:frayz#privacy", "tab")],
  ["Frayz Terms of Use", win => win.openTrustedLinkIn("about:frayz#terms", "tab")],
  ["Frayz credits", win => win.openTrustedLinkIn("about:frayz#credits", "tab")],
  ["New window", "cmd_newNavigator", "Ctrl+N"],
  ["New private window", "Tools:PrivateBrowsing", "Ctrl+Shift+P"],
  ["Reopen closed tab", "History:UndoCloseTab", "Ctrl+Shift+T"],
  ["Close tab", "cmd_close", "Ctrl+W"],
  ["Duplicate tab", win => win.gBrowser.duplicateTab(win.gBrowser.selectedTab)],
  [
    "Pin or unpin tab",
    win => {
      let tab = win.gBrowser.selectedTab;
      if (tab.pinned) {
        win.gBrowser.unpinTab(tab);
      } else {
        win.gBrowser.pinTab(tab);
      }
    },
  ],
  ["Mute or unmute tab", win => win.gBrowser.selectedTab.toggleMuteAudio()],
  ["Open split view", win => win.BrowserCommands.addTabSplitView()],
  ["Close split view", win => win.BrowserCommands.separateTabSplitView()],
  [
    "Show or hide sidebar",
    win => win.SidebarController.handleToolbarButtonClick(),
  ],
  [
    "Auto-hide sidebar: turn on or off",
    () =>
      ChromeUtils.importESModule(
        "moz-src:///browser/components/frayz/FrayzSidebar.sys.mjs"
      ).FrayzSidebar.toggleAutohide(),
  ],
  [
    "Edit workspace: colour and light or dark",
    win => {
      let { FrayzWorkspaces } = ChromeUtils.importESModule(
        "moz-src:///browser/components/frayz/FrayzWorkspaces.sys.mjs"
      );
      FrayzWorkspaces.openEditor(win, FrayzWorkspaces.active(win));
    },
  ],
  ["Reload page", "Browser:Reload", "Ctrl+R"],
  ["Find in page", "cmd_find", "Ctrl+F"],
  ["Print page", "cmd_print", "Ctrl+P"],
  ["Save page", "Browser:SavePage", "Ctrl+S"],
  ["Take screenshot", "Browser:Screenshot", "Ctrl+Shift+S"],
  ["Bookmark page", "Browser:AddBookmarkAs", "Ctrl+D"],
  [
    "Copy page address",
    win => {
      let uri = win.gBrowser.selectedBrowser.currentURI;
      let original =
        uri.schemeIs("about") &&
        uri.filePath == "reader" &&
        new URLSearchParams(uri.query).get("url");
      Cc["@mozilla.org/widget/clipboardhelper;1"]
        .getService(Ci.nsIClipboardHelper)
        .copyString(original || uri.displaySpec);
    },
  ],
  ["Zoom in", "cmd_fullZoomEnlarge", "Ctrl++"],
  ["Zoom out", "cmd_fullZoomReduce", "Ctrl+-"],
  ["Reset zoom", "cmd_fullZoomReset", "Ctrl+0"],
  ["Full screen", "View:FullScreen", "F11"],
  ["History", "Browser:ShowAllHistory", "Ctrl+Shift+H"],
  ["Bookmarks", "Browser:ShowAllBookmarks", "Ctrl+Shift+O"],
  ["Downloads", "Tools:Downloads", "Ctrl+Shift+Y"],
  ["Extensions and themes", "Tools:Addons", "Ctrl+Shift+A"],
  ["Passwords", win => win.LoginHelper.openPasswordManager(win)],
  ["Settings", win => win.openPreferences()],
  ["Clear browsing data", "Tools:Sanitize", "Ctrl+Shift+Del"],
  [
    "Pause or resume blocking on this site",
    win => {
      let panel = win.document.getElementById("frayz-shield");
      if (!panel.hasAttribute("open")) {
        panel.click();
      }
      panel.querySelector(".frayz-shield-toggle").click();
    },
  ],
  [
    "Import data from another browser",
    win =>
      ChromeUtils.importESModule(
        "resource:///modules/MigrationUtils.sys.mjs"
      ).MigrationUtils.showMigrationWizard(win, {}),
  ],
  ["Shields dashboard", win => win.switchToTabHavingURI("about:shields", true)],
  [
    "New workspace",
    win =>
      ChromeUtils.importESModule(
        "moz-src:///browser/components/frayz/FrayzWorkspaces.sys.mjs"
      ).FrayzWorkspaces.create(win),
  ],
  [
    "Next workspace",
    win =>
      ChromeUtils.importESModule(
        "moz-src:///browser/components/frayz/FrayzWorkspaces.sys.mjs"
      ).FrayzWorkspaces.cycle(win, 1),
  ],
  [
    "Previous workspace",
    win =>
      ChromeUtils.importESModule(
        "moz-src:///browser/components/frayz/FrayzWorkspaces.sys.mjs"
      ).FrayzWorkspaces.cycle(win, -1),
  ],
  ["Picture-in-Picture", "View:PictureInPicture", "Ctrl+Shift+]"],
  ["Welcome to Frayz", win => win.openTrustedLinkIn("about:frayz", "tab")],
  ["View page source", "View:PageSource", "Ctrl+U"],
  ["Quit Frayz", "cmd_quitApplication", "Ctrl+Q"],
];

export const FrayzPalette = {
  attach(win) {
    win.addEventListener(
      "keydown",
      event => {
        if (
          event.key.toLowerCase() == "e" &&
          event.getModifierState("Accel") &&
          !event.shiftKey &&
          !event.altKey
        ) {
          event.preventDefault();
          event.stopPropagation();
          this.toggle(win);
        }
      },
      true
    );
  },

  toggle(win, query = "") {
    let doc = win.document;
    let root = doc.getElementById("frayz-palette");
    if (root) {
      root.remove();
      win.gBrowser.selectedBrowser.focus();
      return;
    }

    root = doc.createElementNS(HTML, "div");
    root.id = "frayz-palette";
    let box = doc.createElementNS(HTML, "div");
    box.className = "frayz-palette-box";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", "Commands");
    let input = doc.createElementNS(HTML, "input");
    input.className = "frayz-palette-input";
    input.value = query;
    doc.l10n.setAttributes(input, "frayz-palette-search");
    input.setAttribute("aria-label", "Search commands and tabs");
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-controls", "frayz-palette-list");
    input.setAttribute("aria-expanded", "true");
    let list = doc.createElementNS(HTML, "ul");
    list.id = "frayz-palette-list";
    list.setAttribute("role", "listbox");
    let footer = doc.createElementNS(HTML, "div");
    footer.className = "frayz-palette-footer";
    footer.setAttribute("role", "status");
    box.append(input, list, footer);
    root.append(box);
    doc.documentElement.append(root);

    let items = [];
    let selected = 0;

    let close = () => {
      root.remove();
      win.gBrowser.selectedBrowser.focus();
    };

    let run = item => {
      close();
      if (!item) {
        return;
      }
      try {
        item.run();
      } catch (e) {
        console.error(e);
      }
    };

    let select = index => {
      selected = index;
      [...list.children].forEach((li, i) => {
        li.setAttribute("aria-selected", i == selected);
        if (i == selected) {
          input.setAttribute("aria-activedescendant", li.id);
          li.scrollIntoView({ block: "nearest" });
        }
      });
    };

    let render = () => {
      let search = input.value.trimStart().toLowerCase();
      let tabsOnly = search.startsWith("@");
      let commandsOnly = search.startsWith(">");
      let words = search.replace(/^[@>]/, "").split(/\s+/).filter(Boolean);
      let matches = text => {
        let lower = text.toLowerCase();
        return words.every(w => lower.includes(w));
      };
      items = [];
      let commands = tabsOnly ? [] : COMMANDS.slice();
      if (!tabsOnly && doc.getElementById("frayz-workspaces")) {
        let spaces = lazy.FrayzWorkspaces;
        let active = spaces.active(win);
        let tab = win.gBrowser.selectedTab;
        for (let { id, name } of spaces.list) {
          if (id != active) {
            commands.push([`Switch workspace: ${name}`, () => spaces.switchTo(win, id)]);
            if (!tab.pinned && !tab.splitview && !tab.group) {
              commands.push([`Move tab to workspace: ${name}`, () => spaces.moveTab(win, tab, id)]);
            }
          }
        }
      }
      for (let [label, action, hint] of commands) {
        if (typeof action == "string" && !doc.getElementById(action)) {
          continue;
        }
        if (matches(label)) {
          items.push({
            label,
            hint: hint?.replace(
              "Ctrl",
              win.AppConstants.platform == "macosx" ? "Cmd" : "Ctrl"
            ),
            run:
              typeof action == "string"
                ? () => doc.getElementById(action).doCommand()
                : () => action(win),
          });
        }
      }
      if (!commandsOnly && (tabsOnly || words.length)) {
        for (let tab of win.gBrowser.tabs) {
          if (items.length >= MAX_RESULTS) {
            break;
          }
          let url = tab.linkedBrowser?.currentURI?.displaySpec ?? "";
          if (
            !tab.closing &&
            tab != win.gBrowser.selectedTab &&
            (!tab.hidden ||
              win.SessionStore.getCustomTabValue(tab, "hiddenBy") ==
                "frayz-workspaces") &&
            matches(tab.label + " " + url)
          ) {
            items.push({
              label: tab.label,
              hint: "Switch to tab",
              run: () => {
                if (tab.hidden) {
                  lazy.FrayzWorkspaces.reveal(win, tab);
                }
                if (!tab.hidden && tab.isConnected) {
                  win.gBrowser.selectedTab = tab;
                }
              },
            });
          }
        }
      }
      items = items.slice(0, MAX_RESULTS);
      input.removeAttribute("aria-activedescendant");
      doc.l10n.setAttributes(footer, items.length ? "frayz-commands-hint" : "frayz-tabs-empty");
      list.replaceChildren(
        ...items.map((item, i) => {
          let li = doc.createElementNS(HTML, "li");
          li.id = "frayz-palette-item-" + i;
          li.setAttribute("role", "option");
          let label = doc.createElementNS(HTML, "span");
          label.textContent = item.label;
          li.append(label);
          if (item.hint) {
            let hint = doc.createElementNS(HTML, "kbd");
            hint.textContent = item.hint;
            li.append(hint);
          }
          li.addEventListener("click", () => run(item));
          li.addEventListener("mouseenter", () => select(i));
          return li;
        })
      );
      select(0);
    };

    input.addEventListener("input", render);
    input.addEventListener("keydown", event => {
      if (event.isComposing) {
        return;
      }
      if (event.key == "Tab") {
        event.preventDefault();
        return;
      }
      if (event.key == "ArrowDown" || event.key == "ArrowUp") {
        event.preventDefault();
        let step = event.key == "ArrowDown" ? 1 : -1;
        select((selected + step + items.length) % (items.length || 1));
      } else if (event.key == "Enter") {
        event.preventDefault();
        if (items[selected]) {
          run(items[selected]);
        }
      } else if (event.key == "Escape") {
        event.preventDefault();
        close();
      }
    });
    root.addEventListener("mousedown", event => {
      if (event.target == root) {
        close();
      }
    });

    render();
    input.focus();
  },
};
