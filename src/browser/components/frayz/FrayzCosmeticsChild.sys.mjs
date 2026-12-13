/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const GENERIC_SHARED_KEY = "frayz:cosmetic";
const sheetService = Cc[
  "@mozilla.org/content/style-sheet-service;1"
].getService(Ci.nsIStyleSheetService);

function sheetFor(css) {
  return sheetService.preloadSheet(
    Services.io.newURI(
      "data:text/css;charset=utf-8," + encodeURIComponent(css)
    ),
    Ci.nsIStyleSheetService.AGENT_SHEET
  );
}

// One parsed copy per process, shared by every document in it.
let genericSheet;
let genericSource;

function getGenericSheet() {
  let css = Services.cpmm.sharedData.get(GENERIC_SHARED_KEY);
  if (css !== genericSource) {
    genericSource = css;
    genericSheet = css ? sheetFor(css) : null;
  }
  return genericSheet;
}

const AD_NAME =
  /(?:^|[-_ ])(?:ad|ads|advert|adverts|advertisement|adslot|adunit|dfp|gpt)(?:[-_ ]|$)/i;
const SWEEP_DELAYS_MS = [0, 1500, 5000];

/**
 * Hides the boxes that blocked ads leave behind.
 */
export class FrayzCosmeticsChild extends JSWindowActorChild {
  async handleEvent(event) {
    if (event.type != "DOMDocElementInserted") {
      if (event.target == this.document) {
        this.scheduleSweeps();
      }
      return;
    }
    let win = this.contentWindow;
    let host = this.document?.location?.hostname;
    if (!win || !host) {
      return;
    }
    let rules = await this.sendQuery("Rules", { host });
    if (!rules || win.closed) {
      return;
    }
    this._active = true;
    let utils = win.windowUtils;
    let generic = rules.generic && getGenericSheet();
    if (generic) {
      utils.addSheet(generic, Ci.nsIDOMWindowUtils.AGENT_SHEET);
    }
    if (rules.css) {
      utils.addSheet(sheetFor(rules.css), Ci.nsIDOMWindowUtils.AGENT_SHEET);
    }
    if (this.document?.readyState != "loading") {
      this.scheduleSweeps();
    }
  }

  scheduleSweeps() {
    let win = this.contentWindow;
    if (!this._active || !win || this._scheduled) {
      return;
    }
    this._scheduled = true;
    let remaining = SWEEP_DELAYS_MS.length;
    for (let delay of SWEEP_DELAYS_MS) {
      win.setTimeout(() => {
        if (!--remaining) {
          this._scheduled = false;
        }
        try {
          this.sweep();
        } catch (e) {}
      }, delay);
    }
  }

  // Collapses containers named like ad slots that ended up with nothing in
  // them, which sites often reserve space for.
  sweep() {
    let doc = this.document;
    let win = this.contentWindow;
    if (!doc?.body || !win) {
      return;
    }
    let candidates = doc.body.querySelectorAll(
      "div[class*='ad' i], div[id*='ad' i], aside[class*='ad' i], ins.adsbygoogle, div[class*='dfp' i], div[id*='gpt' i]"
    );
    this.restoreFilled();
    let checked = 0;
    for (let el of candidates) {
      if (++checked > 400) {
        break;
      }
      if (
        !AD_NAME.test(el.className?.baseVal ?? el.className) &&
        !AD_NAME.test(el.id) &&
        el.localName != "ins"
      ) {
        continue;
      }
      let hidden = win.getComputedStyle(el).display == "none";
      if (!hidden) {
        let rect = el.getBoundingClientRect();
        if (rect.height < 40 || rect.width < 40 || !this.isEmpty(el, 40)) {
          continue;
        }
        this.hide(el);
      }
      // Wrappers that only reserved space for the slot.
      let parent = el.parentElement;
      for (let depth = 0; parent && depth < 4; depth++) {
        if (
          parent == doc.body ||
          parent.localName == "main" ||
          parent.localName == "article" ||
          parent.getBoundingClientRect().height < 40 ||
          !this.isEmpty(parent, 0)
        ) {
          break;
        }
        this.hide(parent);
        parent = parent.parentElement;
      }
    }
  }

  signature(el) {
    return `${el.getElementsByTagName("*").length}:${el.textContent.length}`;
  }

  hide(el) {
    this._hidden ??= new Map();
    this._hidden.set(el, this.signature(el));
    el.style.setProperty("display", "none", "important");
    if (!this._observer) {
      let win = this.contentWindow;
      let pending = false;
      this._observer = new win.MutationObserver(() => {
        if (pending) {
          return;
        }
        pending = true;
        win.setTimeout(() => {
          pending = false;
          try {
            this.restoreFilled();
          } catch (e) {}
        }, 500);
      });
      this._observer.observe(this.document.body, {
        childList: true,
        subtree: true,
      });
    }
  }

  // Shows a collapsed slot again once the page puts something into it.
  restoreFilled() {
    for (let [el, signature] of this._hidden ?? []) {
      if (!el.isConnected) {
        this._hidden.delete(el);
      } else if (this.signature(el) != signature) {
        this._hidden.delete(el);
        el.style.removeProperty("display");
      }
    }
    if (this._observer && !this._hidden.size) {
      this._observer.disconnect();
      this._observer = null;
    }
  }

  isEmpty(el, maxText) {
    let text = el.textContent.trim();
    if (
      text.length > maxText &&
      !/^(advertisement|ad|sponsored)$/i.test(text)
    ) {
      return false;
    }
    for (let media of el.querySelectorAll(
      "img, video, canvas, svg, iframe, object, embed, input, button, a[href]"
    )) {
      let box = media.getBoundingClientRect();
      if (box.width > 8 && box.height > 8) {
        return false;
      }
    }
    return true;
  }
}
