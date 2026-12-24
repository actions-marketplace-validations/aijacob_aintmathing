// Excel: visible sheets as tables, with real values, the way they are shown, and their formulas.
import { Package } from '../office/package.js';
import { attr, unescapeXml } from '../office/xml.js';
import { cellNumber } from '../numbers.js';

export const colNum = (s) => { let n = 0; for (const c of s) n = n * 26 + c.charCodeAt(0) - 64; return n; };
export const colName = (n) => { let s = ''; while (n > 0) { s = String.fromCharCode(65 + ((n - 1) % 26)) + s; n = Math.floor((n - 1) / 26); } return s; };
const yes = (v) => v === '1' || v === 'true';
const plain = (x) => unescapeXml([...x.replace(/<(\w+:)?rPh[\s>][\s\S]*?<\/(\w+:)?rPh>/g, '').matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([^<]*)</g)].map((m) => m[1]).join(''));
const ROW = /<((?:\w+:)?)row(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/\1row>)/g, CELL = /<((?:\w+:)?)c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/\1c>)/g, COL = /<(?:\w+:)?col\s([^>]*?)\/?>/g;
const BUILTIN = { 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%', 11: '0.00E+00', 14: 'd/m/yyyy', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm', 19: 'h:mm:ss', 20: 'h:mm', 21: 'h:mm:ss', 22: 'd/m/yyyy h:mm', 37: '#,##0;(#,##0)', 38: '#,##0;(#,##0)', 39: '#,##0.00;(#,##0.00)', 40: '#,##0.00;(#,##0.00)', 41: '#,##0', 42: '#,##0', 43: '#,##0.00', 44: '#,##0.00', 45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mm:ss' };

function formats(x) {
  const part = (n) => new RegExp(`<(?:\\w+:)?${n}[\\s>][\\s\\S]*?</(?:\\w+:)?${n}>`).exec(x)?.[0] ?? '';
  const custom = new Map([...part('numFmts').matchAll(/<(?:\w+:)?numFmt\s([^>]*?)\/?>/g)].map((m) => [attr(m[1], 'numFmtId'), attr(m[1], 'formatCode') ?? '']));
  const ids = [...part('cellXfs').matchAll(/<(?:\w+:)?xf(\s[^>]*?)?\/?>/g)].map((m) => attr(m[1] ?? '', 'numFmtId') ?? '0');
  return (i) => custom.get(ids[i]) ?? BUILTIN[ids[i]] ?? 'General';
}
const bare = (code) => code.replace(/"[^"]*"|\\.|\[[^\]]*\]|_./g, '');
const isDate = (code) => { const c = bare(code.replace(/\[(h+|m+|s+)\]/gi, '$1')); return /[dyhs]|m{1,5}/i.test(c) && !/General|[#0]/.test(c); };

/** Show a value roughly the way Excel does: enough to recognise it. */
function display(v, code) {
  const first = code.split(';')[0], c = bare(first), pct = c.includes('%');
  const cur = /\[\$([^\]-]*)/.exec(first)?.[1] || /"([^"]*[^\s"\d.,%][^"]*)"/.exec(first)?.[1]?.trim() || /[$\u20ac\u00a3\u00a5\u20b9]/.exec(first)?.[0] || '';
  let x = pct ? v * 100 : v;
  const thousands = (/[0#](,+)(?:[^0#,]|$)/.exec(c)?.[1] ?? '').length;
  if (thousands) x /= 1000 ** thousands;
  if (/General|^@?$/.test(c)) { const s = Math.abs(x) >= 1e15 || (x && Math.abs(x) < 1e-9) ? x.toExponential(3) : String(+x.toPrecision(12)); return { text: s, dec: (s.split('.')[1] ?? '').length, pct: false, scale: 1 }; }
  const dec = (/\.([0#?]+)/.exec(c)?.[1] ?? '').length;
  let s = Math.abs(x).toFixed(Math.min(dec, 12));
  if (/#,##0|#,#|0,0/.test(c)) s = s.replace(/^\d+/, (d) => d.replace(/\B(?=(\d{3})+$)/g, ','));
  const curFirst = cur && first.search(/[0#]/) > first.indexOf(cur);
  return { text: `${x < 0 && +s.replace(/,/g, '') ? '-' : ''}${curFirst ? `${cur}${/^[A-Za-z]/.test(cur) ? ' ' : ''}` : ''}${s}${pct ? '%' : ''}${cur && !curFirst ? ` ${cur}` : ''}`, dec, pct, scale: 1000 ** thousands };
}
const writers = new Map();
const write = (o, d) => { const k = JSON.stringify(o); if (!writers.has(k)) writers.set(k, new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o })); return writers.get(k).format(d); };
const dateText = (v, code) => {
  if (v <= 0 || v > 2958465) return String(v);
  const c = bare(code), d = new Date(Date.UTC(1899, 11, 30) + Math.round(v * 864e5)), f = (o) => write(o, d);
  if (!/[dy]/i.test(c)) return /h|s/i.test(c) ? f({ hour: '2-digit', minute: '2-digit' }) : f({ month: 'long' });
  const wd = /dddd/i.test(c) ? `${f({ weekday: 'long' })}, ` : /ddd/i.test(c) ? `${f({ weekday: 'short' })} ` : '';
  const day = /(?<!d)d{1,2}(?!d)/i.test(c);
  return `${wd}${day ? f({ day: 'numeric' }) + ' ' : ''}${/m/i.test(c) ? f({ month: /m{4}/i.test(c) ? 'long' : 'short' }) : ''}${/y/i.test(c) ? ` ${f({ year: 'numeric' })}` : ''}`.trim();
};

export function readSheets(bytes) {
  const pkg = new Package(bytes), main = pkg.main() ?? 'xl/workbook.xml', wb = pkg.text(main), rels = new Map(pkg.rels(main).map((r) => [r.id, r])), blocks = [], notes = [];
  let count = 0, size = 0;
  const strings = [...pkg.text([...rels.values()].find((r) => r.type === 'sharedStrings')?.path ?? 'xl/sharedStrings.xml').matchAll(/<((?:\w+:)?)si(?:\s[^>]*)?(?:\/>|>([\s\S]*?)<\/\1si>)/g)].map((m) => plain(m[2] ?? ''));
  const fmt = formats(pkg.text([...rels.values()].find((r) => r.type === 'styles')?.path ?? 'xl/styles.xml'));
  for (const s of wb.matchAll(/<(?:\w+:)?sheet\s([^>]*?)\/?>/g)) {
    const rel = rels.get(attr(s[1], 'r:id') ?? /\w+:id\s*=\s*"([^"]*)"/.exec(s[1])?.[1]), name = attr(s[1], 'name') ?? '';
    if (rel?.type !== 'worksheet' || !pkg.has(rel.path)) continue;
    if ((attr(s[1], 'state') ?? 'visible') !== 'visible') { notes.push(`Hidden sheet "${name}" was not checked`); continue; }
    const x = pkg.text(rel.path), grid = new Map(), hidden = [];
    for (const m of x.matchAll(COL)) if (yes(attr(m[1], 'hidden'))) hidden.push([+attr(m[1], 'min'), +attr(m[1], 'max')]);
    let row = 0;
    for (const r of x.matchAll(ROW)) {
      row = +(attr(r[2] ?? '', 'r') ?? row + 1);
      if (!r[3] || row > 20000) continue;
      let col = 0;
      const cells = new Map();
      for (const c of r[3].matchAll(CELL)) {
        const a = c[2] ?? '', ref = attr(a, 'r');
        col = ref ? colNum(ref.replace(/\d+/g, '').toUpperCase()) : col + 1;
        const type = attr(a, 't') ?? 'n', body = c[3] ?? '', v = /<(?:\w+:)?v(?:\s[^>]*)?>([^<]*)</.exec(body)?.[1], f = /<(?:\w+:)?f(?:\s[^>]*)?>([^<]*)</.exec(body)?.[1], hasF = /<(?:\w+:)?f[\s>/]/.test(body);
        if (v === undefined && type !== 'inlineStr') continue;
        const cell = { formula: hasF ? unescapeXml(f ?? '') || '=' : undefined, ref: `${colName(col)}${row}` };
        if (type === 'n') {
          const n = +v, code = fmt(+(attr(a, 's') ?? 0));
          if (!Number.isFinite(n)) continue;
          if (isDate(code)) { cell.text = dateText(n, code); cell.value = null; } else {
            const d = display(n, code), full = (String(+n.toPrecision(15)).split('.')[1] ?? '').length, seen = cellNumber(d.text);
            // A typed 33.33 stands for something near a third. A formula result is exact.
            const half = hasF || Number.isInteger(n) ? 1e-9 * Math.max(1, Math.abs(n)) : 10 ** -Math.min(full, 10) / 2, k = d.pct ? 100 : 1;
            cell.text = d.text;
            cell.value = { v: n * k, lo: (n - half) * k, hi: (n + half) * k, dec: d.dec, scale: d.scale, unit: d.pct ? '%' : seen?.unit ?? null, raw: d.text, num: seen?.num ?? d.text, whole: Number.isInteger(n), word: null, year: Number.isInteger(n) && n >= 1900 && n < 2100 && /^\d{4}$/.test(d.text) };
            cell.typed = 'number';
          }
        } else {
          const t = type === 's' ? strings[+v] ?? '' : type === 'inlineStr' ? plain(body) : type === 'b' ? (v === '1' ? 'TRUE' : 'FALSE') : unescapeXml(v ?? '');
          if (!t.trim()) continue;
          cell.text = t.trim(); cell.value = type === 'e' ? null : undefined; cell.typed = 'text';
          if (type === 'e') cell.error = true;
        }
        size += cell.text?.length ?? 0;
        if (++count > 400000 || size > 2e7) throw new Error('This workbook is too big to check');
        cells.set(col, cell);
      }
      if (cells.size) grid.set(row, cells);
    }
    if (!grid.size) continue;
    blocks.push({ kind: 'page', label: name, sheet: name });
    for (const t of islands(grid)) blocks.push({ ...t, kind: 'table', sheet: name, name });
  }
  return { type: 'xlsx', blocks, notes };
}

/** Split a sheet where two rows or a whole column are empty. */
function islands(grid) {
  const rows = [...grid.keys()].sort((a, b) => a - b), out = [], groups = [];
  for (const r of rows) { const g = groups[groups.length - 1]; if (g && r - g[g.length - 1] <= 2) g.push(r); else groups.push([r]); }
  for (const g of groups) {
    const used = new Set();
    for (const r of g) for (const c of grid.get(r).keys()) used.add(c);
    const cols = [...used].sort((a, b) => a - b), spans = [];
    for (const c of cols) { const s = spans[spans.length - 1]; if (s && c - s[1] <= 1) s[1] = c; else spans.push([c, c]); }
    for (const [a, b] of spans) {
      const has = g.filter((r) => { for (const c of grid.get(r).keys()) if (c >= a && c <= b) return true; return false; });
      if (!has.length) continue;
      const from = has[0], to = has[has.length - 1], w = Math.min(b - a + 1, 60);
      const list = [];
      for (let r = from; r <= to; r++) list.push(Array.from({ length: w }, (_, i) => grid.get(r)?.get(a + i) ?? { text: '' }));
      out.push({ rows: list, origin: { row: from, col: a } });
    }
  }
  return out;
}
