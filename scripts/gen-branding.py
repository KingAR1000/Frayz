#!/usr/bin/env python3
"""Regenerates every Frayz logo asset in src/browser/branding/frayz from one drawing."""
import pathlib
from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parent.parent / "src/browser/branding/frayz"
S = 2048
BARS = (
    ((426, 244), (862, 244), (684, 456), (218, 456)),
    ((394, 530), (776, 530), (568, 780), (162, 780)),
)


def mark(bg, fg, private=False):
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    u = S / 1024
    d.rounded_rectangle([40 * u, 40 * u, 984 * u, 984 * u], radius=232 * u, fill=bg)
    if private:
        d.rounded_rectangle(
            [40 * u, 40 * u, 984 * u, 984 * u], radius=232 * u, outline=fg, width=int(28 * u)
        )
    for poly in BARS:
        pts = [(x * u, y * u) for x, y in poly]
        d.polygon(pts, fill=fg)
        d.line(pts + pts[:2], fill=fg, width=int(24 * u), joint="curve")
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
  <g fill="#fff" stroke="#fff" stroke-width="24" stroke-linejoin="round">
    <path d="M426 244H862L684 456H218Z"/>
    <path d="M394 530H776L568 780H162Z"/>
  </g>
</svg>
"""
(ROOT / "content/about-logo.svg").write_text(SVG)

WORDMARK = """<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">
  <text x="0" y="{y}" font-family="Inter, 'Segoe UI', system-ui, sans-serif" font-size="{s}" font-weight="700" letter-spacing="-1" fill="context-fill" fill-opacity="context-fill-opacity">Frayz</text>
</svg>
"""
(ROOT / "content/about-wordmark.svg").write_text(WORDMARK.format(w=132, h=48, y=37, s=44))
(ROOT / "content/firefox-wordmark.svg").write_text(WORDMARK.format(w=172, h=62, y=48, s=56))
