"""Builds the README images from raw simulator screenshots in docs/images/raw-*.png.

Outputs (docs/images): screen-<name>.png (rounded, framed), hero.png (four screens on the
app's dark background) and demo-thumbnail.png (the YouTube link card).

Usage: python3 tools/readme-images/build.py
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
IMG = ROOT / "docs" / "images"
ICON = ROOT / "apps" / "mobile" / "assets" / "images" / "icon.png"
INTER = ROOT / "node_modules" / "@expo-google-fonts" / "inter"
SERIF = "/System/Library/Fonts/Supplemental/Georgia.ttf"
SERIF_ITALIC = "/System/Library/Fonts/Supplemental/Georgia Italic.ttf"

DARK = (14, 14, 16)
CREAM = (242, 238, 228)
INK = (34, 32, 30)
MUTED = (120, 114, 106)

SCREENS = ["ask", "answer", "evidence", "conflict", "days", "sources", "privacy", "onboarding"]


def inter(weight: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(INTER / weight / f"Inter_{weight}.ttf"), size)


def rounded(im: Image.Image, radius: int) -> Image.Image:
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, im.width - 1, im.height - 1), radius, fill=255)
    out = im.convert("RGBA")
    out.putalpha(mask)
    return out


def phone(raw: Image.Image, width: int, bezel: int = 0) -> Image.Image:
    """The screenshot with rounded corners and a thin dark bezel, like the device."""
    h = round(raw.height * width / raw.width)
    screen = rounded(raw.convert("RGB").resize((width, h), Image.LANCZOS), round(width * 0.13))
    if not bezel:
        return screen
    body = Image.new("RGBA", (width + 2 * bezel, h + 2 * bezel), (0, 0, 0, 0))
    ImageDraw.Draw(body).rounded_rectangle(
        (0, 0, body.width - 1, body.height - 1), round(width * 0.13) + bezel, fill=(28, 28, 32), outline=(58, 58, 64), width=2
    )
    body.alpha_composite(screen, (bezel, bezel))
    return body


def shadowed(canvas: Image.Image, item: Image.Image, xy: tuple[int, int], blur: int = 28, alpha: int = 110) -> None:
    sh = Image.new("RGBA", item.size, (0, 0, 0, 0))
    sh.putalpha(item.getchannel("A").point(lambda a: alpha if a else 0))
    pad = blur * 3
    layer = Image.new("RGBA", (item.width + 2 * pad, item.height + 2 * pad), (0, 0, 0, 0))
    layer.alpha_composite(sh, (pad, pad))
    layer = layer.filter(ImageFilter.GaussianBlur(blur))
    canvas.alpha_composite(layer, (xy[0] - pad, xy[1] - pad + blur // 2))
    canvas.alpha_composite(item, xy)


def screens() -> dict[str, Image.Image]:
    raws = {n: Image.open(IMG / f"raw-{n}.png") for n in SCREENS}
    for name, raw in raws.items():
        phone(raw, 600, bezel=14).save(IMG / f"screen-{name}.png", optimize=True)
    return raws


def hero(raws: dict[str, Image.Image]) -> None:
    W, H = 2400, 1240
    canvas = Image.new("RGBA", (W, H), DARK + (255,))
    names = ["ask", "answer", "conflict", "days"]
    pw, gap = 470, 70
    x0 = (W - (4 * (pw + 28) + 3 * gap)) // 2
    for i, n in enumerate(names):
        p = phone(raws[n], pw, bezel=14)
        y = 90 + (0 if i % 2 else 50)
        shadowed(canvas, p, (x0 + i * (pw + 28 + gap), y), alpha=160)
    # Fade the bottom into the background so the cropped phones end softly.
    fade = Image.new("L", (1, H), 0)
    for y in range(H):
        fade.putpixel((0, y), max(0, min(255, round((y - (H - 260)) / 260 * 255))))
    overlay = Image.new("RGBA", (W, H), DARK + (255,))
    overlay.putalpha(fade.resize((W, H)))
    canvas.alpha_composite(overlay)
    canvas.convert("RGB").save(IMG / "hero.png", optimize=True)


def thumbnail(raws: dict[str, Image.Image]) -> None:
    """A YouTube-style card: title on the left, the app on the right, a play button."""
    W, H = 1920, 1080
    canvas = Image.new("RGBA", (W, H), CREAM + (255,))
    d = ImageDraw.Draw(canvas)

    icon = rounded(Image.open(ICON).convert("RGB").resize((150, 150), Image.LANCZOS), 34)
    shadowed(canvas, icon, (150, 250), blur=14, alpha=70)
    d.text((146, 430), "LifeCache", font=ImageFont.truetype(SERIF, 140), fill=INK)
    tag = ImageFont.truetype(SERIF_ITALIC, 44)
    d.text((152, 610), "Your phone remembers.", font=tag, fill=MUTED)
    d.text((152, 668), "LifeCache shows how.", font=tag, fill=MUTED)

    for n, x, y in [("answer", 1130, 120), ("conflict", 1470, 200)]:
        shadowed(canvas, phone(raws[n], 360, bezel=12), (x, y), alpha=120)

    # "Watch the demo" button: a dark pill with a play triangle.
    label = "Watch the demo  ·  4:26"
    font = inter("600SemiBold", 40)
    tw = d.textlength(label, font=font)
    bw, bh = int(tw) + 190, 104
    pill = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pill)
    pd.rounded_rectangle((0, 0, bw - 1, bh - 1), bh // 2, fill=(20, 20, 22, 255))
    pd.ellipse((22, 18, 90, 86), fill=(255, 255, 255, 255))
    pd.polygon([(48, 36), (48, 68), (76, 52)], fill=(20, 20, 22, 255))
    pd.text((118, bh // 2), label, font=font, fill=(255, 255, 255, 255), anchor="lm")
    shadowed(canvas, pill, (152, 790), blur=16, alpha=80)
    canvas.convert("RGB").save(IMG / "demo-thumbnail.png", optimize=True)


if __name__ == "__main__":
    raws = screens()
    hero(raws)
    thumbnail(raws)
    print("built", ", ".join(sorted(p.name for p in IMG.glob("*.png") if not p.name.startswith("raw-"))))
