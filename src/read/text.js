// Plain text, Markdown, CSV and anything pasted from a spreadsheet or an email.
import { cellNumber, styleOf } from '../numbers.js';

const LIST = /^(\s*)(?:([-*+\u2022\u25cf\u25aa\u2013])|(\d{1,3})[.)]|\(?([a-z])\))\s+(.*)$/;
const unmark = (s) => (s.length > 6000 || !/[*_`~<\\[]/.test(s) ? s : strip(s));
const strip = (s) => s.replace(/!\[([^\]]{0,1000})\]\([^)]{0,2000}\)/g, '$1').replace(/\[([^\]]{1,1000})\]\([^)]{0,2000}\)/g, '$1').replace(/(\*\*|__|~~)(?=\S)([\s\S]*?\S)\1/g, '$2').replace(/(?<![\p{L}\p{N}*])[*_](?=\S)([^*_\n]*?\S)[*_](?![\p{L}\p{N}])/gu, '$1').replace(/`([^`]+)`/g, '$1').replace(/<br\s*\/?>/gi, ' ').replace(/<\/?(?:b|i|em|strong|sup|sub|span|u|small)[^>]*>/gi, '').replace(/\\([|*_$#-])/g, '$1');

/** "Design: 1,200" lines, one under the other, are a two column table in all but name. */
const PAIR = /^(?:[-*+\u2022]\s+)?(.{1,60}?)(?::|\s[-\u2013\u2014=]|\.{3,})\s*([^:]*\d[^:]*)$/;
function pairs(items, style) {
  const rows = items.map((t) => { const m = PAIR.exec(t.trim()); return m && cellNumber(m[2], style) && /\p{L}/u.test(m[1]) ? [{ text: m[1].trim() }, { text: m[2].trim() }] : null; });
  return rows.length >= 3 && rows.every(Boolean) ? rows : null;
}

export function readText(src, { markdown = true } = {}) {
  const lines = src.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').split('\n'), blocks = [], style = styleOf(src);
  const splitRow = (l) => { const t = l.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, ''); return t.split(/(?<!\\)\|/).map((c) => ({ text: unmark(c.trim()) })); };
  const cols = (l) => l.trim().split(l.includes('\t') ? /\t/ : /\s{2,}/).map((t) => ({ text: unmark(t.trim()) }));
  let i = 0, fence = null, title = '', noGrid = 0;
  if (markdown && lines[0] === '---') { const e = lines.indexOf('---', 1); if (e > 0 && e < 60) i = e + 1; }
  while (i < lines.length) {
    const l = lines[i];
    const f = /^\s*(```+|~~~+)/.exec(l);
    if (f) { fence = fence ? (l.trim().startsWith(fence) ? null : fence) : f[1]; i++; continue; }
    if (fence || !l.trim()) { i++; continue; }
    const next = lines[i + 1] ?? '';
    if (l.includes('|') && /^\s*\|?\s*:?-{1,}:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/.test(next) && next.includes('-') && next.includes('|')) {
      const rows = [splitRow(l)], from = i;
      i += 2;
      const at = [from + 1];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) { rows.push(splitRow(lines[i])); at.push(i + 1); i++; }
      blocks.push({ kind: 'table', rows, header: 1, line: from + 1, lines: at, name: title });
      continue;
    }
    const h = /^(#{1,6})\s+(.*?)\s*#*$/.exec(l);
    if (h && markdown) { title = unmark(h[2]); blocks.push({ kind: 'h', level: h[1].length, text: title, line: i + 1 }); i++; continue; }
    // Lines split by tabs, or lined up with spaces
    const gridLine = (x) => x.trim() && (x.includes('\t') || /\S\s{2,}\S/.test(x.trim())) && !LIST.test(x) && !/[.!?]\s{2}\p{Lu}/u.test(x);
    if (i >= noGrid && gridLine(l) && gridLine(next)) {
      const rows = [], from = i, at = [];
      while (i < lines.length && (gridLine(lines[i]) || /^[\s\-=_+]+$/.test(lines[i]) && lines[i].trim())) { if (!/^[\s\-=_+|]+$/.test(lines[i])) { rows.push(cols(lines[i])); at.push(i + 1); } i++; }
      const w = Math.max(...rows.map((r) => r.length)), some = rows.filter((r) => r.some((c) => cellNumber(c.text, style))).length;
      if (some >= 2) { // short rows such as "Total   2,540" line up with the right edge
        if (!lines[from].includes('\t')) for (const r of rows) if (r.length < w && r.length > 1) r.splice(1, 0, ...Array.from({ length: w - r.length }, () => ({ text: '' })));
        blocks.push({ kind: 'table', rows, line: from + 1, lines: at, name: title });
        continue;
      }
      noGrid = i; // not a table, so don't try again from every line of it
      i = from;
    }
    const li = LIST.exec(l);
    if (li) {
      const items = [], indent = li[1].length;
      while (i < lines.length) {
        const m = LIST.exec(lines[i]);
        if (m) { items.push({ text: m[5], line: i + 1, depth: m[1].length > indent + 1 ? 1 : 0, ordered: !!(m[3] || m[4]), n: m[3] ? +m[3] : null }); i++; } else if (lines[i].trim() && /^\s{2,}\S/.test(lines[i]) && items.length) { items[items.length - 1].text += ' ' + lines[i].trim(); i++; } else if (!lines[i].trim() && LIST.test(lines[i + 1] ?? '') && items[0].ordered) i++; else break;
      }
      const p = pairs(items.map((x) => unmark(x.text)), style);
      if (p) blocks.push({ kind: 'table', rows: p, line: items[0].line, lines: items.map((x) => x.line), name: title });
      else for (const x of items) blocks.push({ kind: 'li', text: unmark(x.text), depth: x.depth, ordered: x.ordered, line: x.line, list: items[0].line });
      continue;
    }
    const para = [], from = i;
    while (i < lines.length && lines[i].trim() && !/^\s*(```|~~~|#{1,6}\s)/.test(lines[i]) && !(i > from && LIST.test(lines[i])) && !(i > from && i >= noGrid && gridLine(lines[i]) && gridLine(lines[i + 1] ?? '')) && !(i > from && lines[i].includes('|') && /^\s*\|?\s*:?-+/.test(lines[i + 1] ?? ''))) { para.push(lines[i].trim()); i++; }
    if (!para.length) { para.push(l.trim()); i++; }
    // A run of "label: amount" lines inside a paragraph
    let a = 0;
    while (a < para.length) {
      let z = a;
      while (z < para.length && pairs([para[z], para[z], para[z]], style)) z++;
      if (z - a >= 3) { blocks.push({ kind: 'table', rows: pairs(para.slice(a, z), style), line: from + a + 1, lines: para.slice(a, z).map((_, k) => from + a + k + 1), name: title }); a = z; continue; }
      let e = a + 1;
      while (e < para.length && !(pairs([para[e], para[e], para[e]], style) && pairs(para.slice(e, e + 3), style))) e++;
      blocks.push({ kind: 'p', text: unmark(para.slice(a, e).join(markdown ? ' ' : '\n')), line: from + a + 1 });
      a = e;
    }
  }
  return { type: markdown ? 'md' : 'txt', blocks };
}

export function readCsv(src) {
  src = src.replace(/^\ufeff/, '');
  const first = src.slice(0, 4000).split('\n')[0], sep = ['\t', ';', ',', '|'].map((s) => [s, first.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [], at = [];
  let row = [], cell = '', q = false, line = 1, start = 1;
  const endCell = () => { row.push({ text: cell.trim() }); cell = ''; }, endRow = () => { endCell(); if (row.some((c) => c.text)) { rows.push(row); at.push(start); } row = []; start = line + 1; };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else q = false; } else { if (c === '\n') line++; cell += c; } } else if (c === '"' && !cell.trim()) { q = true; cell = ''; } else if (c === sep) endCell(); else if (c === '\n') { endRow(); line++; start = line; } else if (c !== '\r') cell += c;
  }
  if (cell || row.length) endRow();
  return { type: 'csv', blocks: rows.length ? [{ kind: 'table', rows, line: 1, lines: at, name: '' }] : [] };
}
