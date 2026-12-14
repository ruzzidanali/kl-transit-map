"""Render public/icons/icon.svg to the PNG sizes the manifest and iOS need (uses Playwright's Chromium)."""
import pathlib
from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parent.parent / "public" / "icons"
svg = (root / "icon.svg").read_text()
# name, size, inner scale (maskable/apple icons keep the mark inside the safe zone)
targets = [("icon-192.png", 192, 1.0), ("icon-512.png", 512, 1.0), ("maskable-512.png", 512, 0.72), ("apple-touch-icon.png", 180, 0.86)]
with sync_playwright() as p:
    b = p.chromium.launch()
    for name, size, scale in targets:
        pg = b.new_page(viewport={"width": size, "height": size})
        inner = int(size * scale)
        pg.set_content(f'<html><body style="margin:0;background:#121417;display:grid;place-items:center;width:{size}px;height:{size}px">'
                       f'<div style="width:{inner}px;height:{inner}px">{svg.replace("<svg ", f"<svg width=\"{inner}\" height=\"{inner}\" ", 1)}</div></body></html>')
        pg.screenshot(path=str(root / name), omit_background=False)
    b.close()
print("ok")
