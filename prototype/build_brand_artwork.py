"""Rebuild brand-artwork.js with fonttools, brotli, skia-pathops and uharfbuzz.

The browser uses these small vector outlines for SVG, PNG and single-ink PDF
exports. Rebuilding the review HTML does not require the design tools.
"""
from io import BytesIO
import json
from math import ceil
from pathlib import Path

import pathops
import uharfbuzz as hb
from fontTools.pens.basePen import BasePen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent
KAPPA = 0.5522847498


def number(value):
    value = round(value, 2)
    return str(int(value)) if int(value) == value else str(value)


class OutlinePen(BasePen):
    """A shared absolute M/L/C/Z grammar for the SVG and PDF writers."""
    def __init__(self, glyph_set=None):
        super().__init__(glyph_set)
        self.commands = []

    def add(self, op, points):
        self.commands.append(op + ' '.join(number(v) for p in points for v in p))

    def _moveTo(self, point):
        self.add('M', [point])

    def _lineTo(self, point):
        self.add('L', [point])

    def _curveToOne(self, p1, p2, p3):
        self.add('C', [p1, p2, p3])

    def _closePath(self):
        self.commands.append('Z')

    def _endPath(self):
        pass

    def output(self):
        return ''.join(self.commands)


def circle(x, y, radius):
    k = radius * KAPPA
    shape = pathops.Path()
    shape.moveTo(x + radius, y)
    shape.cubicTo(x + radius, y + k, x + k, y + radius, x, y + radius)
    shape.cubicTo(x - k, y + radius, x - radius, y + k, x - radius, y)
    shape.cubicTo(x - radius, y - k, x - k, y - radius, x, y - radius)
    shape.cubicTo(x + k, y - radius, x + radius, y - k, x + radius, y)
    shape.close()
    return shape


def polygon(points):
    shape = pathops.Path()
    shape.moveTo(*points[0])
    for point in points[1:]:
        shape.lineTo(*point)
    shape.close()
    return shape


def stroke(start, end, width):
    shape = pathops.Path()
    shape.moveTo(*start)
    shape.lineTo(*end)
    shape.stroke(width, pathops.LineCap.BUTT_CAP, pathops.LineJoin.MITER_JOIN, 4)
    return shape


def emblem():
    def op(a, b, mode):
        return pathops.op(a, b, mode)

    def cut(a, b):
        return op(a, b, pathops.PathOp.DIFFERENCE)

    def intersect(a, b):
        return op(a, b, pathops.PathOp.INTERSECTION)

    def unite(a, b):
        return op(a, b, pathops.PathOp.UNION)

    def outline(shape):
        pen = OutlinePen()
        shape.draw(pen)
        return pen.output()

    outer = circle(32, 32, 31)
    face = circle(32, 32, 28)
    lower = polygon([(-10, 54), (74, 12), (74, 74), (-10, 74)])
    stripe = stroke((-10, 54), (74, 12), 7)
    gold_stripe = stroke((-10, 54), (74, 12), 3)
    sun = circle(32, 31, 12)
    for start, end in [
        ((33, 7), (33, 15)), ((43, 9), (39, 17)), ((51, 15), (44, 21)),
        ((20, 12), (25, 19)), ((13, 20), (21, 23))
    ]:
        sun = unite(sun, stroke(start, end, 2.3))

    color = [
        ['frame', '#0f294a', outer], ['ring', '#ffffff', circle(32, 32, 29)],
        ['sky', '#2050b3', face], ['sun-and-rays', '#f5d34b', intersect(sun, face)],
        ['hillside', '#315a37', intersect(lower, face)],
        ['band-border', '#ffffff', intersect(stripe, face)],
        ['band', '#f5d34b', intersect(gold_stripe, face)]
    ]
    inner = circle(32, 32, 26.5)
    knockout = cut(cut(inner, cut(sun, lower)), stroke((-10, 54), (74, 12), 5))
    mono = unite(cut(outer, circle(32, 32, 28.5)), knockout)
    return [[name, ink, outline(shape)] for name, ink, shape in color], outline(mono)


def typeset(font_name, text, size, baseline, tracking):
    font = TTFont(ROOT / 'assets' / font_name)
    font.flavor = None
    buffer = BytesIO()
    font.save(buffer)
    face = hb.Face(buffer.getvalue())
    shaping_font = hb.Font(face)
    run = hb.Buffer()
    run.add_str(text)
    run.guess_segment_properties()
    hb.shape(shaping_font, run)
    glyph_set = font.getGlyphSet()
    glyphs, locations = {}, []
    scale = size / face.upem
    x = 74
    for glyph, position in zip(run.glyph_infos, run.glyph_positions):
        name = font.getGlyphName(glyph.codepoint)
        if name not in glyphs:
            pen = OutlinePen(glyph_set)
            glyph_set[name].draw(TransformPen(pen, (scale, 0, 0, -scale, 0, 0)))
            glyphs[name] = pen.output()
        if glyphs[name]:
            locations.append([name, float(number(x + position.x_offset * scale)),
                              float(number(baseline - position.y_offset * scale))])
        x += position.x_advance * scale + tracking
    return {
        'text': text, 'size': size, 'baseline': baseline, 'tracking': tracking,
        'locations': locations, 'glyphs': {k: v for k, v in glyphs.items() if v}
    }, x


full, mono = emblem()
name_line, right = typeset('fraunces-600.woff2', 'Solomon Rise & Care', 22, 32, 0)
place_line, _ = typeset('alegreya-sans-500.woff2', 'SOLOMON ISLANDS', 10, 49, 1.8)
art = {'color': full, 'mono': mono, 'type': [name_line, place_line], 'width': ceil(right + 3)}
(ROOT / 'brand-artwork.js').write_text(
    '// Generated by build_brand_artwork.py from the project emblem and local fonts.\n'
    'const brandArtwork = ' + json.dumps(art, separators=(',', ':')) + ';\n'
)
