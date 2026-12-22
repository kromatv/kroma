#!/usr/bin/env python3
"""Completes the display face the apps bundle with the Vietnamese it lacks.

`src/assets/fonts/upstream/SchibstedGrotesk-ExtraBold.ttf` is the file Google
Fonts serves. It draws every European language and stops there, so a Vietnamese
title would take half its letters from the phone's own font. Those letters come
from Hanken Grotesk instead, at the same weight and the same x-height.

Rerunning is byte-stable, so the committed output is the check.

    pip install fonttools
    bun run --filter '@kromatv/ui' title-font
"""

import sys
from pathlib import Path

try:
    from fontTools.pens.recordingPen import DecomposingRecordingPen
    from fontTools.pens.transformPen import TransformPen
    from fontTools.pens.ttGlyphPen import TTGlyphPen
    from fontTools.ttLib import TTFont
    from fontTools.varLib import instancer
except ModuleNotFoundError:
    sys.exit("title-font needs fontTools: pip install fonttools")

FONTS = Path(__file__).resolve().parents[1] / "src/assets/fonts"
FACE = "SchibstedGrotesk-ExtraBold.ttf"
WEIGHT = 800
VIETNAMESE = [0x01A0, 0x01A1, 0x01AF, 0x01B0, *range(0x1EA0, 0x1EFA), 0x20AB]


def drawn(donor: TTFont, name: str, scale: float):
    record = DecomposingRecordingPen(donor.getGlyphSet())
    donor.getGlyphSet()[name].draw(record)
    pen = TTGlyphPen(None)
    record.replay(TransformPen(pen, (scale, 0, 0, scale, 0, 0)))
    return pen.glyph()


face = TTFont(FONTS / "upstream" / FACE, recalcTimestamp=False)
donor = instancer.instantiateVariableFont(TTFont(FONTS / "HankenGrotesk.ttf"), {"wght": WEIGHT})
scale = face["OS/2"].sxHeight / donor["OS/2"].sxHeight
taken = [code for code in VIETNAMESE if code not in face.getBestCmap()]

for code in taken:
    source = donor.getBestCmap()[code]
    name = f"vi.{code:04X}"
    glyph = drawn(donor, source, scale)
    face["glyf"][name] = glyph
    glyph.recalcBounds(face["glyf"])
    face["hmtx"][name] = (round(donor["hmtx"][source][0] * scale), glyph.xMin)
    for table in face["cmap"].tables:
        if table.isUnicode():
            table.cmap[code] = name

face.save(FONTS / FACE)
print(f"{len(taken)} letters added, written to {FONTS / FACE}")
