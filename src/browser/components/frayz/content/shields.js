/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

{
  const { FrayzShields } = ChromeUtils.importESModule(
    "moz-src:///browser/components/frayz/FrayzShields.sys.mjs"
  );
  const numberFormat = new Intl.NumberFormat();
  const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: "short" });
  const $ = id => document.getElementById(id);

  const BOOL_PREFS = {
    "opt-blocking": ["privacy.trackingprotection.content.protection.enabled"],
    "opt-cosmetic": ["frayz.shields.cosmetic"],
    "opt-safebrowsing": [
      "browser.safebrowsing.malware.enabled",
      "browser.safebrowsing.phishing.enabled",
    ],
    "opt-suggest": [
      "browser.search.suggest.enabled",
      "browser.urlbar.suggest.searches",
    ],
  };
  const INT_PREFS = {
    "opt-sleep": "frayz.tabsleep.minutes",
    "opt-archive": "frayz.tabarchive.days",
  };

  function renderStats() {
    let { total, days, hosts } = FrayzShields.stats;
    $("total").textContent = numberFormat.format(total);
    let max = Math.max(1, ...days.map(day => day.count));
    $("days").replaceChildren(
      ...days.map(day => {
        let item = document.createElement("li");
        let bar = document.createElement("span");
        bar.className = "bar";
        bar.style.height = `${Math.round((day.count / max) * 100)}%`;
        let count = document.createElement("span");
        count.className = "count";
        count.textContent = numberFormat.format(day.count);
        let label = document.createElement("span");
        label.className = "label";
        label.textContent = dayFormat.format(new Date(day.date + "T12:00:00"));
        item.append(count, bar, label);
        return item;
      })
    );
    let top = Math.max(1, ...hosts.map(entry => entry.count));
    $("hosts").replaceChildren(
      ...hosts.map(entry => {
        let item = document.createElement("li");
        item.style.setProperty("--share", `${(entry.count / top) * 100}%`);
        let name = document.createElement("span");
        name.textContent = entry.host;
        let count = document.createElement("b");
        count.textContent = numberFormat.format(entry.count);
        item.append(name, count);
        return item;
      })
    );
    $("no-hosts").hidden = !!hosts.length;
  }

  function renderLists() {
    $("lists").replaceChildren(
      ...FrayzShields.lists.map(list => {
        let item = document.createElement("li");
        let name = document.createElement("span");
        name.textContent = list.custom
          ? list.url
          : { easylist: "EasyList", easyprivacy: "EasyPrivacy" }[list.id] ||
            "Peter Lowe's blocklist";
        item.append(name);
        if (list.custom) {
          let remove = document.createElement("button");
          remove.className = "ghost small";
          remove.textContent = "Remove";
          remove.addEventListener("click", async () => {
            await FrayzShields.removeCustomList(list.url);
            renderLists();
          });
          item.append(remove);
        } else {
          let tag = document.createElement("small");
          tag.textContent = "Built in";
          item.append(tag);
        }
        return item;
      })
    );
    let last = FrayzShields.lastUpdate;
    $("updated").textContent = last
      ? `Lists last updated ${new Date(last * 1000).toLocaleString()}.`
      : "Using the lists that shipped with this version of Frayz.";
  }

  function renderPrefs() {
    for (let [id, prefs] of Object.entries(BOOL_PREFS)) {
      $(id).checked = prefs.every(pref =>
        Services.prefs.getBoolPref(pref, false)
      );
    }
    for (let [id, pref] of Object.entries(INT_PREFS)) {
      let select = $(id);
      let value = String(Services.prefs.getIntPref(pref, 0));
      if (!Array.from(select.options).some(option => option.value == value)) {
        select.add(new Option(value, value));
      }
      select.value = value;
    }
  }

  for (let [id, prefs] of Object.entries(BOOL_PREFS)) {
    $(id).addEventListener("change", event => {
      for (let pref of prefs) {
        Services.prefs.setBoolPref(pref, event.target.checked);
      }
    });
  }
  for (let [id, pref] of Object.entries(INT_PREFS)) {
    $(id).addEventListener("change", event => {
      Services.prefs.setIntPref(pref, Number(event.target.value) || 0);
    });
  }

  $("add-list").addEventListener("submit", async event => {
    event.preventDefault();
    let status = $("list-status");
    status.textContent = "Downloading the list.";
    let error = await FrayzShields.addCustomList($("list-url").value);
    status.textContent = error || "List added.";
    if (!error) {
      $("list-url").value = "";
    }
    renderLists();
  });

  $("update").addEventListener("click", async event => {
    let status = $("list-status");
    event.target.disabled = true;
    status.textContent = "Updating lists.";
    try {
      let refreshed = await FrayzShields.update();
      status.textContent = `${refreshed.length} of ${FrayzShields.lists.length} lists updated.`;
    } catch (e) {
      status.textContent = "The update failed.";
    }
    event.target.disabled = false;
    renderLists();
  });

  $("save-rules").addEventListener("click", async () => {
    await FrayzShields.setUserRules($("rules").value);
    $("rules-status").textContent = "Saved.";
  });
  $("rules").addEventListener("input", () => {
    $("rules-status").textContent = "";
  });

  $("reset").addEventListener("click", async () => {
    await FrayzShields.resetStats();
    renderStats();
  });

  FrayzShields.getUserRules().then(text => {
    $("rules").value = text;
  });
  renderPrefs();
  renderLists();
  renderStats();
  let timer = setInterval(renderStats, 5000);
  window.addEventListener("unload", () => clearInterval(timer));
}
