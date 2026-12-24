// PDF has no tables, only letters at positions. This puts the lines and columns back together.
import { Doc, Locked, Ref } from '../pdf/parse.js';
import { Page } from '../pdf/content.js';
import { cellNumber, isNothing } from '../numbers.js';

const hiddenLayers = (doc) => {
  const p = doc.dict(doc.root()?.get('OCProperties')), d = doc.dict(p?.get('D')), off = new Set();
  if (doc.resolve(d?.get('BaseState'))?.name === 'OFF') for (const r of doc.array(p.get('OCGs')) ?? []) if (r instanceof Ref) off.add(r.num);
  for (const r of doc.array(d?.get('OFF')) ?? []) if (r instanceof Ref) off.add(r.num);
  for (const r of doc.array(d?.get('ON')) ?? []) if (r instanceof Ref) off.delete(r.num);
  return off;
};

const median = (v) => { const s = [...v].sort((a, b) => a - b); return s[s.length >> 1] ?? 0; };
const STYLE = { decimal: '.' };
const numeric = (t) => cellNumber(t, STYLE) !== null || (isNothing(t) && t !== '' && !/^[.]+$/.test(t));

/** Letters on one height, left to right, cut into pieces wherever there is a wide gap. */
function toLines(glyphs) {
  const lines = [];
  for (const g of [...glyphs].sort((a, b) => b.cy - a.cy || a.x0 - b.x0)) {
    let l = null;
    for (let i = lines.length - 1; i >= 0 && i > lines.length - 4; i--) if (Math.abs(lines[i].cy - g.cy) < Math.min(lines[i].size, g.size) * 0.42) { l = lines[i]; break; }
    if (!l) { l = { cy: g.cy, size: g.size, g: [] }; lines.push(l); }
    if (g.size > l.size * 1.15) { l.size = g.size; l.cy = g.cy; }
    l.g.push(g);
  }
  for (const l of lines) {
    l.g.sort((a, b) => a.x0 - b.x0);
    const size = median(l.g.map((g) => g.size));
    l.size = size;
    const segs = [];
    let seg = null, last = null, space = false;
    for (const g of l.g) {
      if (g.blank) { space = true; continue; }
      if (last && g.ch === last.ch && Math.abs(g.x0 - last.x0) < size * 0.12) continue; // drawn twice to look bold
      if (g.size < size * 0.8 && g.cy > l.cy + size * 0.12 && /[\d,*\u2020]/.test(g.ch)) continue; // footnote mark
      const gap = last ? g.x0 - last.x1 : 0;
      const digits = last && /[\d)%]/.test(last.ch) && /[\d($\u20ac\u00a3+\u2212-]/.test(g.ch);
      if (!seg || gap > size * 0.95 || (digits && gap > size * 0.5)) { seg = { text: '', x0: g.x0, x1: g.x1, g: [] }; segs.push(seg); } else if ((space && gap > size * 0.05) || gap > size * 0.17) { seg.text += ' '; seg.g.push(null); }
      for (const ch of g.ch) { seg.text += ch; seg.g.push(g); }
      seg.x1 = Math.max(seg.x1, g.x1); last = g; space = false;
    }
    // "$      1,200": the sign belongs to the number after it. "(5.0  )" likewise.
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i], n = segs[i + 1];
      if (n && /^(?:US|A|C|HK|S)?[$\u20ac\u00a3\u00a5\u20b9]\s?\(?$|^\($/.test(s.text) && /^[\d(.\u2212-]/.test(n.text)) { segs.splice(i, 2, { text: s.text + n.text, x0: n.x0, x1: n.x1, g: [...s.g, ...n.g] }); i--; } else if (n && /^(?:%|\)|\)%|\) %)$/.test(n.text) && /\d$/.test(s.text)) { segs.splice(i, 2, { text: s.text + n.text, x0: s.x0, x1: s.x1, g: [...s.g, ...n.g] }); i--; }
    }
    l.segs = segs;
  }
  return lines.filter((l) => l.segs.length).sort((a, b) => b.cy - a.cy);
}

const over = (a, b) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);

function toTables(lines) {
  const rowish = lines.map((l) => l.segs.length >= 2 && l.segs.some((s) => numeric(s.text)) && l.segs.length <= 40), out = [], used = new Set();
  for (let i = 0; i < lines.length; i++) {
    if (!rowish[i] || used.has(i)) continue;
    let end = i, miss = 0;
    for (let k = i + 1; k < lines.length; k++) {
      const gap = lines[k - 1].cy - lines[k].cy;
      if (gap > Math.max(lines[k].size, lines[k - 1].size) * 5) break;
      if (rowish[k]) { end = k; miss = 0; } else if (++miss > 2 || lines[k].segs[0].text.length > 90) break;
    }
    let from = i;
    for (let k = i - 1; k >= 0 && k >= i - 3; k--) {
      if (used.has(k) || lines[k].cy - lines[k + 1].cy > lines[k].size * 3 || lines[k].segs.some((s) => s.text.length > 60)) break;
      if (lines[k].segs.length >= 2) from = k; else if (from === i && lines[i].segs.length < 3) break;
    }
    const rows = lines.slice(from, end + 1);
    if (rows.filter((l) => rowish[lines.indexOf(l)]).length < 2) continue;
    // Columns come from the numbers. Words then find the column they sit above or beside.
    const cols = [];
    for (const l of rows) for (const s of l.segs) {
      if (!numeric(s.text) || isNothing(s.text)) continue;
      const c = cols.find((q) => over(q, s) > 0.4 * Math.min(q.mx1 - q.mx0, s.x1 - s.x0) || Math.abs(q.mx1 - s.x1) < l.size * 0.35);
      if (c) { c.n++; c.x0 = Math.min(c.x0, s.x0); c.x1 = Math.max(c.x1, s.x1); if (s.x1 - s.x0 > c.mx1 - c.mx0) { c.mx0 = s.x0; c.mx1 = s.x1; } } else cols.push({ x0: s.x0, x1: s.x1, mx0: s.x0, mx1: s.x1, n: 1 });
    }
    cols.sort((a, b) => a.mx0 + a.mx1 - b.mx0 - b.mx1);
    if (!cols.length || cols.length > 30) continue;
    const grid = rows.map((l) => {
      const row = Array.from({ length: cols.length + 1 }, () => ({ text: '' }));
      for (const s of l.segs) {
        let k = -1, best = 0;
        cols.forEach((c, q) => { const o = over(c, s); if (o > best) { best = o; k = q; } });
        if (k < 0) { const mid = (s.x0 + s.x1) / 2; if (s.x1 <= cols[0].x0) k = -1; else { let d = Infinity; cols.forEach((c, q) => { const e = Math.abs((c.mx0 + c.mx1) / 2 - mid); if (e < d) { d = e; k = q; } }); if (!numeric(s.text) && s.x0 < cols[0].x0) k = -1; } } else if (!numeric(s.text) && s.x0 < cols[0].x0 - l.size && l.segs[0] === s) k = -1;
        let cell = row[k + 1];
        if (cell.text && k >= 0 && numeric(s.text) !== numeric(cell.text) && !row[k].text) { // a label and a number that share a column: the label moves left
          if (numeric(s.text)) { row[k] = cell; cell = row[k + 1] = { text: '' }; } else cell = row[k];
        }
        if (cell.text) { cell.text += ' ' + s.text; cell.g = [...cell.g, null, ...s.g]; } else { cell.text = s.text; cell.g = s.g; }
      }
      return row;
    });
    for (let k = from; k <= end; k++) used.add(k);
    out.push({ rows: grid, lines: rows, y: rows[0].cy });
    i = end;
  }
  return { tables: out, used };
}

function toParagraphs(glyphs, skip) {
  const out = [];
  let para = null, last = null;
  const flush = () => { if (para && /\S/.test(para.text)) out.push(para); para = null; };
  let space = false;
  for (const g of glyphs) {
    if (skip.has(g)) { flush(); last = null; continue; }
    if (g.blank) { space = true; continue; }
    if (last && g.ch === last.ch && Math.abs(g.x0 - last.x0) < g.size * 0.12 && Math.abs(g.cy - last.cy) < 1) continue;
    if (last && g.size < last.size * 0.8 && g.cy > last.cy + last.size * 0.1 && g.cy < last.cy + last.size && /[\d,*\u2020]/.test(g.ch)) continue;
    if (!para) para = { text: '', g: [], x0: g.x0, y: g.cy };
    else {
      const dy = last.cy - g.cy, size = Math.max(last.size, g.size), gap = g.x0 - last.x1;
      if (Math.abs(dy) > size * 0.5) {
        if (dy > size * 1.9 || dy < -size * 0.5 || Math.abs(g.size - last.size) > size * 0.25) { flush(); para = { text: '', g: [], x0: g.x0, y: g.cy }; } else if (/[\p{Ll}]-$/u.test(para.text) && /\p{Ll}/u.test(g.ch)) { para.text = para.text.slice(0, -1); para.g.pop(); } else { para.text += ' '; para.g.push(null); }
      } else if ((space && gap > size * 0.03) || gap > size * 0.17 || gap < -size * 2) { para.text += gap > size * 2.5 || gap < -size * 2 ? '  ' : ' '; para.g.push(null); if (gap > size * 2.5 || gap < -size * 2) para.g.push(null); }
    }
    for (const ch of g.ch) { para.text += ch; para.g.push(g); }
    last = g; space = false;
  }
  flush();
  return out;
}

/** Turn a sideways page upright: the glyphs, the shapes and the page itself. */
function upright(glyphs, paints, crop, turn) {
  const [x0, y0, x1, y1] = crop, w = x1 - x0, h = y1 - y0;
  const pt = turn === 90 ? (x, y) => [y - y0, x1 - x] : turn === 270 ? (x, y) => [y1 - y, x - x0] : (x, y) => [x1 - x, y1 - y];
  const box = (o) => { const [a, b] = pt(o.x0, o.y0), [c, d] = pt(o.x1, o.y1); return { x0: Math.min(a, c), y0: Math.min(b, d), x1: Math.max(a, c), y1: Math.max(b, d) }; };
  return {
    glyphs: glyphs.map((g) => { const [cx, cy] = pt(g.cx, g.cy); return { ...g, ...box(g), cx, cy, dir: turn === 180 ? g.dir : !g.dir }; }),
    paints: paints.map((p) => ({ ...p, ...box(p) })), crop: turn === 180 ? [0, 0, w, h] : [0, 0, h, w],
  };
}

export const boxOf = (gs) => { let b = null; for (const g of gs) if (g) b = b ? [Math.min(b[0], g.x0), Math.min(b[1], g.y0), Math.max(b[2], g.x1), Math.max(b[3], g.y1)] : [g.x0, g.y0, g.x1, g.y1]; return b; };

export function readPdf(bytes, { pages: wantPages = false, limit = 1500, time = 30000 } = {}) {
  let doc;
  try { doc = new Doc(bytes); } catch (e) { if (e instanceof Locked) throw new Error('This PDF needs a password. Save a copy without one and try that'); throw e; }
  const list = doc.pages(), off = hiddenLayers(doc), fonts = new Map(), blocks = [], sheets = [], notes = [], until = Date.now() + time;
  let scans = 0, unreadable = 0, lastHadTable = false;
  if (!list.length) throw new Error('This PDF has no pages');
  for (let i = 0; i < list.length; i++) {
    if (i >= limit || Date.now() > until) { notes.push(`Only the first ${i} of ${list.length} pages were checked`); break; }
    const page = i + 1, p = new Page(doc, list[i], { off, fonts }).run();
    if (p.truncated) { notes.push(`Page ${page} has too much on it to check`); continue; }
    const inside = (g) => g.cx > p.crop[0] && g.cx < p.crop[2] && g.cy > p.crop[1] && g.cy < p.crop[3];
    let glyphs = p.glyphs.filter((g) => !g.layer && !g.icon && inside(g) && g.size > 1);
    const letters = glyphs.filter((g) => !g.blank);
    if (letters.length && letters.filter((g) => g.tr === 3).length > letters.length * 0.5 || (letters.length < 5 && p.paints.some((x) => x.kind === 'image' && (x.x1 - x.x0) * (x.y1 - x.y0) > p.area * 0.4))) { scans++; }
    glyphs = glyphs.filter((g) => g.tr !== 3 && g.tr !== 7);
    let { paints, crop } = p;
    // A page turned by the viewer, or one whose text simply runs up the side
    const side = glyphs.filter((g) => !g.dir && !g.blank);
    const turn = side.length > glyphs.length * 0.5 ? (side.filter((g) => g.up).length > side.length / 2 ? 90 : 270) : 0;
    if (turn) ({ glyphs, paints, crop } = upright(glyphs, paints, crop, turn));
    if (letters.filter((g) => !g.known).length > letters.length * 0.3 && letters.length > 20) { unreadable++; continue; }
    blocks.push({ kind: 'page', page, label: `Page ${page}` });
    // Pages turned on their side are read along the direction of most of their text.
    const flat = glyphs.filter((g) => g.dir), lines = toLines(flat), { tables, used } = toTables(lines), skip = new Set();
    tables.forEach((t) => { t.first = lines.indexOf(t.lines[0]) < 6; });
    for (const k of used) for (const s of lines[k].segs) for (const g of s.g) if (g) skip.add(g);
    const items = [...tables.map((t) => ({ y: t.y, b: { kind: 'table', page, rows: t.rows, partial: page > 1 && t.first && lastHadTable } })), ...toParagraphs(flat, skip).map((q) => ({ y: q.y, b: { kind: 'p', page, text: q.text, g: q.g } }))];
    // Reading order: as written in the file, tables slotted in by height
    lastHadTable = tables.length > 0;
    items.sort((a, b) => b.y - a.y);
    for (const it of items) blocks.push(it.b);
    if (wantPages) sheets.push({ page, box: crop, glyphs, paints: paints.filter((x) => !x.layer && (x.kind === 'stroke' || x.kind === 'image' || (x.kind === 'fill' && x.color))) });
  }
  if (scans) notes.push(`${scans} page${scans > 1 ? 's are' : ' is'} a scan or a picture, which this tool cannot read`);
  if (unreadable) notes.push(`${unreadable} page${unreadable > 1 ? 's use' : ' uses'} a font whose letters cannot be read`);
  return { type: 'pdf', blocks, notes, sheets, pages: list.length };
}
