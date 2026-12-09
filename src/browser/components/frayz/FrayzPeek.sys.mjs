/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const PREF_ENABLED = "frayz.peek.enabled";

/**
 * Peek shows a link in a floating card over the page. Shift-clicking a
 * link opens it; Escape or a click outside closes it.
 */
export const FrayzPeek = {
  get enabled() {
    return Services.prefs.getBoolPref(PREF_ENABLED, true);
  },

  /**
   * @param {Window} win
   * @param {string} href
   * @param {object} params
   *   The same load parameters a link click hands to openLinkIn.
   * @returns {boolean} Whether the link was taken.
   */
  open(win, href, params = {}) {
    let uri;
    try {
      uri = Services.io.newURI(href);
    } catch (e) {
      return false;
    }
    if (
      !this.enabled ||
      !win.gBrowser ||
      !win.toolbar.visible ||
      !(uri.schemeIs("https") || uri.schemeIs("http"))
    ) {
      return false;
    }
    this.close(win);
    let doc = win.document;
    let root = doc.createElement("div");
    root.id = "frayz-peek";
    let card = doc.createElement("div");
    card.className = "frayz-peek-card";
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", "Link preview");
    let bar = doc.createElement("div");
    bar.className = "frayz-peek-bar";
    let host = doc.createElement("span");
    host.className = "frayz-peek-host";
    host.textContent = uri.displayHost;
    let expand = doc.createElement("button");
    expand.textContent = "Open as tab";
    let shut = doc.createElement("button");
    shut.className = "frayz-peek-close";
    shut.textContent = "\u00d7";
    shut.title = "Close (Esc)";
    shut.setAttribute("aria-label", "Close preview");
    bar.append(host, expand, shut);

    let browser = doc.createXULElement("browser");
    browser.setAttribute("type", "content");
    browser.setAttribute("remote", "true");
    browser.setAttribute("maychangeremoteness", "true");
    browser.setAttribute("messagemanagergroup", "browsers");
    browser.setAttribute("disableglobalhistory", "true");
    browser.setAttribute("nodefaultsrc", "true");
    browser.setAttribute("context", "contentAreaContextMenu");
    browser.setAttribute("tooltip", "aHTMLTooltip");
    browser.setAttribute("autocompletepopup", "PopupAutoComplete");
    if (params.userContextId) {
      browser.setAttribute("usercontextid", params.userContextId);
    }
    card.append(bar, browser);
    root.append(card);
    doc.getElementById("tabbrowser-tabbox").append(root);

    let current = () => {
      let spec = browser.currentURI?.spec;
      return spec && spec != "about:blank" ? spec : href;
    };
    let onKey = event => {
      if (event.key == "Escape") {
        event.preventDefault();
        event.stopPropagation();
        this.close(win);
      }
    };
    let onSelect = () => this.close(win);
    let listener = {
      QueryInterface: ChromeUtils.generateQI([
        "nsIWebProgressListener",
        "nsISupportsWeakReference",
      ]),
      onLocationChange(progress, request, location) {
        if (progress.isTopLevel) {
          host.textContent = location.displayHost || location.displaySpec;
        }
      },
      onStateChange() {},
      onProgressChange() {},
      onStatusChange() {},
      onSecurityChange() {},
      onContentBlockingEvent() {},
    };
    root._frayzClose = () => {
      win.removeEventListener("keydown", onKey, true);
      win.gBrowser.tabContainer.removeEventListener("TabSelect", onSelect);
      try {
        browser.removeProgressListener(listener);
      } catch (e) {}
      root.remove();
    };
    root._frayzListener = listener;
    win.addEventListener("keydown", onKey, true);
    win.gBrowser.tabContainer.addEventListener("TabSelect", onSelect);
    root.addEventListener("mousedown", event => {
      if (event.target == root) {
        this.close(win);
      }
    });
    shut.addEventListener("click", () => this.close(win));
    expand.addEventListener("click", () => {
      let url = current();
      this.close(win);
      win.openTrustedLinkIn(url, "tab", {
        userContextId: params.userContextId,
      });
    });

    browser.addProgressListener(listener, Ci.nsIWebProgress.NOTIFY_LOCATION);
    browser.fixupAndLoadURIString(href, {
      triggeringPrincipal:
        params.triggeringPrincipal ??
        Services.scriptSecurityManager.createNullPrincipal({}),
      referrerInfo: params.referrerInfo,
      policyContainer: params.policyContainer,
    });
    browser.focus();
    return true;
  },

  close(win) {
    win.document.getElementById("frayz-peek")?._frayzClose();
  },
};
