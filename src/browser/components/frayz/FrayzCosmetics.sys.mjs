/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const PREF_COSMETIC = "frayz.shields.cosmetic";
const PREF_BLOCKING = "privacy.trackingprotection.content.protection.enabled";
const GENERIC_SHARED_KEY = "frayz:cosmetic";
const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  ContentBlockingAllowList:
    "resource://gre/modules/ContentBlockingAllowList.sys.mjs",
});

const HIDE = "{display:none!important}";
const STYLE = /^(.+):style\(([^{}]+)\)$/;
const UNSAFE_STYLE = /url\(|image-set\(|@|\\|expression|-moz-binding/i;

// A rule is either a selector to hide or "selector{declarations}".
function toCSS(rule) {
  return rule.endsWith("}") ? rule : rule + HIDE;
}

// Selectors that need a script to evaluate, which plain CSS cannot express.
const PROCEDURAL =
  /:(?:-abp-|has-text|contains|matches-|min-text-length|upward|xpath|remove|style|watch-attr|nth-ancestor|others|spath|if|if-not)\b|[{}]|^\+js|\\$/;

function hostSuffixes(host) {
  let out = [];
  for (let at = 0; at >= 0; at = host.indexOf(".", at) + 1 || -1) {
    out.push(host.slice(at));
  }
  return out;
}

/**
 * Hides the boxes that blocked ads leave behind, using the element hiding
 * rules ("##" lines) of the same filter lists that drive request blocking.
 */
export const FrayzCosmetics = {
  _sites: new Map(),
  _exceptions: new Map(),
  _noGeneric: new Set(),
  _registered: false,

  get enabled() {
    return (
      Services.prefs.getBoolPref(PREF_COSMETIC, true) &&
      Services.prefs.getBoolPref(PREF_BLOCKING, false)
    );
  },

  /**
   * @param {string[]} texts Filter lists in Adblock Plus syntax.
   */
  load(texts) {
    let generic = new Set();
    let genericExceptions = new Set();
    let sites = new Map();
    let exceptions = new Map();
    let add = (map, host, selector) => {
      let list = map.get(host);
      if (!list) {
        map.set(host, (list = []));
      }
      list.push(selector);
    };
    for (let text of texts) {
      for (let line of text.split("\n")) {
        let match = /^([^#\s]*)#(@?)#(.+)$/.exec(line.trim());
        if (!match || line.startsWith("!")) {
          continue;
        }
        let [, domains, isException, selector] = match;
        let style = STYLE.exec(selector);
        if (style) {
          if (PROCEDURAL.test(style[1]) || UNSAFE_STYLE.test(style[2])) {
            continue;
          }
          selector = `${style[1]}{${style[2]}}`;
        } else if (PROCEDURAL.test(selector)) {
          continue;
        }
        if (!domains) {
          (isException ? genericExceptions : generic).add(selector);
          continue;
        }
        let hosts = domains.split(",");
        if (hosts.some(host => host.startsWith("~") && host.includes("*"))) {
          continue;
        }
        let positive = hosts.filter(
          host => !host.startsWith("~") && !host.includes("*")
        );
        let negative = hosts
          .filter(host => host.startsWith("~"))
          .map(host => host.slice(1));
        if (!positive.length) {
          // "Everywhere except": keep it off those hosts by never showing
          // them the rule at all.
          continue;
        }
        for (let host of positive) {
          add(isException ? exceptions : sites, host, selector);
        }
        if (!isException) {
          for (let host of negative) {
            add(exceptions, host, selector);
          }
        }
      }
    }
    for (let selector of genericExceptions) {
      generic.delete(selector);
    }
    let noGeneric = new Set();
    for (let [host, selectors] of exceptions) {
      if (selectors.some(selector => generic.has(selector))) {
        noGeneric.add(host);
      }
    }
    this._sites = sites;
    this._exceptions = exceptions;
    this._noGeneric = noGeneric;
    this._generic = generic;
    Services.ppmm.sharedData.set(
      GENERIC_SHARED_KEY,
      Array.from(generic, toCSS).join("\n")
    );
    Services.ppmm.sharedData.flush();
    this.register();
  },

  register() {
    if (this._registered) {
      return;
    }
    this._registered = true;
    ChromeUtils.registerWindowActor("FrayzCosmetics", {
      parent: {
        esModuleURI:
          "moz-src:///browser/components/frayz/FrayzCosmetics.sys.mjs",
      },
      child: {
        esModuleURI:
          "moz-src:///browser/components/frayz/FrayzCosmeticsChild.sys.mjs",
        events: {
          DOMDocElementInserted: {},
          DOMContentLoaded: {},
          load: { capture: true },
        },
      },
      matches: ["http://*/*", "https://*/*"],
      allFrames: true,
    });
  },

  /**
   * @param {string} host
   * @returns {{generic: boolean, css: string}} What a document on host hides.
   */
  rulesFor(host) {
    let suffixes = hostSuffixes(host.replace(/\.$/, ""));
    let excluded = new Set();
    for (let suffix of suffixes) {
      for (let selector of this._exceptions.get(suffix) ?? []) {
        excluded.add(selector);
      }
    }
    let selectors = [];
    for (let suffix of suffixes) {
      for (let selector of this._sites.get(suffix) ?? []) {
        if (!excluded.has(selector)) {
          selectors.push(toCSS(selector));
        }
      }
    }
    let generic = !suffixes.some(suffix => this._noGeneric.has(suffix));
    if (!generic) {
      for (let selector of this._generic) {
        if (!excluded.has(selector)) {
          selectors.push(toCSS(selector));
        }
      }
    }
    return { generic, css: selectors.join("\n") };
  },
};

/**
 *
 */
export class FrayzCosmeticsParent extends JSWindowActorParent {
  receiveMessage({ data }) {
    if (!FrayzCosmetics.enabled) {
      return null;
    }
    let browser = this.browsingContext.top.embedderElement;
    if (!browser) {
      return null;
    }
    // "Turn off protections for this site" also turns this off.
    if (
      lazy.ContentBlockingAllowList.canHandle(browser) &&
      lazy.ContentBlockingAllowList.includes(browser)
    ) {
      return null;
    }
    return FrayzCosmetics.rulesFor(data.host);
  }
}
