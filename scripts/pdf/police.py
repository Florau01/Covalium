# SPDX-License-Identifier: GPL-3.0-only
# © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
"""Prépare la police des PDF : deux graisses fixes, réduites aux caractères utiles.
Usage : python3 scripts/pdf/police.py   (demande fonttools et brotli)"""
import base64, glob, io, json
from fontTools import subset
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

CHARS = [chr(i) for i in range(32, 127)] + [chr(i) for i in range(0xA0, 0x100) if i != 0xAD] + list('œŒ–—‘’‚“”„•…€−ōαβγεν→↑↓≈≤≥Δ')
src = sorted(glob.glob('node_modules/@fontsource-variable/atkinson-hyperlegible-next/files/*latin-wght-normal.woff2'))[0]
def micro(f):
    """La police n'a pas de « µ » (700 µs) : un « u » dont le fût gauche descend comme celui du « p »."""
    glyf, cmap = f['glyf'], f.getBestCmap()
    u, p = (list(glyf[cmap[ord(c)]].getCoordinates(glyf)[0]) for c in 'up')
    left = min(x for x, _ in u); low = min(y for _, y in p)
    width = sorted({x for x, y in p if y == low})
    pen = TTGlyphPen(f.getGlyphSet()); f.getGlyphSet()[cmap[ord('u')]].draw(pen)
    pen.moveTo((left, low)); pen.lineTo((left, 180)); pen.lineTo((left + width[1] - width[0], 180)); pen.lineTo((left + width[1] - width[0], low)); pen.closePath()
    f.setGlyphOrder(f.getGlyphOrder() + ['micro']); glyf['micro'] = pen.glyph(); f['hmtx']['micro'] = f['hmtx'][cmap[ord('u')]]
    for t in f['cmap'].tables:
        if t.isUnicode(): t.cmap[0xB5] = 'micro'

# Lettres grecques et signes que la police n'a pas : repris de Liberation Sans (OFL), aux mêmes proportions.
EXTRA = 'ōαβγεν→↑↓≈≤≥Δ'
def borrow(f, path):
    other = TTFont(path); src = other.getGlyphSet(); names = other.getBestCmap(); k = 1000 / other['head'].unitsPerEm * 0.94
    for c in EXTRA:
        pen = TTGlyphPen(None); rec = DecomposingRecordingPen(src); src[names[ord(c)]].draw(rec); rec.replay(TransformPen(pen, (k, 0, 0, k, 0, 0)))
        name = 'x%04x' % ord(c); f.setGlyphOrder(f.getGlyphOrder() + [name]); f['glyf'][name] = pen.glyph(); w = round(other['hmtx'][names[ord(c)]][0] * k); f['hmtx'][name] = (w, 0)
        for t in f['cmap'].tables:
            if t.isUnicode(): t.cmap[ord(c)] = name

out = {}
for name, weight in (('regular', 400), ('bold', 700)):
    f = instancer.instantiateVariableFont(TTFont(src), {'wght': weight})
    micro(f)
    borrow(f, '/usr/share/fonts/truetype/liberation/LiberationSans-%s.ttf' % ('Bold' if name == 'bold' else 'Regular'))
    have = f.getBestCmap()
    print(name, 'absents :', [c for c in CHARS if ord(c) not in have])
    o = subset.Options(); o.layout_features = []; o.hinting = False; o.notdef_outline = True; o.name_IDs = [1, 2, 6]; o.drop_tables += ['STAT', 'GSUB', 'GPOS', 'GDEF', 'DSIG']
    s = subset.Subsetter(o); s.populate(text=''.join(CHARS)); s.subset(f)
    f.flavor = None
    b = io.BytesIO(); f.save(b)
    g = TTFont(io.BytesIO(b.getvalue()))
    k = 1000 / g['head'].unitsPerEm
    h = g['head']; o2 = g['OS/2']
    out[name] = {'data': base64.b64encode(b.getvalue()).decode(), 'glyphs': {chr(c): [g.getGlyphID(n), round(g['hmtx'][n][0] * k)] for c, n in sorted(g.getBestCmap().items())},
                 'box': [round(v * k) for v in (h.xMin, h.yMin, h.xMax, h.yMax)], 'ascent': round(g['hhea'].ascent * k), 'descent': round(g['hhea'].descent * k), 'cap': round(o2.sCapHeight * k), 'weight': weight}
    print(name, len(b.getvalue()), 'octets', len(out[name]['glyphs']), 'caractères')
json.dump(out, open('src/data/police-pdf.json', 'w'), ensure_ascii=False, separators=(',', ':'))
