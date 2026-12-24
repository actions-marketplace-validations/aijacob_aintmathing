"""Draws the logo and the mark as plain shapes, so no font is needed to show them. Needs fonttools and brotli."""
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

root = Path(__file__).resolve().parent.parent
font = TTFont(root / "web/fonts/andika-700.woff2")
glyphs, cmap, upm = font.getGlyphSet(), font.getBestCmap(), font["head"].unitsPerEm

def word(text, size, x, y):
    pen = SVGPathPen(glyphs, ntos=lambda v: f"{v:.1f}".rstrip("0").rstrip("."))
    k = size / upm
    for ch in text:
        g = glyphs[cmap[ord(ch)]]
        g.draw(TransformPen(pen, (k, 0, 0, -k, x, y)))
        x += g.width * k
    return pen.getCommands(), x

RED = "#d5212e"
def logo(ink, name):
    a, x = word("aint", 44, 4, 50)
    m, m2 = word("math", 44, x + 11, 50)
    b, x2 = word("ing", 44, m2 + 11, 50)
    b = m + b
    # the red pen: one quick loop around "math"
    l, r = x + 3, m2 + 4
    loop = f"M{l+18:.0f} 14C{l-8:.0f} 20 {l-8:.0f} 56 {l+30:.0f} 60C{r-20:.0f} 64 {r+8:.0f} 54 {r+4:.0f} 34C{r:.0f} 10 {l+50:.0f} 6 {l+4:.0f} 19"
    (root / f"assets/{name}.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {x2+6:.0f} 68" role="img" aria-label="aintmathing"><path class="ink" fill="{ink}" d="{a}{b}"/><path fill="none" stroke="{RED}" stroke-width="3.4" stroke-linecap="round" d="{loop}"/></svg>\n')

def mark(ink, paper, name):
    p, x = word("5", 40, 0, 0)
    p, _ = word("5", 40, 32 - x / 2, 46)
    loop = "M20 11C4 18 3 48 22 55C44 62 61 47 58 28C55 9 30 3 13 15"
    (root / f"assets/{name}.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="{paper}"/><path fill="{ink}" d="{p}"/><path fill="none" stroke="{RED}" stroke-width="4" stroke-linecap="round" d="{loop}"/></svg>\n')

logo("#1b2742", "logo"); logo("#f0f2ea", "logo-dark"); mark("#1b2742", "#ffffff", "mark")
