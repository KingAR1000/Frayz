/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

{
  const root = document.documentElement;
  const numberFormat = new Intl.NumberFormat();

  const SVG_NS = "http://www.w3.org/2000/svg";
  let art = document.createElementNS(SVG_NS, "svg");
  art.setAttribute("class", "frayz-wing");
  art.setAttribute("viewBox", "180 240 720 640");
  art.setAttribute("aria-hidden", "true");
  let wing = document.createElementNS(SVG_NS, "path");
  wing.setAttribute("pathLength", "1");
  wing.setAttribute(
    "d",
    "M857 273C844 278 839 280 819 287C803 292 766 299 739 302C720 304 717 304 702 306C694 306 684 307 679 307C675 307 666 308 660 308C654 308 644 308 639 309C633 309 618 309 605 310C536 311 532 311 515 313C507 313 494 315 488 316C479 318 469 320 461 322C456 323 451 324 448 325C439 327 423 333 412 338C411 338 408 339 406 340C349 364 293 417 261 475C251 493 243 511 239 521C238 524 236 528 235 532C233 537 231 542 231 544C228 549 223 566 223 570C222 573 221 576 221 577C220 579 220 582 219 584C219 586 218 590 218 593C216 600 213 614 212 620C212 623 211 627 211 630C209 642 208 653 210 654C211 654 212 652 218 638C229 613 252 580 272 559C288 544 311 525 327 516C351 502 361 498 385 490C413 481 440 475 465 473C471 472 480 472 485 471C497 470 508 470 537 469C593 468 617 466 643 462C646 461 651 460 653 460C670 457 695 448 715 439C773 410 823 357 857 288C865 270 865 269 857 273Z M730 515C717 518 699 522 687 523C682 524 674 524 668 525C661 526 651 527 644 527C637 528 631 528 630 528C624 529 592 530 551 531C509 533 485 534 467 538C464 539 460 539 458 540C437 543 407 554 382 566C372 571 369 574 348 588C326 603 299 633 282 659C273 673 260 696 256 708C255 709 253 712 253 715C248 726 245 734 241 746C240 750 238 755 238 757C231 778 225 805 223 822C223 826 222 832 221 836C218 855 220 856 228 840C253 790 284 755 328 725C347 713 354 708 376 700C407 687 441 680 480 678C534 674 553 671 583 661C608 653 626 644 649 627C684 601 713 566 734 525C740 513 740 512 730 515Z"
  );
  art.append(wing);
  if (root.dataset.frayzArt == "wing") {
    document.body.prepend(art);
  }

  let clock = document.createElement("time");
  clock.className = "frayz-time";
  document.body.append(clock);
  let tick;
  let timeFormat, dateFormat;
  function refresh() {
    clearTimeout(tick);
    if (document.hidden || !root.hasAttribute("frayz-clock")) {
      return;
    }
    timeFormat ??= new Intl.DateTimeFormat(undefined, { timeStyle: "short" });
    dateFormat ??= new Intl.DateTimeFormat(undefined, {
      weekday: "long", day: "numeric", month: "long",
    });
    let now = new Date();
    clock.dateTime = now.toISOString();
    clock.textContent = timeFormat.format(now);
    clock.dataset.date = dateFormat.format(now);
    tick = setTimeout(refresh, 60000 - (now.getTime() % 60000));
  }
  refresh();
  document.addEventListener("visibilitychange", refresh);
  new MutationObserver(() => {
    if (root.dataset.frayzArt == "wing" && !art.isConnected) {
      document.body.prepend(art);
    }
    refresh();
  }).observe(root, {
    attributes: true,
    attributeFilter: ["data-frayz-art", "frayz-clock"],
  });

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
