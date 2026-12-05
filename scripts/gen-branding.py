#!/usr/bin/env python3
"""Regenerates every Frayz logo asset in src/browser/branding/frayz from one drawing."""
import pathlib
import re
from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parent.parent / "src/browser/branding/frayz"
S = 2048
WING = (
    "M857 273C844 278 839 280 819 287C803 292 766 299 739 302C720 304 717 304 702 306C694 306 684 307 679 307C675 307 666 308 660 308C654 308 644 308 639 309C633 309 618 309 605 310C536 311 532 311 515 313C507 313 494 315 488 316C479 318 469 320 461 322C456 323 451 324 448 325C439 327 423 333 412 338C411 338 408 339 406 340C349 364 293 417 261 475C251 493 243 511 239 521C238 524 236 528 235 532C233 537 231 542 231 544C228 549 223 566 223 570C222 573 221 576 221 577C220 579 220 582 219 584C219 586 218 590 218 593C216 600 213 614 212 620C212 623 211 627 211 630C209 642 208 653 210 654C211 654 212 652 218 638C229 613 252 580 272 559C288 544 311 525 327 516C351 502 361 498 385 490C413 481 440 475 465 473C471 472 480 472 485 471C497 470 508 470 537 469C593 468 617 466 643 462C646 461 651 460 653 460C670 457 695 448 715 439C773 410 823 357 857 288C865 270 865 269 857 273Z",
    "M730 515C717 518 699 522 687 523C682 524 674 524 668 525C661 526 651 527 644 527C637 528 631 528 630 528C624 529 592 530 551 531C509 533 485 534 467 538C464 539 460 539 458 540C437 543 407 554 382 566C372 571 369 574 348 588C326 603 299 633 282 659C273 673 260 696 256 708C255 709 253 712 253 715C248 726 245 734 241 746C240 750 238 755 238 757C231 778 225 805 223 822C223 826 222 832 221 836C218 855 220 856 228 840C253 790 284 755 328 725C347 713 354 708 376 700C407 687 441 680 480 678C534 674 553 671 583 661C608 653 626 644 649 627C684 601 713 566 734 525C740 513 740 512 730 515Z",
)


def outline(path, steps=12):
    n = [float(v) for v in re.findall(r"-?\d+", path)]
    pts = [(n[0], n[1])]
    for i in range(2, len(n), 6):
        (x0, y0), (x1, y1, x2, y2, x3, y3) = pts[-1], n[i : i + 6]
        for k in range(1, steps + 1):
            t = k / steps
            a, b, c, d = (1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t**3
            pts.append((a * x0 + b * x1 + c * x2 + d * x3, a * y0 + b * y1 + c * y2 + d * y3))
    return pts


def mark(bg, fg, private=False):
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    u = S / 1024
    d.rounded_rectangle([40 * u, 40 * u, 984 * u, 984 * u], radius=232 * u, fill=bg)
    if private:
        d.rounded_rectangle(
            [40 * u, 40 * u, 984 * u, 984 * u], radius=232 * u, outline=fg, width=int(28 * u)
        )
    for path in WING:
        d.polygon([(x * u, y * u) for x, y in outline(path)], fill=fg)
    return img


def fit(img, w, h=None, scale=1.0, bg=(0, 0, 0, 0)):
    h = h or w
    side = int(min(w, h) * scale)
    out = Image.new("RGBA", (w, h), bg)
    out.alpha_composite(img.resize((side, side), Image.LANCZOS), ((w - side) // 2, (h - side) // 2))
    return out


def ico(img, name, sizes):
    img.resize((256, 256), Image.LANCZOS).save(ROOT / name, sizes=[(s, s) for s in sizes])


BLACK, WHITE = (0, 0, 0, 255), (255, 255, 255, 255)
logo = mark(BLACK, WHITE)
private = mark(WHITE, BLACK, private=True)

for s in (16, 22, 24, 32, 48, 64, 128, 256):
    fit(logo, s).save(ROOT / f"default{s}.png")
for n, s in (("70", 142), ("150", 300)):
    fit(logo, s, scale=0.6).save(ROOT / f"VisualElements_{n}.png")
    fit(private, s, scale=0.6).save(ROOT / f"PrivateBrowsing_{n}.png")

fit(logo, 192).save(ROOT / "content/about-logo.png")
fit(logo, 384).save(ROOT / "content/about-logo@2x.png")
fit(private, 192).save(ROOT / "content/about-logo-private.png")
fit(private, 384).save(ROOT / "content/about-logo-private@2x.png")
fit(logo, 300, 236, scale=0.7).save(ROOT / "content/about.png")
fit(logo, 1440, 880, scale=0.3, bg=BLACK).save(ROOT / "background.png")

ico(logo, "firefox.ico", (16, 32, 48, 256))
ico(logo, "firefox64.ico", (16, 32, 48, 256))
ico(logo, "newtab.ico", (16, 32))
ico(logo, "newwindow.ico", (16, 32))
ico(logo, "document.ico", (16, 32, 48, 256))
ico(logo, "document_pdf.ico", (256,))
ico(private, "pbmode.ico", (256,))

fit(logo, 150, 57, scale=0.8, bg=WHITE).convert("RGB").save(ROOT / "wizHeader.bmp")
fit(logo, 150, 57, scale=0.8, bg=WHITE).convert("RGB").save(ROOT / "wizHeaderRTL.bmp")
fit(logo, 164, 314, scale=0.6, bg=BLACK).convert("RGB").save(ROOT / "wizWatermark.bmp")

msix = {
    "Document44x44.png": (44, 44),
    "LargeTile.scale-200.png": (620, 620),
    "MedTile.scale-200.png": (300, 300),
    "SmallTile.scale-200.png": (142, 142),
    "Square150x150Logo.scale-200.png": (300, 300),
    "Square44x44Logo.altform-lightunplated_targetsize-256.png": (256, 256),
    "Square44x44Logo.altform-unplated_targetsize-256.png": (256, 256),
    "Square44x44Logo.scale-200.png": (88, 88),
    "Square44x44Logo.targetsize-256.png": (256, 256),
    "StoreLogo.scale-200.png": (100, 100),
    "Wide310x150Logo.scale-200.png": (620, 300),
}
for name, (w, h) in msix.items():
    fit(logo, w, h, scale=0.7 if w != 256 and w != 44 else 1.0).save(ROOT / "msix/Assets" / name)

SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <rect x="40" y="40" width="944" height="944" rx="232" fill="#000"/>
  <path fill="#fff" d="{wing}"/>
</svg>
"""
(ROOT / "content/about-logo.svg").write_text(SVG.replace("{wing}", " ".join(WING)))

OUTLINE = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="180 240 720 640">
  <path fill="none" stroke="context-stroke" stroke-width="2.5" vector-effect="non-scaling-stroke" d="{wing}"/>
</svg>
"""
(ROOT.parent.parent / "components/frayz/content/wing.svg").write_text(OUTLINE.replace("{wing}", " ".join(WING)))

# The wordmark is drawn from straight strokes leaning at the angle of the wing.
T = 19
LETTERS = [
    (64, [[(0, 0), (64, 0), (64, T), (T, T), (T, 41), (54, 41), (54, 41 + T), (T, 41 + T), (T, 100), (0, 100)]]),
    (70, [
        [(0, 0), (52, 0), (70, 17), (70, 43), (54, 60), (53, 60), (74, 100), (51, 100), (31, 60), (T, 60), (T, 100), (0, 100)],
        [(T, T), (T, 42), (45, 42), (51, 36), (51, 24), (45, T)],
    ]),
    (86, [
        [(33, 0), (53, 0), (86, 100), (65, 100), (58, 78), (28, 78), (21, 100), (0, 100)],
        [(43, 30), (34, 60), (52, 60)],
    ]),
    (80, [[(0, 0), (22, 0), (40, 36), (58, 0), (80, 0), (49.5, 58), (49.5, 100), (30.5, 100), (30.5, 58)]]),
    (68, [[(0, 0), (68, 0), (68, T), (25, 100 - T), (68, 100 - T), (68, 100), (0, 100), (0, 100 - T), (43, T), (0, T)]]),
]
SLANT = 0.2
GAP = 15
KERN = [0, -3, -13, -4, 0]


def wordmark(height):
    k = height / 100
    x = 0
    d = []
    for (width, shapes), kern in zip(LETTERS, KERN):
        for shape in shapes:
            pts = [((x + px + (100 - py) * SLANT) * k, py * k) for px, py in shape]
            d.append("M" + " L".join(f"{a:.1f} {b:.1f}" for a, b in pts) + "Z")
        x += width + GAP + kern
    w = round((x - GAP + 100 * SLANT) * k)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{height}" viewBox="0 0 {w} {height}">\n'
        f'  <path fill="context-fill" fill-opacity="context-fill-opacity" fill-rule="evenodd" d="{" ".join(d)}"/>\n'
        "</svg>\n"
    )


(ROOT / "content/about-wordmark.svg").write_text(wordmark(34))
(ROOT / "content/firefox-wordmark.svg").write_text(wordmark(44))
