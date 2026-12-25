// aintmathing: do the numbers in this document add up?
import { indexOf, startsWith, latin1, decodeXml } from './office/bytes.js';
import { Zip } from './office/zip.js';
import { Package } from './office/package.js';
import { TooBig } from './office/inflate.js';
import { readText, readCsv } from './read/text.js';
import { readWord, readSlides } from './read/office.js';
import { readSheets } from './read/sheet.js';
import { readPdf, boxOf } from './read/pdf.js';
import { styleOf, findNumbers, show, writeLike } from './numbers.js';
import { checkTable, asText, Slow } from './tables.js';
import { checkText } from './sentences.js';
import { checkDates, yearsIn } from './dates.js';
import { checkLists, checkTotals } from './across.js';
import { explain } from './explain.js';

export const LEVELS = ['wrong', 'check', 'note'];
export const EXTENSIONS = ['pdf', 'docx', 'docm', 'xlsx', 'xlsm', 'pptx', 'pptm', 'csv', 'tsv', 'md', 'markdown', 'txt'];

/** What kind of file is this? Looks at the content first and the name second. */
export function detect(b, name = '') {
  if (indexOf(b, '%PDF-', 0, Math.min(b.length, 1024)) >= 0) return 'pdf';
  if (startsWith(b, '\xd0\xcf\x11\xe0')) return 'old';
  if (startsWith(b, 'PK\x03\x04') || startsWith(b, 'PK\x05\x06')) {
    const z = Zip.read(b);
    if (!z.has('[Content_Types].xml')) return z.has('mimetype') && /opendocument/.test(latin1(z.get('mimetype'))) ? 'odf' : null;
    const main = new Package(b).main() ?? '';
    return /\.bin$/.test(main) ? 'old' : /(^|\/)word\//.test(main) ? 'docx' : /(^|\/)xl\//.test(main) ? 'xlsx' : /(^|\/)ppt\//.test(main) ? 'pptx' : null;
  }
  const ext = /\.(\w+)$/.exec(name)?.[1]?.toLowerCase();
  if (b.subarray(0, 4000).includes(0) && !(b[0] === 0xff || b[0] === 0xfe)) return null;
  return ext === 'csv' || ext === 'tsv' ? 'csv' : ext === 'txt' || ext === 'text' ? 'txt' : 'md';
}

const READ = { pdf: readPdf, docx: readWord, xlsx: readSheets, pptx: readSlides, csv: (b) => readCsv(decodeXml(b)), md: (b) => readText(decodeXml(b)), txt: (b) => readText(decodeXml(b), { markdown: false }) };
const BLOCKED = { old: 'This is an old Office file. Save it as .docx, .xlsx or .pptx and try again', odf: 'OpenDocument files are not supported yet. Save it as PDF or Office and try again', null: 'This type of file is not supported' };

const RANK = { wrong: 0, check: 1, note: 2 };

/**
 * Check a file or a piece of text.
 * @param {Uint8Array|string} input
 * @param {{name?: string, pages?: boolean, ignore?: string[]}} opts
 * @returns {{status: 'adds-up'|'check'|'wrong'|'blocked', type, findings: Array, notes: string[], stats: object, blocks: Array}}
 */
export function check(input, opts = {}) {
  let type = null, doc;
  try {
    if (typeof input === 'string') { type = /\.(csv|tsv)$/i.test(opts.name ?? '') ? 'csv' : /\.txt$/i.test(opts.name ?? '') ? 'txt' : 'md'; doc = type === 'csv' ? readCsv(input) : readText(input, { markdown: type === 'md' }); } else {
      type = detect(input, opts.name);
      if (!READ[type]) return { status: 'blocked', type, message: BLOCKED[type], findings: [], notes: [], blocks: [] };
      doc = READ[type](input, opts);
    }
  } catch (e) {
    if (opts.debug) throw e;
    const plain = /password|locked|too big|cannot|No text|no pages/i.test(e.message);
    return { status: 'blocked', type, message: e instanceof TooBig ? 'This file is too big to check' : plain ? e.message : 'This file is damaged or uses something this tool cannot read', findings: [], notes: [], blocks: [] };
  }
  const { blocks } = doc, all = blocks.map((b) => (b.kind === 'table' ? b.rows.map((r) => r.map((c) => c.text).join('  ')).join('\n') : b.text ?? '')).join('\n');
  const style = styleOf(all), years = yearsIn(all), found = [], ticks = [], stats = { tables: 0, numbers: 0, sentences: 0, proven: 0 }, grids = new Map();
  const until = Date.now() + (opts.time ?? 30000), notes = [...(doc.notes ?? [])];
  let skipped = 0, broke = 0;
  const each = (b, i) => {
    if (b.kind === 'table') {
      const { found: f, grid, ok } = checkTable(b, style, until), sure = new Set();
      for (const o of ok) { if (!sure.has(`t${o.c}`)) ticks.push({ block: i, row: o.c[0], col: o.c[1] }); sure.add(`t${o.c}`); for (const c of [o.c, ...o.uses]) sure.add(String(c)); }
      for (const x of f) if (x.level !== 'note') for (const c of [[x.r, x.c], ...x.uses]) sure.add(String(c));
      stats.proven += [...sure].filter((k) => k[0] !== 't').length;
      grids.set(i, grid);
      stats.tables++; stats.numbers += grid.val.flat().filter(Boolean).length;
      for (const x of f) found.push({ ...x, b: i, style: grid.style, want: asText(x, grid.style) });
      b.rows.slice(0, 1500).forEach((row, r) => row.forEach((c, k) => {
        if (Date.now() > until) throw new Slow();
        if (!c.text || c.text.length < 6 || c.text.length > 4000 || c.value || !/\d/.test(c.text) && !/[\u0660-\u06f9]/.test(c.text)) return;
        for (const x of [...checkText(c.text, style), ...checkDates(c.text, {}, years)]) found.push({ ...x, b: i, r, c: k, inCell: true, style, want: x.want ?? (x.whole ? '100%' : x.stated ? writeLike(x.expected, x.stated, style) : null) });
      }));
    } else if (b.text) {
      const n = findNumbers(b.text, style).length;
      stats.numbers += n; if (n) stats.sentences++;
      const ok = [];
      for (const x of checkText(b.text, style, {}, ok)) found.push({ ...x, b: i, style, want: x.whole ? '100%' : writeLike(x.expected, x.stated, style) });
      for (const x of checkDates(b.text, {}, years, ok)) found.push({ ...x, b: i, style });
      for (const o of ok) ticks.push({ block: i, start: o.s, end: o.e });
      stats.proven += ok.length + found.filter((x) => x.b === i).length;
    }
  };
  // One strange table must not take the rest of the document down with it.
  blocks.forEach((b, i) => { try { if (Date.now() > until) throw new Slow(); each(b, i); } catch (e) { if (opts.debug && !(e instanceof Slow)) throw e; if (e instanceof Slow) skipped++; else broke++; } });
  if (skipped) notes.push(`${skipped} part${skipped > 1 ? 's were' : ' was'} skipped because checking took too long`);
  if (broke) notes.push(`${broke} part${broke > 1 ? 's' : ''} could not be checked`);
  for (const x of checkLists(blocks)) found.push(x);
  for (const x of checkTotals(blocks, grids, style, found)) found.push(x);
  const ignore = new Set(opts.ignore ?? []);
  const findings = found.filter((f) => !ignore.has(f.id)).map((f) => { const x = { ...explain(f, blocks), where: place(f, blocks) }; for (const k of ['title', 'says', 'want', 'math', 'hint', 'where']) x[k] = calm(x[k]); return x; });
  findings.sort((a, b) => RANK[a.level] - RANK[b.level] || a.at.block - b.at.block || (a.at.row ?? 0) - (b.at.row ?? 0) || (a.at.start ?? 0) - (b.at.start ?? 0));
  notes.forEach((n, i) => { notes[i] = calm(n); });
  if (doc.sheets?.length) for (const f of findings) f.box = pdfBox(f, blocks);
  const status = findings.some((f) => f.level === 'wrong') ? 'wrong' : findings.some((f) => f.level === 'check') ? 'check' : 'adds-up';
  return { status, type, findings, notes, stats, ticks, blocks, ...(doc.sheets?.length ? { sheets: doc.sheets } : {}) };
}

/** Documents can hold control codes that would move the cursor, rename a window or fake a build command. None of them leave here. */
const calm = (x) => (typeof x === 'string' ? x.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u200e\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim() : x);

function place(f, blocks) {
  const b = blocks[f.b], out = [];
  if (b.sheet) { const cell = b.rows[f.r]?.[f.c]; out.push(cell?.ref ? `${b.sheet}!${cell.ref}` : b.sheet); }
  if (b.page) out.push(blocks.some((x) => /^Slide/.test(x.label ?? '')) ? `slide ${b.page}` : `page ${b.page}`);
  const line = b.lines?.[f.r] ?? b.line;
  if (line) out.push(`line ${line}`);
  if (!out.length) { let h = null; for (let i = f.b; i >= 0; i--) if (blocks[i].kind === 'h') { h = blocks[i].text; break; } const n = blocks.slice(0, f.b + 1).filter((x) => x.kind === 'table').length; if (b.kind === 'table') out.push(`table ${n}`); if (h && h !== b.text) out.push(`under "${h.length > 50 ? `${h.slice(0, 49)}\u2026` : h}"`); }
  return out.join(', ');
}
function pdfBox(f, blocks) {
  const b = blocks[f.at.block], cells = (list) => list.map(([r, c]) => boxOf(b.rows[r]?.[c]?.g ?? [])).filter(Boolean);
  if (b.kind === 'table') return { page: b.page, main: cells([[f.at.row, f.at.col]])[0] ?? null, uses: f.uses.length <= 40 ? cells(f.uses.filter((u) => u.row !== undefined).map((u) => [u.row, u.col])) : [] };
  return { page: b.page, main: boxOf(b.g?.slice(f.at.start, f.at.end) ?? []), uses: f.uses.filter((u) => u.start !== undefined).map((u) => boxOf(b.g?.slice(u.start, u.end) ?? [])).filter(Boolean) };
}
export { show };
export { CHECKS } from './explain.js';
