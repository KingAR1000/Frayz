/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

{
  const root = document.documentElement;
  const el = (tag, cls, text) => {
    let node = document.createElement(tag);
    node.className = cls;
    if (text) {
      node.textContent = text;
    }
    return node;
  };

  let backdrop = el("div", "frayz-backdrop");
  backdrop.setAttribute("aria-hidden", "true");
  backdrop.append(el("i", "frayz-orb a"), el("i", "frayz-orb b"), el("i", "frayz-orb c"));

  let home = el("header", "frayz-home");
  let clock = el("div", "frayz-clock");
  let greeting = el("div", "frayz-greeting");
  let stat = el("div", "frayz-stat");
  let count = el("b", "frayz-count");
  stat.append(count, el("span", "", "ads and trackers blocked"));
  home.append(clock, greeting, stat);
  document.body.prepend(backdrop, home);
  root.classList.add("frayz-home-on");

  const timeFormat = new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });
  const dateFormat = new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const numberFormat = new Intl.NumberFormat();

  let shown = 0;
  let target = 0;
  const step = () => {
    shown += Math.ceil((target - shown) / 6);
    count.textContent = numberFormat.format(shown);
    if (shown != target) {
      requestAnimationFrame(step);
    }
  };

  const tick = () => {
    let now = new Date();
    let hour = now.getHours();
    let part = "evening";
    if (hour >= 5 && hour < 12) {
      part = "morning";
    } else if (hour >= 12 && hour < 18) {
      part = "afternoon";
    } else if (hour < 5) {
      part = "night";
    }
    clock.textContent = timeFormat.format(now);
    greeting.textContent = `Good ${part} \u00b7 ${dateFormat.format(now)}`;
    let blocked = Number(root.dataset.frayzBlocked) || 0;
    if (blocked != target) {
      let animate = shown == target;
      target = blocked;
      if (animate) {
        requestAnimationFrame(step);
      }
    }
  };

  count.textContent = "0";
  tick();
  setInterval(tick, 1000);
  new MutationObserver(tick).observe(root, {
    attributes: true,
    attributeFilter: ["data-frayz-blocked"],
  });
}
