/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

{
  const root = document.documentElement;
  const numberFormat = new Intl.NumberFormat();

  let stat = document.createElement("footer");
  stat.className = "frayz-stat";
  document.body.append(stat);
  root.classList.add("frayz-home-on");

  const update = () => {
    let blocked = Number(root.dataset.frayzBlocked) || 0;
    stat.textContent = `${numberFormat.format(blocked)} ads and trackers blocked`;
  };

  update();
  new MutationObserver(update).observe(root, {
    attributes: true,
    attributeFilter: ["data-frayz-blocked"],
  });
}
