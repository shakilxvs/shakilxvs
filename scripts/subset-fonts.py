#!/usr/bin/env python3
"""Rebuilds the self-hosted site fonts in src/app/_fonts/ (used by src/app/layout.tsx).

Why: next/font/google preloaded Mona Sans' whole latin file (98 KB) and Sora's (34 KB) on every page,
and the bytes requested before first paint are what Lighthouse's mobile LCP is made of. This script
makes the same fonts smaller without changing a glyph:

  Mona Sans (SIL OFL 1.1, Reserved Font Name "Mona": the subsets are renamed "shakilxvs Sans")
    sans-core.woff2        Basic Latin plus the punctuation the site sets (CORE below). Preloaded.
    sans-latin.woff2       The rest of Google's latin file. Loads only if a page uses one of those characters.
    sans-latin-ext.woff2   Google's latin-ext file, byte for byte.
    sans-vietnamese.woff2  Google's vietnamese file, byte for byte.
  Sora (SIL OFL 1.1)
    sora-wordmark.woff2    The letters of the "shakilxvs" wordmark only. Preloaded. The full Sora
                           (theme and portfolio option) stays on next/font/google, not preloaded.

All files keep both variation axes at their full ranges (Mona Sans wdth 75-125, wght 200-900; Sora
wght 100-800), the kerning, and the OpenType features the site uses. The sources are Google Fonts'
own files, the ones next/font/google downloads (pinned by SHA-256 below), so outlines, metrics and
kerning are identical to what the site rendered before.

Run (needs Python 3.10+, network access to fonts.googleapis.com and fonts.gstatic.com):
  python3 -m venv /tmp/fontvenv && /tmp/fontvenv/bin/pip install fonttools brotli
  /tmp/fontvenv/bin/python scripts/subset-fonts.py
It prints the unicode-range values that src/app/layout.tsx declares; keep the two in step.
"""

from __future__ import annotations

import hashlib
import io
import re
import shutil
import sys
import urllib.request
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "app" / "_fonts"

# Google Fonts serves woff2 with unicode-range subsets to a current Chrome user agent.
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
MONA_CSS = "https://fonts.googleapis.com/css2?family=Mona+Sans:wdth,wght@75..125,200..900&display=swap"
SORA_CSS = "https://fonts.googleapis.com/css2?family=Sora:wght@100..800&display=swap"

# The files next/font/google used before this change. A new Google release changes these: check the
# result (screenshots) before updating the pins.
PINNED = {
    ("mona", "latin"): "ee160ac40431983dc9d49e42799769d779ec164419805cae6ac7e3158dfd2ad2",
    ("mona", "latin-ext"): "c712dee2e2cc224ac4d2a715989e2a52bd5dde800ef2576531ae001d48fce21d",
    ("mona", "vietnamese"): "86ac907a62e0d42343485e0ac4b6a7d81330b1947b9792baddd875b58d8e7d3c",
    ("sora", "latin"): "d2909123a6a8ed2f928055f002c32f63ee93496b470c1a344873f955111fca53",
}

# What every page sets: Basic Latin, no-break space, © ® · ×, dashes, curly quotes, bullet,
# ellipsis, € ™, ↑ ↓ and the minus sign. Everything else in Google's latin file (accented letters,
# ¡ ¿ « » ° and so on) is in sans-latin.woff2, which a page fetches only when it uses one of them.
CORE = (
    list(range(0x20, 0x7F))
    + [0xA0, 0xA9, 0xAE, 0xB7, 0xD7]
    + [0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2026]
    + [0x20AC, 0x2122, 0x2191, 0x2193, 0x2212]
)

# Kerning, marks, ligatures, glyph composition and localised forms, plus tabular/proportional
# figures (font-variant-numeric: tabular-nums in admin, pay and hub). Fractions and ordinals are unused.
FEATURES = ["kern", "mark", "mkmk", "liga", "calt", "ccmp", "locl", "rvrn", "tnum", "pnum"]

WORDMARK = "shakilxvs"

# macOS (Core Text) rasterizes a font differently when it has no glyphs for "X" and "o" (it seems to take
# reference heights from them), so text would antialias a little differently from Google's file. Every
# subset keeps those two; the unicode-range in layout.tsx means the browser never uses them from it.
CORE_TEXT_REFERENCE = {ord("X"), ord("o")}

# OFL: a Modified Version may not use the Reserved Font Name "Mona".
RENAME = [("Mona Sans", "shakilxvs Sans"), ("MonaSans", "shakilxvsSans")]
RENAMED_IDS = {1, 3, 4, 6, 16, 17, 18, 21, 22, 25}


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def google_faces(css_url: str) -> dict[str, tuple[str, str]]:
    """subset label -> (woff2 url, unicode-range) from a Google Fonts CSS response."""
    css = fetch(css_url).decode()
    faces = {}
    for label, body in re.findall(r"/\*\s*([a-z-]+)\s*\*/\s*@font-face\s*{([^}]*)}", css):
        url = re.search(r"url\((https://[^)]+\.woff2)\)", body).group(1)
        rng = re.search(r"unicode-range:\s*([^;]+);", body).group(1).strip()
        faces[label] = (url, rng)
    return faces


def download(family: str, label: str, url: str) -> bytes:
    data = fetch(url)
    digest = hashlib.sha256(data).hexdigest()
    if digest != PINNED[(family, label)]:
        sys.exit(f"{family} {label}: Google's file changed ({digest}). Check it, then update PINNED.")
    return data


def parse_range(rng: str) -> set[int]:
    cps: set[int] = set()
    for part in rng.split(","):
        part = part.strip().upper().removeprefix("U+")
        if "-" in part:
            a, b = part.split("-")
            cps.update(range(int(a, 16), int(b, 16) + 1))
        else:
            cps.add(int(part, 16))
    return cps


def format_range(cps: set[int]) -> str:
    out, run = [], []
    for cp in sorted(cps):
        if run and cp == run[-1] + 1:
            run.append(cp)
            continue
        if run:
            out.append(run)
        run = [cp]
    if run:
        out.append(run)
    return ", ".join(f"U+{r[0]:04X}" if len(r) == 1 else f"U+{r[0]:04X}-{r[-1]:04X}" for r in out)


def make_subset(src: bytes, unicodes: set[int], rename: bool) -> bytes:
    # recalcTimestamp=False keeps head.modified, so a rerun writes byte-identical files.
    # recalcBBoxes=False and glyph_names keep the source's font bounding box (the union over every
    # instance, not just the default one) and its post glyph names: without them macOS (Core Text)
    # antialiases some sizes differently. With them, text renders pixel-identical to Google's file.
    font = TTFont(io.BytesIO(src), recalcTimestamp=False, recalcBBoxes=False)
    opts = subset.Options()
    opts.layout_features = FEATURES
    opts.name_IDs = ["*"]
    opts.name_languages = ["*"]
    opts.glyph_names = True
    opts.notdef_outline = True
    opts.flavor = "woff2"
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=sorted(unicodes | CORE_TEXT_REFERENCE))
    sub.subset(font)
    if rename:
        for rec in font["name"].names:
            if rec.nameID in RENAMED_IDS:
                text = rec.toUnicode()
                for old, new in RENAME:
                    text = text.replace(old, new)
                rec.string = text
        leftover = [r.nameID for r in font["name"].names if r.nameID != 0 and "Mona" in r.toUnicode()]
        if leftover:
            sys.exit(f"name IDs still say Mona: {leftover}")
    buf = io.BytesIO()
    font.save(buf)
    return buf.getvalue()


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    mona = google_faces(MONA_CSS)
    sora = google_faces(SORA_CSS)

    latin_url, latin_range = mona["latin"]
    latin = download("mona", "latin", latin_url)
    in_font = set(TTFont(io.BytesIO(latin)).getBestCmap())
    core = set(CORE)
    missing = core - in_font
    if missing:
        sys.exit(f"CORE has characters Mona Sans' latin file does not: {format_range(missing)}")
    rest_range = parse_range(latin_range) - core

    files = {
        "sans-core.woff2": make_subset(latin, core, rename=True),
        "sans-latin.woff2": make_subset(latin, rest_range & in_font, rename=True),
        "sans-latin-ext.woff2": download("mona", "latin-ext", mona["latin-ext"][0]),
        "sans-vietnamese.woff2": download("mona", "vietnamese", mona["vietnamese"][0]),
        "sora-wordmark.woff2": make_subset(download("sora", "latin", sora["latin"][0]), {ord(c) for c in WORDMARK}, rename=False),
    }
    for name, data in files.items():
        (OUT / name).write_bytes(data)
        print(f"{name:24} {len(data):>7} bytes")

    print("\nunicode-range values for src/app/layout.tsx:")
    print(f"  sans-core        {format_range(core)}")
    print(f"  sans-latin       {format_range(rest_range)}")
    print(f"  sans-latin-ext   {mona['latin-ext'][1]}")
    print(f"  sans-vietnamese  {mona['vietnamese'][1]}")


if __name__ == "__main__":
    main()
