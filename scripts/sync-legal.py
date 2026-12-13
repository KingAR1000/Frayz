#!/usr/bin/env python3
"""Copy the website's legal text into the offline Hub. Run with --check in CI."""
import argparse
import re
from html import escape
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HUB = ROOT / "src/browser/components/frayz/content/welcome.html"


class LegalText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            href = dict(attrs)["href"]
            if href == "/privacy/":
                href = "#privacy"
            elif not href.startswith(("https://", "mailto:")):
                raise ValueError(href)
            self.parts.append(f'<a href="{escape(href)}">')
        elif tag in {"h1", "h2", "p", "ul", "li", "strong", "em"}:
            self.parts.append(f"<{tag}>")
        else:
            raise ValueError(tag)

    def handle_endtag(self, tag):
        self.parts.append(f"</{tag}>")

    def handle_data(self, data):
        self.parts.append(escape(data, quote=False))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    original = html = HUB.read_text()
    for page in ("privacy", "terms"):
        source = (ROOT / "website" / page / "index.html").read_text()
        legal = LegalText()
        legal.feed("<h1>" + source.split("<h1>", 1)[1].split("</main>", 1)[0])
        legal.close()
        text = "".join(legal.parts).strip()
        pattern = f'(<article id="{page}" hidden>).*?(</article>)'
        html, count = re.subn(pattern, lambda m: f"{m[1]}\n{text}\n{m[2]}", html, flags=re.S)
        if count != 1:
            raise ValueError(f"Expected one {page} section")
    if args.check:
        if original != html:
            raise SystemExit("Stale Hub copy: run python3 scripts/sync-legal.py")
    else:
        HUB.write_text(html)


if __name__ == "__main__":
    main()
