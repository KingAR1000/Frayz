import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const source = new URL("../../src/browser/components/frayz/", import.meta.url);
const modules = {
  webrtcUI: { browserHasStreams: browser => !!browser.streaming },
  BrowserWindowTracker: { orderedWindows: [] },
};
let confirmed = true;
const world = {
  ChromeUtils: { defineESModuleGetters: lazy => Object.assign(lazy, modules) },
  XPCOMUtils: {
    defineLazyPreferenceGetter: (lazy, name, key, value) => (lazy[name] = value),
  },
  Services: { prompt: { confirm: () => confirmed, alert() {} } },
};

function load(name, expression) {
  let code = readFileSync(new URL(`${name}.sys.mjs`, source), "utf8")
    .replace(/^import .*;$/gm, "")
    .replace("export const ", "const ");
  return runInNewContext(`${code}\n${expression}`, { ...world });
}

const sleeper = modules.FrayzTabSleeper = load("FrayzTabSleeper", "FrayzTabSleeper");
const tidy = load("FrayzPalette", "tidy");

function tab(properties = {}) {
  return {
    userContextId: 0,
    linkedPanel: "panel",
    hasAttribute: name => name == "busy" && properties.busy,
    lastAccessed: Date.now() - 1000,
    linkedBrowser: {
      currentURI: { spec: "https://example.org/", schemeIs: s => s == "https" },
      streaming: properties.streaming,
    },
    ...properties,
  };
}

function browser(tabs) {
  return {
    PrivateBrowsingUtils: { isWindowPrivate: win => !!win.private },
    document: { l10n: { formatValues: async keys => keys.map(key => key.id) } },
    gBrowser: {
      visibleTabs: tabs.filter(t => !t.hidden),
      removeTab: t => (t.removed = true),
      discardBrowser: t => (t.asleep = true),
      tabs,
    },
  };
}

test("tidy preserves selected, pinned, busy, hidden and media tabs", async () => {
  let protectedTabs = ["selected", "pinned", "streaming", "soundPlaying", "hidden",
    "splitview", "busy", "multiselected", "pictureinpicture", "undiscardable"]
    .map(key => tab({ [key]: true }));
  let normal = tab();
  await tidy(browser([normal, ...protectedTabs]), false);
  assert.equal(normal.asleep, true);
  assert.ok(protectedTabs.every(t => !t.asleep));
});

test("duplicate cleanup respects container, URL, groups and confirmation", async () => {
  let first = tab();
  let keep = [tab({ selected: true }), tab({ userContextId: 1 }), tab({ group: {} }),
    tab({ hidden: true }), tab({ pinned: true }), tab()];
  keep.at(-1).linkedBrowser.currentURI.spec += "#other";
  let win = browser([first, ...keep]);
  confirmed = false;
  await tidy(win, true);
  assert.ok(!first.removed);
  confirmed = true;
  await tidy(win, true);
  assert.ok(first.removed);
  assert.ok(keep.every(t => !t.removed));
});

test("default idle sweep skips session history and recent tabs", () => {
  let recent = tab();
  let old = tab({ lastAccessed: Date.now() - 21 * 60000 });
  let hidden = tab({ hidden: true, lastAccessed: old.lastAccessed });
  let privateTab = tab({ lastAccessed: old.lastAccessed });
  modules.BrowserWindowTracker.orderedWindows = [
    browser([recent, old, hidden]),
    { ...browser([privateTab]), private: true },
  ];
  assert.equal(sleeper.sweep(), 1);
  assert.ok(old.asleep && !recent.asleep);
  assert.ok(!hidden.asleep && !privateTab.asleep);
});

test("tidy rechecks eligibility after translation and confirmation", async () => {
  let normal = tab();
  let pending = tidy(browser([normal]), false);
  normal.selected = true;
  await pending;
  assert.ok(!normal.asleep);
});

test("tidy skips private windows and tabs with unload handlers", async () => {
  let draft = tab();
  draft.linkedBrowser.browsingContext = { currentWindowGlobal: { hasBeforeUnload: true } };
  let normal = tab();
  let win = browser([draft, normal]);
  win.private = true;
  await tidy(win, false);
  assert.ok(!normal.asleep);
  win.private = false;
  await tidy(win, true);
  await tidy(win, false);
  assert.ok(!draft.removed && !draft.asleep);
});

test("cosmetic passes coalesce during load and can run again after completion", () => {
  let code = readFileSync(new URL("FrayzCosmeticsChild.sys.mjs", source), "utf8");
  let actor = runInNewContext(
    `${code.replace("export class", "class")}\nnew FrayzCosmeticsChild()`,
    {
      Cc: { "@mozilla.org/content/style-sheet-service;1": { getService() {} } },
      Ci: {},
      JSWindowActorChild: class {},
    }
  );
  let timers = [];
  actor.contentWindow = { setTimeout: callback => timers.push(callback) };
  actor._active = true;
  actor.scheduleSweeps();
  actor.scheduleSweeps();
  assert.equal(timers.length, 3);
  timers.splice(0).forEach(callback => callback());
  actor.scheduleSweeps();
  assert.equal(timers.length, 3);
});
