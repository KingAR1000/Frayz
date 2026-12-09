/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const HTML = "http://www.w3.org/1999/xhtml";
const MAX_RESULTS = 9;

const COMMANDS = [
  ["New tab", "cmd_newNavigatorTab", "Ctrl+T"],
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

  toggle(win) {
    let doc = win.document;
    let root = doc.getElementById("frayz-palette");
    if (root) {
      root.remove();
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
    input.placeholder = "Type a command or a tab name";
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-controls", "frayz-palette-list");
    input.setAttribute("aria-expanded", "true");
    let list = doc.createElementNS(HTML, "ul");
    list.id = "frayz-palette-list";
    list.setAttribute("role", "listbox");
    box.append(input, list);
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
      let words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
      let matches = text => words.every(w => text.toLowerCase().includes(w));
      items = [];
      for (let [label, action, hint] of COMMANDS) {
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
      if (words.length) {
        for (let tab of win.gBrowser.tabs) {
          let url = tab.linkedBrowser.currentURI.displaySpec;
          if (
            tab != win.gBrowser.selectedTab &&
            (!tab.hidden ||
              win.SessionStore.getCustomTabValue(tab, "hiddenBy") ==
                "frayz-workspaces") &&
            matches(tab.label + " " + url)
          ) {
            items.push({
              label: tab.label,
              hint: "Switch to tab",
              run: () => (win.gBrowser.selectedTab = tab),
            });
          }
        }
      }
      items = items.slice(0, MAX_RESULTS);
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
          li.addEventListener("mousemove", () => select(i));
          return li;
        })
      );
      select(0);
    };

    input.addEventListener("input", render);
    input.addEventListener("keydown", event => {
      if (event.key == "ArrowDown" || event.key == "ArrowUp") {
        event.preventDefault();
        let step = event.key == "ArrowDown" ? 1 : -1;
        select((selected + step + items.length) % (items.length || 1));
      } else if (event.key == "Enter") {
        event.preventDefault();
        run(items[selected]);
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
