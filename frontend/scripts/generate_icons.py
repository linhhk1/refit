"""Draw the ReFit icon set with an image model, then trace it into SVG paths.

`generate` asks OpenRouter for each sheet in icons.json and saves it as scripts/icons-src/<sheet>.png.
An existing sheet is kept, so a rerun only fills the gaps. `build` slices every sheet into its grid,
traces each cell with vtracer and writes src/components/icons.generated.ts plus a preview page.

    OPENROUTER_API_KEY=... uv run --no-project --with pillow --with numpy --with vtracer \
        python scripts/generate_icons.py generate [--force] [sheet ...]
    uv run --no-project --with pillow --with numpy --with vtracer python scripts/generate_icons.py build
"""

import argparse
import base64
import io
import json
import os
import re
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = ROOT / "scripts" / "icons.json"
SRC = ROOT / "scripts" / "icons-src"
OUT = ROOT / "src" / "components" / "icons.generated.ts"
PREVIEW = SRC / "preview.html"
MODEL = os.environ.get("ICON_MODEL", "google/gemini-nano-banana-3")
CELL = 192  # traced cells are scaled to this many pixels on the long side


def generate(sheet: dict, style: str, key: str) -> bytes:
    cols, rows = sheet["grid"]
    if cols * rows == 1:
        layout = "One single centred mark filling about 70 percent of the canvas."
    else:
        order = "; ".join(f"{i + 1}. {item['prompt']}" for i, item in enumerate(sheet["items"]))
        layout = (
            f"A sheet of {len(sheet['items'])} separate icons laid out in a grid of {cols} columns and {rows} rows, "
            f"read left to right, top to bottom. Every icon is centred in its own equal cell with wide empty white gutters "
            f"between cells, and no icon touches another. Icons in order: {order}."
        )
    prompt = f"{sheet['prompt']}\n\n{layout}\n\nStyle: {style}"
    content: list = [{"type": "text", "text": prompt}]
    if "reference" in sheet:  # redraw an earlier sheet instead of starting from a blank canvas
        data = base64.b64encode((SRC / sheet["reference"]).read_bytes()).decode()
        content.append({"type": "image_url", "image_url": {"url": f"data:image/png;base64,{data}"}})
    body = json.dumps(
        {
            "model": MODEL,
            "messages": [{"role": "user", "content": content}],
            "modalities": ["image", "text"],
            "image_config": {"aspect_ratio": sheet["aspect"]},
        }
    ).encode()
    req = urllib.request.Request(
        "https://openrouter.ai/api/v1/chat/completions",
        data=body,
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=300) as resp:
        message = json.load(resp)["choices"][0]["message"]
    images = message.get("images") or []
    if not images:
        raise RuntimeError(f"{sheet['id']}: no image returned: {str(message.get('content'))[:200]}")
    return base64.b64decode(images[0]["image_url"]["url"].split(",", 1)[1])


def runs(profile, min_gap: int) -> list[tuple[int, int]]:
    """Spans of True in a 1-D mask, joining spans split by fewer than min_gap empty pixels."""
    spans: list[list[int]] = []
    for i, on in enumerate(profile):
        if not on:
            continue
        if spans and i - spans[-1][1] <= min_gap:
            spans[-1][1] = i
        else:
            spans.append([i, i])
    return [(a, b + 1) for a, b in spans]


def split(profile, count: int, size: int) -> list[tuple[int, int]]:
    """Find `count` content bands along one axis; fall back to equal bands when the gutters are unclear."""
    for gap in (size // 40, size // 25, size // 15):
        found = runs(profile, gap)
        if len(found) == count:
            return found
    step = size / count
    return [(round(i * step), round((i + 1) * step)) for i in range(count)]


def cells(sheet: dict):
    import numpy as np
    from PIL import Image

    img = Image.open(SRC / f"{sheet['id']}.png").convert("L")
    ink = np.array(img) < 140
    cols, rows = sheet["grid"]
    width, height = img.size
    col_bands = split(ink.any(axis=0), cols, width)
    for c, (x0, x1) in enumerate(col_bands):
        row_bands = split(ink[:, x0:x1].any(axis=1), rows, height)
        for r, (y0, y1) in enumerate(row_bands):
            index = r * cols + c
            if index >= len(sheet["items"]):
                continue
            cell = ink[y0:y1, x0:x1]
            ys, xs = np.nonzero(cell)
            if len(xs) == 0:
                raise RuntimeError(f"{sheet['id']}: cell {index} is empty")
            crop = cell[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
            yield sheet["items"][index]["name"], thicken(crop, sheet.get("dilate", 0))


def thicken(mask, radius: int):
    """Grow every stroke by about `radius` pixels, keeping round ends round (blur, then a low threshold)."""
    if not radius:
        return mask
    import numpy as np
    from PIL import Image, ImageFilter

    padded = np.pad(mask, radius * 2)
    blurred = Image.fromarray((padded * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(radius))
    return np.array(blurred) > 40


def trace(crop) -> tuple[str, str]:
    """Trace a boolean ink mask into one SVG path on a square viewBox."""
    import numpy as np
    import vtracer
    from PIL import Image

    h, w = crop.shape
    side = max(h, w)
    pad = round(side * 0.06)
    canvas = np.zeros((side + 2 * pad, side + 2 * pad), dtype=bool)
    canvas[pad + (side - h) // 2 : pad + (side - h) // 2 + h, pad + (side - w) // 2 : pad + (side - w) // 2 + w] = crop
    img = Image.fromarray(np.where(canvas, 0, 255).astype("uint8")).resize((CELL, CELL), Image.LANCZOS)
    buf = io.BytesIO()
    img.convert("RGB").save(buf, format="PNG")
    config = vtracer.Config.bw()
    config.filter_speckle = 6
    config.path_precision = 0
    config.length_threshold = 6.0
    svg = vtracer.convert_bytes(buf.getvalue(), config, "png")
    if "transform=" in svg:
        raise RuntimeError("vtracer emitted a transform; the path join below assumes absolute paths")
    return f"0 0 {CELL} {CELL}", "".join(re.findall(r'<path d="([^"]+)"', svg))


def build(manifest: dict) -> None:
    icons: dict[str, tuple[str, str]] = {}
    for sheet in manifest["sheets"]:
        if not (SRC / f"{sheet['id']}.png").exists():
            print(f"skip {sheet['id']}: no sheet yet", file=sys.stderr)
            continue
        for name, crop in cells(sheet):
            icons[name] = trace(crop)
    lines = [
        "// Generated by scripts/generate_icons.py build. Edit scripts/icons.json and rerun; do not edit by hand.",
        "export const ICONS = {",
    ]
    for name, (view, d) in icons.items():
        lines.append(f'\t"{name}": {{ viewBox: "{view}", d: "{d}" }},')
    lines += ["} as const;", "", "export type IconName = keyof typeof ICONS;", ""]
    OUT.write_text("\n".join(lines))
    tiles = "".join(
        f'<figure><svg viewBox="{v}" width="{s}" height="{s}"><path d="{d}"/></svg><figcaption>{n}</figcaption></figure>'
        for n, (v, d) in icons.items()
        for s in (24, 64)
    )
    PREVIEW.write_text(
        "<!doctype html><meta charset=utf-8><style>body{font:12px sans-serif;display:flex;flex-wrap:wrap;gap:12px;padding:16px;color:#1C1D3F}"
        "figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:4px;width:96px}path{fill:currentColor}</style>" + tiles
    )
    print(f"wrote {len(icons)} icons to {OUT.relative_to(ROOT)}")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["generate", "build"])
    parser.add_argument("--force", action="store_true")
    parser.add_argument("sheets", nargs="*")
    args = parser.parse_args()
    manifest = json.loads(MANIFEST.read_text())
    if args.command == "build":
        build(manifest)
        return 0
    key = os.environ["OPENROUTER_API_KEY"]
    SRC.mkdir(parents=True, exist_ok=True)
    todo = [
        s
        for s in manifest["sheets"]
        if (not args.sheets or s["id"] in args.sheets) and (args.force or not (SRC / f"{s['id']}.png").exists())
    ]

    def run(sheet: dict) -> str | None:
        try:
            (SRC / f"{sheet['id']}.png").write_bytes(generate(sheet, manifest["style"], key))
            return None
        except Exception as exc:  # one failed sheet must not stop the others
            return f"{sheet['id']}: {exc}"

    with ThreadPoolExecutor(max_workers=6) as pool:
        errors = [e for e in pool.map(run, todo) if e]
    for error in errors:
        print(error, file=sys.stderr)
    print(f"generated {len(todo) - len(errors)} of {len(todo)} sheets")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
