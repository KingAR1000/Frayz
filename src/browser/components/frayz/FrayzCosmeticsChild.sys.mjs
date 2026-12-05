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

/**
 *
 */
export class FrayzCosmeticsChild extends JSWindowActorChild {
  async handleEvent() {
    let win = this.contentWindow;
    let host = this.document?.location?.hostname;
    if (!win || !host) {
      return;
    }
    let rules = await this.sendQuery("Rules", { host });
    if (!rules || win.closed) {
      return;
    }
    let utils = win.windowUtils;
    let generic = rules.generic && getGenericSheet();
    if (generic) {
      utils.addSheet(generic, Ci.nsIDOMWindowUtils.AGENT_SHEET);
    }
    if (rules.css) {
      utils.addSheet(sheetFor(rules.css), Ci.nsIDOMWindowUtils.AGENT_SHEET);
    }
  }
}
