#!/usr/bin/env python3
"""Replaces Mozilla trademark artwork (Firefox logos, the fox and Kit mascots,
Mozilla product logos) and the bundled wallpapers in the Firefox tree with
neutral placeholders. The paths are listed in scrub-assets.txt."""
import base64
import sys
from pathlib import Path

root = Path(sys.argv[1])
here = Path(__file__).resolve().parent
wing = (here.parent / "src/browser/components/frayz/content/wing.svg").read_text()
wing = wing.replace('stroke="context-stroke"', 'stroke="#8f8f8f"')
ILLUSTRATION = ("kit-", "fox-", "-fox", "foxy", "kit.", "mascot", "firefox-motion")


# 1x1 transparent images, base64.
BLANK = {
    ".png": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABpfZFQAAAAABJRU5ErkJggg==",
    ".gif": "R0lGODlhAQABAIEAAAAAAAAAAAAAAAAAACH5BAEAAAAALAAAAAABAAEAAAgEAAEEBAA7",
    ".webp": "UklGRkAAAABXRUJQVlA4WAoAAAAQAAAAAAAAAAAAQUxQSAIAAAAAAFZQOCAYAAAAMAEAnQEqAQABAAFAJiWkAANwAP79NmgA",
    ".avif": "AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAAGGbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAAAAAAAOcGl0bQAAAAAAAQAAACxpbG9jAAAAAEQAAAIAAQAAAAEAAAHCAAAAIwACAAAAAQAAAa4AAAAUAAAAQmlpbmYAAAAAAAIAAAAaaW5mZQIAAAAAAQAAYXYwMUNvbG9yAAAAABppbmZlAgAAAAACAABhdjAxQWxwaGEAAAAAGmlyZWYAAAAAAAAADmF1eGwAAgABAAEAAADDaXBycAAAAJ1pcGNvAAAAFGlzcGUAAAAAAAAAAQAAAAEAAAAQcGl4aQAAAAADCAgIAAAADGF2MUOBAAwAAAAAE2NvbHJuY2x4AAEADQAGgAAAAA5waXhpAAAAAAEIAAAADGF2MUOBABwAAAAAOGF1eEMAAAAAdXJuOm1wZWc6bXBlZ0I6Y2ljcDpzeXN0ZW1zOmF1eGlsaWFyeTphbHBoYQAAAAAeaXBtYQAAAAAAAAACAAEEAQKDBAACBAEFhgcAAAA/bWRhdBIACgQYAAYVMgoUAAwxAAF1VEgIEgAKCBgABogIaDQgMhUUx4eGZQIIIJ5QAAAASFrZXNYwF2A=",
}
count = 0
for line in (here / "scrub-assets.txt").read_text().split():
    path = root / line
    if not path.exists():
        sys.exit(f"scrub-assets: {line} is missing; update scrub-assets.txt")
    if path.suffix == ".svg":
        blank = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"/>\n'
        path.write_text(wing if any(k in path.name for k in ILLUSTRATION) else blank)
    else:
        path.write_bytes(base64.b64decode(BLANK[path.suffix]))
    count += 1
print(f"Replaced {count} trademark assets")
