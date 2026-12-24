// What the web page needs, bundled by scripts/build.js. Runs in a worker, so results are kept small.
import { check, CHECKS } from './index.js';

const hex = (c) => (c ? `#${c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}` : '#000000');
const r1 = (n) => Math.round(n * 10) / 10;

/** One PDF page as lines of placed letters and simple shapes. Enough to recognise the page, not a full PDF viewer. */
function sheet(s) {
  const [x0, y0, x1, y1] = s.box, runs = [];
  let run = null;
  for (const g of s.glyphs) {
    if (g.blank || !g.dir) continue;
    const base = g.cy - 0.3 * g.size, font = `${/bold|black|heavy|semibold|demi/i.test(g.font) ? 'b' : ''}${/ital|obli/i.test(g.font) ? 'i' : ''}${/mono|cour|consol/i.test(g.font) ? 'm' : /times|serif|roman|georgia|garamond|minion|caslon|book|cmr|palat/i.test(g.font) && !/sans/i.test(g.font) ? 's' : ''}`, fill = hex(g.color);
    if (!run || Math.abs(run.base - base) > 0.2 || run.size !== r1(g.size) || run.font !== font || run.fill !== fill || run.x.length > 300) { run = { base, y: r1(y1 - base), size: r1(g.size), font, fill, x: [], t: '' }; runs.push(run); }
    const n = [...g.ch].length, step = (g.x1 - g.x0) / n;
    [...g.ch].forEach((ch, i) => { run.x.push(r1(g.x0 - x0 + step * i)); run.t += ch; if (ch.length > 1) run.x.push(r1(g.x0 - x0 + step * i)); });
  }
  const shapes = s.paints.slice(0, 4000).map((p) => ({ k: p.kind[0], x: r1(p.x0 - x0), y: r1(y1 - p.y1), w: r1(p.x1 - p.x0), h: r1(p.y1 - p.y0), c: p.kind === 'fill' ? hex(p.color) : null, o: !!p.open })).filter((p) => p.w > 0.05 && p.h > 0.05);
  return { page: s.page, w: r1(x1 - x0), h: r1(y1 - y0), runs: runs.map(({ base, ...x }) => x), shapes };
}

export function mark(input, name) {
  const r = check(input, { name, pages: true });
  if (r.status === 'blocked') return { status: r.status, message: r.message };
  const flip = (s, b) => b && [r1(b[0] - s.box[0]), r1(s.box[3] - b[3]), r1(b[2] - b[0]), r1(b[3] - b[1])];
  const byPage = new Map((r.sheets ?? []).map((s) => [s.page, s]));
  const findings = r.findings.map((f) => ({ ...f, box: f.box && byPage.has(f.box.page) ? { page: f.box.page, main: flip(byPage.get(f.box.page), f.box.main), uses: f.box.uses.map((b) => flip(byPage.get(f.box.page), b)) } : null }));
  // Tables in a PDF keep their letters, so a tick can go next to each total that was checked.
  const boxes = (b, row, col) => { let q = null; for (const g of b.rows[row]?.[col]?.g ?? []) if (g) q = q ? [Math.min(q[0], g.x0), Math.min(q[1], g.y0), Math.max(q[2], g.x1), Math.max(q[3], g.y1)] : [g.x0, g.y0, g.x1, g.y1]; return q; };
  const ticks = r.ticks.map((t) => { const b = r.blocks[t.block], s = byPage.get(b.page); return s && t.row !== undefined ? { ...t, page: b.page, box: flip(s, boxes(b, t.row, t.col)) } : t; });
  const need = new Set(findings.filter((f) => f.level !== 'note').map((f) => f.box?.page).filter(Boolean)), sheets = [];
  for (const s of r.sheets ?? []) if (need.has(s.page) ? need.size <= 60 || sheets.length < 60 : s.page <= 3) sheets.push(sheet(s));
  const blocks = r.sheets ? [] : r.blocks.slice(0, 4000).map((b) => ({ kind: b.kind, text: b.text, level: b.level, depth: b.depth, ordered: b.ordered, list: b.list, label: b.label, name: b.name, header: b.header, rows: b.rows?.map((x) => x.map((c) => c.text)) }));
  return { status: r.status, type: r.type, findings, notes: r.notes, stats: r.stats, ticks, sheets, blocks, pages: r.sheets?.length ?? 0 };
}
export { CHECKS };
