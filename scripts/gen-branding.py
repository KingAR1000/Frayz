#!/usr/bin/env python3
"""Regenerates every Frayz logo asset in src/browser/branding/frayz from one drawing."""
import pathlib
import re
from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parent.parent / "src/browser/branding/frayz"
S = 2048
WING = (
    "M832 223C819 228 814 230 794 237C778 242 741 249 714 252C695 254 692 254 677 256C669 256 659 257 654 257C650 257 641 258 635 258C629 258 619 258 614 259C608 259 593 259 580 260C511 261 507 261 490 263C482 263 469 265 463 266C454 268 444 270 436 272C431 273 426 274 423 275C414 277 398 283 387 288C386 288 383 289 381 290C324 314 268 367 236 425C226 443 218 461 214 471C213 474 211 478 210 482C208 487 206 492 206 494C203 499 198 516 198 520C197 523 196 526 196 527C195 529 195 532 194 534C194 536 193 540 193 543C191 550 188 564 187 570C187 573 186 577 186 580C184 592 183 603 185 604C186 604 187 602 193 588C204 563 227 530 247 509C263 494 286 475 302 466C326 452 336 448 360 440C388 431 415 425 440 423C446 422 455 422 460 421C472 420 483 420 512 419C568 418 592 416 618 412C621 411 626 410 628 410C645 407 670 398 690 389C748 360 798 307 832 238C840 220 840 219 832 223Z",
    "M705 465C692 468 674 472 662 473C657 474 649 474 643 475C636 476 626 477 619 477C612 478 606 478 605 478C599 479 567 480 526 481C484 483 460 484 442 488C439 489 435 489 433 490C412 493 382 504 357 516C347 521 344 524 323 538C301 553 274 583 257 609C248 623 235 646 231 658C230 659 228 662 228 665C223 676 220 684 216 696C215 700 213 705 213 707C206 728 200 755 198 772C198 776 197 782 196 786C193 805 195 806 203 790C228 740 259 705 303 675C322 663 329 658 351 650C382 637 416 630 455 628C509 624 528 621 558 611C583 603 601 594 624 577C659 551 688 516 709 475C715 463 715 462 705 465Z",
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

WORDMARK = """<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">
  <text x="0" y="{y}" font-family="Inter, 'Segoe UI', system-ui, sans-serif" font-size="{s}" font-weight="700" letter-spacing="-1" fill="context-fill" fill-opacity="context-fill-opacity">Frayz</text>
</svg>
"""
(ROOT / "content/about-wordmark.svg").write_text(WORDMARK.format(w=132, h=48, y=37, s=44))
(ROOT / "content/firefox-wordmark.svg").write_text(WORDMARK.format(w=172, h=62, y=48, s=56))
