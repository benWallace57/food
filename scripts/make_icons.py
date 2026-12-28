"""Draw the app icons (a plate with a fork and knife) into public/."""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "public"
GREEN, WHITE, PALE = (47, 125, 79), (255, 255, 255), (222, 240, 228)


def icon(size: int, safe: float) -> Image.Image:
    """safe = fraction of the canvas the drawing may use (maskable icons need ~0.8)."""
    s = 4 * size  # draw large, then downscale for smooth edges
    im = Image.new("RGB", (s, s), GREEN)
    d = ImageDraw.Draw(im)
    c, r = s / 2, s * safe * 0.32
    d.ellipse([c - r, c - r, c + r, c + r], fill=WHITE)
    r2 = r * 0.72
    d.ellipse([c - r2, c - r2, c + r2, c + r2], fill=PALE)
    w, top, bot = s * safe * 0.035, c - r * 1.15, c + r * 1.15
    fx = c - r * 1.45  # fork on the left
    d.rounded_rectangle([fx - w / 2, top + r * 0.55, fx + w / 2, bot], w / 2, fill=WHITE)
    for dx in (-2.2, 0, 2.2):
        d.rounded_rectangle([fx + dx * w - w / 2, top, fx + dx * w + w / 2, top + r * 0.7], w / 2, fill=WHITE)
    d.rounded_rectangle([fx - 2.7 * w, top + r * 0.55, fx + 2.7 * w, top + r * 0.75], w / 2, fill=WHITE)
    kx = c + r * 1.45  # knife on the right
    d.rounded_rectangle([kx - w / 2, top + r * 0.9, kx + w / 2, bot], w / 2, fill=WHITE)
    d.pieslice([kx - 2.4 * w, top, kx + 2.4 * w, top + r * 2.0], 180, 270, fill=WHITE)
    d.rectangle([kx - 0.1 * w, top, kx + w / 2, top + r * 1.0], fill=WHITE)
    return im.resize((size, size), Image.LANCZOS)


OUT.mkdir(exist_ok=True)
icon(192, 0.8).save(OUT / "icon-192.png")
icon(512, 0.8).save(OUT / "icon-512.png")
icon(512, 0.62).save(OUT / "icon-maskable-512.png")
icon(180, 0.8).save(OUT / "apple-touch-icon.png")
icon(64, 0.85).save(OUT / "favicon.png")
print("icons written to", OUT)
