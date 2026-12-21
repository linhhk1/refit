"""Generate the seed pictures listed in app/seed/images.json through OpenRouter.

Each entry becomes app/seed/images/<id>.webp. An existing file is kept, so a rerun only fills the gaps;
pass --force to redraw the ids given on the command line.

    OPENROUTER_API_KEY=... uv run --group tools python scripts/generate_images.py [--force] [id ...]
"""

from __future__ import annotations

import argparse
import base64
import io
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import httpx
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = ROOT / "app" / "seed" / "images.json"
OUT_DIR = ROOT / "app" / "seed" / "images"
MODEL = os.environ.get("IMAGE_MODEL", "google/gemini-nano-banana-3")
MAX_SIDE = 1280
STYLE = (
    "Photorealistic, natural daylight, clean and honest product photography for a Vietnamese second-hand "
    "furniture shop. No text, no logos, no watermarks, no people's faces."
)


def generate(entry: dict, key: str) -> bytes:
    response = httpx.post(
        "https://openrouter.ai/api/v1/chat/completions",
        headers={"Authorization": f"Bearer {key}"},
        json={
            "model": MODEL,
            "messages": [{"role": "user", "content": f"{entry['prompt']}\n\n{entry.get('style', STYLE)}"}],
            "modalities": ["image", "text"],
            "image_config": {"aspect_ratio": entry.get("aspect", "4:3")},
        },
        timeout=180,
    )
    response.raise_for_status()
    message = response.json()["choices"][0]["message"]
    images = message.get("images") or []
    if not images:
        raise RuntimeError(f"no image returned: {str(message.get('content'))[:200]}")
    data_url: str = images[0]["image_url"]["url"]
    raw = base64.b64decode(data_url.split(",", 1)[1])
    picture = Image.open(io.BytesIO(raw)).convert("RGB")
    picture.thumbnail((MAX_SIDE, MAX_SIDE))
    out = io.BytesIO()
    picture.save(out, "WEBP", quality=82, method=6)
    return out.getvalue()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("ids", nargs="*", help="only these ids (default: every entry)")
    parser.add_argument("--force", action="store_true", help="redraw even if the file exists")
    parser.add_argument("--workers", type=int, default=6)
    args = parser.parse_args()

    key = os.environ.get("OPENROUTER_API_KEY")
    if not key:
        print("OPENROUTER_API_KEY is not set", file=sys.stderr)
        return 2

    entries = json.loads(MANIFEST.read_text())
    if args.ids:
        entries = [e for e in entries if e["id"] in set(args.ids)]
    todo = [e for e in entries if args.force or not (OUT_DIR / f"{e['id']}.webp").exists()]
    print(f"{len(entries)} entries, {len(todo)} to draw with {MODEL}")
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    def run(entry: dict) -> str | None:
        for attempt in range(3):
            try:
                (OUT_DIR / f"{entry['id']}.webp").write_bytes(generate(entry, key))
                return None
            except Exception as error:  # noqa: BLE001 - report every failure, keep the batch going
                last = f"{entry['id']} (attempt {attempt + 1}): {error}"
                print(last, file=sys.stderr)
        return last

    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        failures = [f for f in pool.map(run, todo) if f]
    print(f"done: {len(todo) - len(failures)} drawn, {len(failures)} failed")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
