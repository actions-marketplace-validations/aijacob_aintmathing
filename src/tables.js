// Checks on tables. Most of them need no words at all: if a rule holds for nearly every row, the row that breaks it is the odd one out.
import { cellNumber, isNothing, styleOf, add, neg, mul, div, sub, times, agree, same, show, writeLike } from './numbers.js';
import { isTotal, isGrand, isAverage, isMinus, isTax, isPart, isRate, isShare, isChange, isQty, isPrice, isAmount } from './words.js';

export class Slow extends Error {}
const MAX_ROWS = 3000, MAX_COLS = 40;
const zero = { v: 0, lo: 0, hi: 0 };
const exact = (x) => ({ v: x.v, lo: x.v, hi: x.v });

/** Work out which cells hold numbers, what each row and column is called, and where the headings end. */
function readGrid(block, docStyle) {
  const rows = block.rows.slice(0, MAX_ROWS), n = rows.length, w = Math.min(MAX_COLS, Math.max(0, ...rows.map((r) => r.length)));
  const style = styleOf(rows.map((r) => r.map((c) => c?.text ?? '').join('  ')).join('\n'), docStyle);
  const val = rows.map((r) => Array.from({ length: w }, (_, c) => { const x = r[c]; return !x ? null : x.value !== undefined ? x.value : cellNumber(x.text, style); }));
  const text = (r, c) => rows[r]?.[c]?.text?.trim() ?? '';
  let head = 0;
  // Years count as headings. One lone "1912" next to a name, below the first row, is an amount.
  while (head < n && head < 6 && val[head].every((v) => !v || v.year) && rows[head].some((c) => c?.text?.trim()) && (head === 0 || val[head].filter(Boolean).length !== 1 || !rows[head].some((c, i) => !val[head][i] && /\p{L}/u.test(c?.text ?? '')))) head++;
  if (block.header) head = Math.max(head, block.header);
  // "1 | 2 | 3 | 4" under the headings numbers the columns
  for (let r = head; r < Math.min(n, head + 2); r++) { const v = val[r].filter(Boolean); if (v.length >= 3 && v.every((x, i) => x.whole && x.v === v[0].v + i) && v[0].v <= 3 && !rows[r].some((c, k) => c?.text?.trim() && !val[r][k])) { head = r + 1; val[r] = val[r].map(() => null); } }
  for (let r = head; r < n; r++) { const v = val[r].filter(Boolean); if (v.length >= 4 && v.every((x, i) => x.whole && !x.unit && x.v === v[0].v + i) && v[0].v < 30 && !rows[r].some((c) => /\p{L}/u.test(c?.text ?? ''))) val[r] = val[r].map(() => null); }
  if (head === n) head = 0;
  const colName = Array.from({ length: w }, (_, c) => { const t = []; for (let r = 0; r < head; r++) if (text(r, c)) t.push(text(r, c)); return t.join(' '); });
  // The name of a row: its words. In invoices the word "Total" often sits next to the amount, not on the far left.
  const rowName = rows.map((_, r) => {
    const words = [];
    for (let c = 0; c < w; c++) if (!val[r][c] && text(r, c) && !isNothing(text(r, c))) words.push(text(r, c));
    const year = val[r].findIndex((v) => v?.year);
    return (words.find(isTotal) ?? words[0] ?? (year >= 0 ? text(r, year) : '')).replace(/(?:\s*[.\u2026]){3,}\s*$/, '');
  });
  return { n, w, head, val, text, colName, rowName, style, ok: [], allText: rows.map((r) => r.map((c) => c?.text ?? '').join(' ')).join(' ') };
}

const flip = (g) => ({
  n: g.w, w: g.n, head: 0, style: g.style, flipped: true, ok: g.ok, until: g.until, allText: g.allText,
  val: Array.from({ length: g.w }, (_, c) => Array.from({ length: g.n }, (_, r) => (r < g.head ? null : g.val[r][c]))),
  rowName: g.colName, colName: g.rowName, text: (r, c) => g.text(c, r),
});
const at = (g, r, c) => (g.flipped ? [c, r] : [r, c]);

/** Every sensible way the rows above could add up to row t. More ways means fewer false alarms. */
function ways(g, t, c, totals) {
  if (g.until && Date.now() > g.until) throw new Slow();
  const above = [];
  for (let r = g.head; r < t; r++) if (g.val[r][c] && !(g.val[r][c].year && !g.val[t][c].year && g.val[r][c].v !== 0 && g.colYears?.[c])) above.push(r);
  const usual = (r) => (isMinus(g.rowName[r]) && g.val[r][c].v > 0 ? -1 : 1);
  // "odd" ways need a minus nobody announced. They can clear a total, but never convict another one.
  const out = [], push = (rows, signs, cut) => { if (rows.length > 1) out.push({ rows, cut, signs: signs ?? rows.map(usual), odd: !!signs && signs.some((s, i) => s !== usual(rows[i])) }); };
  const plain = above.filter((r) => !totals.has(r)), lastTotal = Math.max(-1, ...above.filter((r) => totals.has(r)));
  const since = plain.filter((r) => r > lastTotal), huge = above.length > 500; // a long sheet: stay close to the total
  push(since);
  if (!huge) push(plain);
  const parts = huge ? plain : plain.filter((r) => !isPart(g.rowName[r]));
  if (parts.length < plain.length) push(parts);
  if (lastTotal >= 0) {
    const tail = [lastTotal, ...since];
    if (since.length && since.length <= 6) for (let k = 0; k < 1 << since.length; k++) push(tail, [1, ...since.map((_, i) => (k >> i & 1 ? -1 : 1))]);
    const subs = above.filter((r) => totals.has(r));
    push(subs); push([...subs, ...since]);
    // rows no subtotal covers, together with the subtotals
    if (!huge) push([...plain.filter((r) => r < subs[0]), ...subs, ...since]);
    if (subs.length <= 5) for (let k = 0; k < 1 << subs.length; k++) push(subs, subs.map((_, i) => (k >> i & 1 ? -1 : 1)));
  }
  for (let i = 1; i < Math.min(above.length - 1, huge ? 0 : above.length > 150 ? 3 : 60); i++) { push(plain.slice(i), null, true); push(above.slice(i), null, true); }
  if (plain.length >= 2 && plain.length <= 6) for (let k = 1; k < 1 << plain.length; k++) push(plain, plain.map((_, i) => (k >> i & 1 ? -1 : 1)));
  return out;
}
const sumOf = (g, w, c) => add(w.rows.map((r, i) => { const x = g.val[r][c] ?? zero; return w.signs[i] < 0 ? neg(x) : x; }));
const sig = (w) => w.rows.map((r, i) => (w.signs[i] < 0 ? '-' : '+') + r).join('');

const swapped = (a, b) => {
  const x = String(Math.round(Math.abs(a) * 100)), y = String(Math.round(Math.abs(b) * 100));
  if (x.length !== y.length) return false;
  const d = [...x].map((_, i) => i).filter((i) => x[i] !== y[i]);
  return d.length === 2 && d[1] === d[0] + 1 && x[d[0]] === y[d[1]] && x[d[1]] === y[d[0]];
};
/** Same number of digits, one of them different: a slip of the finger. */
const oneDigit = (a, b, dec) => {
  const x = String(Math.round(Math.abs(a) * 10 ** dec)), y = String(Math.round(Math.abs(b) * 10 ** dec));
  if (x.length !== y.length || x.length < 3) return null;
  const d = [...x].map((_, i) => i).filter((i) => x[i] !== y[i]);
  return d.length === 1 ? { len: x.length, from: x[d[0]], to: y[d[0]] } : null;
};
export const powerOfTen = (a, b) => { if (!a || !b) return null; const l = Math.log10(Math.abs(a / b)); return Math.abs(l - Math.round(l)) < 1e-9 && Math.round(l) !== 0 ? Math.round(l) : null; };

/** A likely story for the difference. */
function why(g, w, c, stated, sum) {
  const diff = stated.v - sum.v, name = (r) => (g.rowName[r] || `row ${r + 1}`);
  for (let i = 0; i < w.rows.length; i++) {
    const x = (g.val[w.rows[i]][c]?.v ?? 0) * w.signs[i];
    if (!x) continue;
    if (Math.abs(diff + x) < 1e-7 * Math.max(1, Math.abs(x))) return { kind: 'left-out', text: `It is off by exactly the value of "${name(w.rows[i])}", so that ${g.flipped ? 'column' : 'row'} was probably left out.` };
    if (w.rows.length > 1 && Math.abs(diff - x) < 1e-7 * Math.max(1, Math.abs(x))) return { kind: 'twice', text: `It is off by exactly the value of "${name(w.rows[i])}", so that ${g.flipped ? 'column' : 'row'} was probably counted twice.` };
    if (Math.abs(diff + 2 * x) < 1e-7 * Math.max(1, Math.abs(x))) return { kind: 'sign', text: `"${name(w.rows[i])}" was probably ${w.signs[i] < 0 ? 'added instead of taken off' : 'taken off instead of added'}.` };
  }
  if (swapped(stated.v, sum.v)) return { kind: 'swapped', text: 'Two digits next to each other look swapped.' };
  const dec = Math.min(4, Math.max(stated.dec ?? 0, ...w.rows.map((r) => g.val[r][c]?.dec ?? 0))), typo = oneDigit(stated.v, sum.v, dec);
  if (typo) return { kind: 'digit', len: typo.len, text: `Only one digit is different: ${typo.from} instead of ${typo.to}.` };
  const p = powerOfTen(stated.v, sum.v);
  if (p) return { kind: 'zeros', text: `It is ${show(10 ** Math.abs(p))} times too ${p > 0 ? 'high' : 'low'}, so check the zeros and the decimal point.` };
  if (w.rows.length <= 15) { // or the slip is in one of the parts
    const fits = w.rows.map((r, i) => ({ r, x: g.val[r][c], s: w.signs[i] })).filter(({ x, s }) => { const t = x && oneDigit(x.v, x.v + diff * s, dec); return t && t.len >= 5; });
    if (fits.length === 1) { const { r, x, s } = fits[0]; return { kind: 'part', text: `It would fit if "${name(r)}" were ${writeLike(x.v + diff * s, x, g.style)} instead of ${x.raw}.` }; }
  }
  return null;
}

/** The number as written, without currency or sign. */
const digits = (x, style) => (x.num && x.scale === 1 ? x.num : show(Math.abs(x.v), style));
/** 111,800 for 111,798: the total itself was rounded to the nearest ten or hundred. */
const roundTotal = (T, s, name) => { const z = /0*$/.exec(String(Math.round(Math.abs(T.v))))[0].length; return T.whole && z >= 1 && Math.abs(T.v - s.v) <= 10 ** z / 2 && Math.abs(T.v) >= 10 ** (z + 1) && (z > 1 || /round/i.test(name)) && 10 ** z / Math.abs(T.v) < 0.02; };
const mathSum = (g, w, c) => {
  const parts = w.rows.map((r, i) => ({ x: g.val[r][c], s: w.signs[i] })).filter((p) => p.x && p.x.v !== 0);
  const word = (p, i) => { const v = p.x.v * p.s; return `${i ? (v < 0 ? ' - ' : ' + ') : v < 0 ? '-' : ''}${digits(p.x, g.style)}`; };
  return parts.length <= 7 ? parts.map(word).join('') : `${parts.slice(0, 3).map(word).join('')} + ... ${word(parts[parts.length - 1], 1)} (${parts.length} ${g.flipped ? 'columns' : 'rows'})`;
};

function sums(g, out) {
  const totals = new Set();
  for (let r = g.head; r < g.n; r++) if (isTotal(g.rowName[r]) && g.val[r].some(Boolean)) totals.add(r);
  if (!totals.size || totals.size > 400) return;
  g.colYears = Array.from({ length: g.w }, (_, c) => { const v = g.val.slice(g.head).map((r) => r[c]).filter(Boolean); return v.length > 0 && v.every((x) => x.year); });
  const seen = [];
  for (const t of totals) {
    const cols = [];
    for (let c = 0; c < g.w; c++) {
      const T = g.val[t][c];
      if (!T || g.colYears[c]) continue;
      const list = ways(g, t, c, totals);
      if (!list.length) continue;
      let hit = null;
      for (const w of list) { const s = sumOf(g, w, c); if (same(s, T)) { hit = { w, s, exact: true }; break; } }
      if (!hit) for (const w of list.slice(0, 80)) { const s = sumOf(g, w, c); if (agree(s, T) && w.rows.length > 1) { hit = { w, s, exact: false }; break; } }
      const live = hit ? hit.w.rows.filter((r) => g.val[r][c]?.v).length : 0;
      const vals = list[0].rows.map((r) => g.val[r][c]?.v).filter((v) => v !== undefined);
      // A total that lies among its own rows is an average, a rate or a share. Adding up was never the point.
      const mid = !hit && vals.length > 1 && T.v <= Math.max(...vals) && T.v >= Math.min(...vals);
      if (hit && live > 1) g.ok.push({ c: [t, c], uses: hit.w.rows.map((r) => [r, c]), exact: hit.exact });
      cols.push({ c, T, list, hit, mid, solid: hit && live > 1 && Math.abs(T.v) >= 10 });
    }
    seen.push({ t, cols });
  }
  const all = seen.flatMap((x) => x.cols), strict = all.filter((x) => x.solid && x.hit.exact).length, loose = all.filter((x) => x.hit && !x.hit.exact).length;
  const rounded = /round|000s?\b|thousand|million|\bmn?\b|\bbn\b|billion|crore|lakh|%/i.test(g.allText + (g.caption ?? ''));
  for (const { t, cols } of seen) {
    const good = cols.filter((x) => x.solid), bad = cols.filter((x) => !x.hit && !x.mid && !isRate(g.colName[x.c])).length;
    for (const { c, T, list, hit } of cols) {
      const name = g.rowName[t], col = g.colName[c];
      if (hit?.exact) continue;
      if (hit) {
        // Fits only if the rows were rounded. Say so quietly, unless every other total in the table is exact.
        const items = hit.w.rows.map((r) => g.val[r][c]).filter(Boolean), small = items.every((x) => x.whole && !x.unit && Math.abs(x.v) < 100) && items.length <= 12;
        // Rounding errors mostly cancel out. A gap much wider than they usually leave is a slip.
        const step = 10 ** -Math.max(T.dec, 0) * T.scale, slips = Math.abs(hit.s.v - T.v) / step, odd = slips > Math.max(1.5, 2.6 * Math.sqrt((items.length + 1) / 12) + 0.01) && loose === 1 && T.unit !== '%';
        const level = loose === 1 && strict >= 2 ? 'wrong' : (small && !rounded && loose === 1 && !g.flipped) || odd ? 'check' : 'note';
        out.push({ id: 'total', level, g, r: t, c, stated: T, expected: hit.s.v, uses: hit.w.rows.map((r) => [r, c]), math: mathSum(g, hit.w, c), subject: name || 'The total', rounding: level === 'note' || !odd && level === 'check', hint: level === 'wrong' || odd ? why(g, hit.w, c, T, hit.s)?.text ?? 'The gap is wider than rounding usually leaves.' : 'That is normal if the parts were rounded before they were added.' });
        continue;
      }
      const near = good.find((x) => x.c !== c && !x.hit.w.odd && !isRate(g.colName[x.c]));
      // Judge by the plain reading that comes closest. A total far from one grouping may be right next to another.
      const plainWays = list.filter((x) => !x.odd && !x.cut), gap = (x) => Math.abs(sumOf(g, x, c).v - T.v);
      let w = near ? { rows: near.hit.w.rows, signs: near.hit.w.signs } : plainWays.find((x) => why(g, x, c, T, sumOf(g, x, c))) ?? plainWays.find((x) => gap(x) <= Math.abs(T.v) * 0.1) ?? list[0];
      const items = w.rows.map((r) => g.val[r][c]).filter(Boolean);
      if (!items.length || items.filter((x) => x.v).length < (near ? 1 : 2)) continue;
      const s = sumOf(g, w, c), vals = items.map((x) => x.v), max = Math.max(...vals), min = Math.min(...vals);
      if (isRate(col) || isRate(name) || (/%|per ?cent/i.test(col) && Math.abs(T.v - 100) > 1e-9 && Math.abs(s.v - 100) > 0.6)) continue;
      if (items.some((x) => x.unit === '%') && Math.abs(T.v - 100) > 1e-9 && Math.abs(s.v - 100) > 0.6 && !near) continue;
      if (items.some((x) => x.unit === '%') !== (T.unit === '%')) continue;
      const tale = why(g, w, c, T, s);
      if (T.v <= max && T.v >= min && items.length > 1 && !(good.length > 1 && ['zeros', 'swapped', 'digit'].includes(tale?.kind)) && !(tale?.kind === 'digit' && tale.len >= 5 && cols.length === 1)) continue;
      // A row this column cannot read (":" or "n/a") means the sum is not the whole story.
      if (w.rows.some((r) => !g.val[r][c] && g.text(r, c) && !isNothing(g.text(r, c)))) continue;
      if (near && items.length < 2) continue;
      if (roundTotal(T, s, name)) { out.push({ id: 'total', level: 'note', g, r: t, c, stated: T, expected: s.v, uses: w.rows.map((r) => [r, c]), math: mathSum(g, w, c), subject: name || 'The total', rounding: true }); continue; }
      const off = Math.abs(T.v - s.v) / Math.max(Math.abs(T.v), Math.abs(s.v));
      const story = tale;
      let level = null;
      if (g.flipped) {
        // A "Total" column. Other rows have to prove that it adds up the columns to its left.
        if (g.proof?.get(t) >= 2 && g.proofBad?.get(t) <= g.proof.get(t) / 3) level = 'wrong';
      } else if (bad > 2 && bad > good.length) continue; // nothing adds up here, so this row means something else
      else if (near && good.length >= bad && (story || off < 0.35)) level = 'wrong';
      else if (near && good.length > bad + 1 && off < 0.8) level = 'check';
      else if (story?.kind === 'digit' && (story.len >= 4 || bad === 1)) level = 'wrong';
      else if (story && story.kind !== 'sign' && off < 0.95 && !w.rows.some((r) => isPart(g.rowName[r])) && (story.kind !== 'zeros' || items.length > 1)) level = items.length > 24 ? 'check' : 'wrong';
      else if (bad > 1 && !good.length) continue;
      else if (g.partial && T.v > s.v) continue; // the table started on an earlier page
      else if (off <= (items.length <= 24 ? 0.35 : 0.1) && items.length <= 60 && !w.rows.some((r) => isPart(g.rowName[r]))) level = off <= 0.1 && items.length <= 15 && bad === 1 ? 'wrong' : 'check';
      if (!level) continue;
      out.push({ id: 'total', level, g, r: t, c, stated: T, expected: s.v, uses: w.rows.map((r) => [r, c]), math: mathSum(g, w, c), subject: name || 'The total', hint: story?.text, kind: story?.kind, way: sig(w), signs: w.signs });
    }
  }
}

/** The same check sideways, for a "Total" column. */
function sideways(g, out) {
  const f = flip(g);
  f.proof = new Map(); f.proofBad = new Map();
  const totals = new Set();
  for (let r = 0; r < f.n; r++) if (isTotal(f.rowName[r]) || (g.head === 0 && isTotal(f.rowName[r]))) totals.add(r);
  if (!totals.size) return;
  f.colYears = Array(f.w).fill(false);
  const pick = new Map();
  for (const t of totals) {
    const votes = new Map();
    let rows = 0;
    for (let c = 0; c < f.w; c++) {
      const T = f.val[t][c];
      if (!T || !T.v) continue;
      rows++;
      for (const w of ways(f, t, c, totals)) {
        if (w.odd || w.rows.filter((r) => f.val[r][c]?.v).length < 2) continue;
        if (agree(sumOf(f, w, c), T)) { const k = sig(w); if (!votes.has(k)) votes.set(k, { w, n: new Set(), exact: 0 }); const o = votes.get(k); if (!o.n.has(c)) { o.n.add(c); if (same(sumOf(f, w, c), T)) o.exact++; } }
      }
    }
    const best = [...votes.values()].sort((a, b) => b.n.size - a.n.size)[0];
    if (best && best.n.size >= 2 && best.n.size >= rows * 0.6) pick.set(t, best);
  }
  for (const [t, best] of pick) {
    for (let c = 0; c < f.w; c++) {
      const T = f.val[t][c];
      if (!T || best.w.rows.filter((r) => f.val[r][c]?.v).length < 2 || isAverage(f.colName[c]) || isRate(f.colName[c]) || /%/.test(f.colName[c])) continue;
      const s = sumOf(f, best.w, c);
      if (agree(s, T)) g.ok.push({ c: [c, t], uses: best.w.rows.map((r) => [c, r]), exact: same(s, T) });
      if (same(s, T)) continue;
      const parts = best.w.rows.map((r) => f.val[r][c]?.v).filter((v) => v !== undefined);
      if (T.v <= Math.max(...parts) && T.v >= Math.min(...parts) && !why(f, best.w, c, T, s)?.kind?.match(/zeros|swapped|digit/)) continue;
      if (ways(f, t, c, totals).some((w) => same(sumOf(f, w, c), T))) continue;
      const ok = agree(s, T), strict = best.exact >= 3 && best.exact >= best.n.size - 1;
      if (ok && (!strict || !T.whole)) continue;
      out.push({ id: 'total', level: ok ? 'check' : 'wrong', g: f, r: t, c, stated: T, expected: s.v, uses: best.w.rows.map((r) => [r, c]), math: mathSum(f, best.w, c), subject: f.colName[c] || 'This row', hint: why(f, best.w, c, T, s)?.text, across: true });
    }
  }
}

function averages(g, out) {
  for (let r = g.head; r < g.n; r++) {
    if (!isAverage(g.rowName[r])) continue;
    const res = [];
    for (let c = 0; c < g.w; c++) {
      const T = g.val[r][c], rows = [];
      if (!T || T.year) continue;
      for (let i = g.head; i < r; i++) if (g.val[i][c] && !isTotal(g.rowName[i]) && !isAverage(g.rowName[i])) rows.push(i);
      if (rows.length < 3) continue;
      const m = times(add(rows.map((i) => exact(g.val[i][c]))), 1 / rows.length), wide = times(add(rows.map((i) => g.val[i][c])), 1 / rows.length);
      res.push({ c, T, m, rows, ok: agree(m, T) || agree(wide, T) });
    }
    const good = res.filter((x) => x.ok).length;
    for (const x of res) if (!x.ok && good >= 1 && good >= res.length - good && Math.abs(x.T.v - x.m.v) <= Math.abs(x.m.v) * 0.5) out.push({ id: 'average', level: good >= 2 ? 'wrong' : 'check', g, r, c: x.c, stated: x.T, expected: x.m.v, uses: x.rows.map((i) => [i, x.c]), math: `${show(add(x.rows.map((i) => g.val[i][x.c])).v, g.style)} / ${x.rows.length}`, subject: g.rowName[r] });
  }
}

const PCT = /(\d{1,2}(?:[.,]\d{1,3})?)\s?[%\uff05\u066a]/;
function taxes(g, out) {
  for (let r = g.head; r < g.n; r++) {
    const label = g.rowName[r];
    if (!(isTax(label) || isMinus(label)) || isTotal(label)) continue;
    let rate = PCT.exec(label)?.[1];
    if (!rate) { const own = g.val[r].filter((x) => x?.unit === '%'); if (own.length === 1) rate = String(own[0].v); }
    if (!rate) continue;
    const p = +rate.replace(',', '.') / 100;
    if (!p) continue;
    for (let c = 0; c < g.w; c++) {
      const A = g.val[r][c];
      if (!A || A.unit === '%' || !A.v || isRate(g.colName[c])) continue;
      const above = [], bases = [];
      for (let i = g.head; i < r; i++) if (g.val[i][c] && g.val[i][c].unit !== '%') above.push(i);
      const subs = above.filter((i) => isTotal(g.rowName[i])), items = above.filter((i) => !isTotal(g.rowName[i]));
      if (!above.length) continue;
      const amount = { ...A, v: Math.abs(A.v), lo: Math.min(Math.abs(A.lo), Math.abs(A.hi)), hi: Math.max(Math.abs(A.lo), Math.abs(A.hi)) };
      for (const i of above) bases.push(exact(g.val[i][c]));
      for (let i = 0; i < items.length - 1; i++) bases.push(exact(add(items.slice(i).map((k) => g.val[k][c]))), exact(add(items.slice(i).map((k) => (isMinus(g.rowName[k]) && g.val[k][c].v > 0 ? neg(g.val[k][c]) : g.val[k][c])))));
      if (subs.length) { const last = subs[subs.length - 1], rest = items.filter((i) => i > last); for (const s of [1, -1]) bases.push(exact(add([g.val[last][c], ...rest.map((i) => (s < 0 ? neg(g.val[i][c]) : g.val[i][c]))]))); }
      for (let i = r + 1; i < g.n; i++) if (g.val[i][c]) bases.push(exact(g.val[i][c]));
      const unit = A.hi - A.lo;
      const fits = bases.some((b) => [Math.abs(b.v) * p, Math.abs(b.v) * p / (1 + p), Math.abs(b.v) * p / (1 - p)].some((x) => Math.abs(x - amount.v) <= unit * 1.01));
      if (fits) continue;
      const last = subs[subs.length - 1];
      const base = last !== undefined ? g.val[last][c].v : add(items.map((i) => g.val[i][c])).v, want = Math.abs(base) * p;
      if (!base || amount.v / want > 12 || amount.v / want < 1 / 12) continue;
      out.push({ id: 'tax', level: last !== undefined || items.length === 1 ? 'wrong' : 'check', g, r, c, stated: A, expected: Math.sign(A.v) * want, uses: last !== undefined ? [[last, c]] : items.map((i) => [i, c]), math: `${rate}% of ${show(Math.abs(base), g.style)}`, subject: label });
    }
  }
}

// Rules a table can follow from column to column. Each gives the expected value of the last column.
const RULES = {
  times: { n: 2, f: (a, b) => mul(a, b), dull: (a, b) => [0, 1].includes(Math.abs(a.v)) || [0, 1].includes(Math.abs(b.v)), math: (a, b) => `${a} \u00d7 ${b}` },
  plus: { n: 2, f: (a, b) => add([a, b]), dull: (a, b) => !a.v || !b.v, math: (a, b) => `${a} + ${b}` },
  share: { ordered: true, pct: true, f: (a, b) => { const q = div(a, b); return q && times(q, 100); }, dull: (a, b) => !a.v || a.v === b.v, math: (a, b) => `${a} / ${b}` },
  change: { ordered: true, pct: true, f: (a, b) => { const q = div(sub(b, a), a); return q && times(q, 100); }, dull: (a, b) => a.v === b.v, math: (a, b) => `(${b} - ${a}) / ${a}` },
};

function relations(g, out) {
  const rows = [];
  for (let r = g.head; r < g.n; r++) if (g.val[r].some(Boolean)) rows.push(r);
  const cols = [];
  for (let c = 0; c < g.w; c++) { const v = rows.map((r) => g.val[r][c]).filter(Boolean); if (v.length && !v.every((x) => x.year)) cols.push({ c, pct: v.filter((x) => x.unit === '%').length > v.length / 2 || (/%/.test(g.colName[c]) && !v.some((x) => x.unit && x.unit !== '%')) }); }
  if (cols.length < 3 || cols.length > 16 || rows.length > 1500) return;
  const found = [];
  for (const { c: k, pct } of cols) {
    let best = null;
    if (g.until && Date.now() > g.until) throw new Slow();
    for (const { c: a, pct: ap } of cols) {
      if (a === k) continue;
      for (const { c: b, pct: bp } of cols) {
        if (b === k || b === a) continue;
        for (const [name, R] of Object.entries(RULES)) {
          if (!R.ordered && a > b) continue;
          if (!!R.pct !== pct) continue;
          if (R.pct && (ap || bp)) continue;
          if (name === 'times' && (ap || bp)) continue;
          if (name === 'plus' && k < b && k > a && false) continue;
          const hold = [], fail = [], soft = [];
          let digits = 0;
          for (const r of rows) {
            if (fail.length > 40 && hold.length < fail.length) break; // not a rule this table follows
            const A = g.val[r][a], B = g.val[r][b], K = g.val[r][k];
            if (!A || !B || !K) continue;
            const x = R.f(exact(A), exact(B));
            if (!x) continue;
            if (name === 'plus' && A.v > 0 && B.v > 0 && K.v <= Math.max(A.v, B.v)) continue; // an average or a rate between the two
            // Another number in the row makes it fit, so the rule simply has one more part here.
            if (name === 'plus' && !agree(x, K) && cols.some(({ c }) => c !== a && c !== b && c !== k && g.val[r][c]?.v && [1, -1].some((s) => agree(add([x, times(g.val[r][c], s)]), K)))) continue;
            if (agree(x, K)) { if (!R.dull(A, B)) { hold.push(r); digits += Math.log10(Math.max(1, Math.abs(K.v))) + (K.whole ? 0 : Math.min(K.dec, 3)); } } else {
              const whole = (y) => (y.whole ? exact(y) : y), loose = R.f(R.pct ? A : whole(A), R.pct ? B : whole(B)), slack = R.pct ? { ...K, lo: K.v - (K.hi - K.lo) * 1.02, hi: K.v + (K.hi - K.lo) * 1.02 } : K;
              const quick = R.pct && Math.abs(Math.abs(x.v) - Math.abs(K.v)) <= (K.hi - K.lo) * 0.51; // -5 written as 5 under "decrease"
              if ((R.pct && loose && agree(loose, slack)) || quick) soft.push(r); else fail.push({ r, x, loose: loose && agree(loose, K), last: Math.abs(x.v - K.v) <= (K.hi - K.lo) * 2.02 });
            }
          }
          if (!hold.length) continue;
          const real = fail.filter((x) => !(name === 'plus' && x.last)), kept = name === 'plus' ? hold.length + (fail.length - real.length) * 0.5 : hold.length;
          const names = name === 'times' ? (isQty(g.colName[a]) || isQty(g.colName[b])) && (isPrice(g.colName[a]) || isPrice(g.colName[b])) && isAmount(g.colName[k])
            : name === 'share' ? isShare(g.colName[k]) && !isChange(g.colName[k]) : name === 'change' ? isChange(g.colName[k]) : false;
          const enough = names ? hold.length >= Math.max(1, fail.length) && digits >= 2 : hold.length >= 3 && real.length <= kept * 0.34 && digits >= 7;
          if (!enough) continue;
          const score = hold.length * 10 - real.length * 12 - (fail.length - real.length) * 2 + (names ? 25 : 0) + (name === 'times' ? 1 : 0);
          if (!best || score > best.score) best = { name, R, a, b, k, hold, fail, soft, score, names };
        }
      }
    }
    if (best) found.push(best);
  }
  // A product or a sum relates three columns, so the same slip can show up more than once. Keep the best supported reading.
  found.sort((x, y) => y.score - x.score);
  for (const f of found) for (const r of f.hold) g.ok.push({ c: [r, f.k], uses: [[r, f.a], [r, f.b]], exact: true });
  const used = [];
  for (const f of found) {
    // Several rows out by one in the last digit: the table was rounded, nobody made a mistake.
    const slips = f.fail.filter((x) => x.last && f.name === 'plus'), rounded = slips.length > 1 || (slips.length === 1 && (f.hold.length < 8 || !g.val[slips[0].r][f.k].whole));
    for (const { r, x, loose, last } of f.fail) {
      const quiet = last && f.name === 'plus' && rounded;
      if (f.name === 'times' && loose && !f.names) continue; // the factors were rounded
      if (isAverage(g.rowName[r]) || (isTotal(g.rowName[r]) && f.name !== 'plus')) { if (!f.R.pct) continue; }
      const mine = [f.a, f.b, f.k];
      if (used.some((u) => u.r === r && mine.filter((c) => u.cols.includes(c)).length >= 2)) continue;
      const K = g.val[r][f.k], A = g.val[r][f.a], B = g.val[r][f.b];
      if (f.R.pct && Math.abs(x.v) > 1e4) continue;
      used.push({ r, cols: mine });
      const back = f.name === 'change' && f.R.pct ? changeHint(A, B, K) : f.name === 'share' ? null : simpleHint(K, x);
      out.push({ id: f.name === 'times' ? 'line' : f.name === 'plus' ? 'sum' : f.name, level: quiet ? 'note' : loose || last || (f.R.pct && f.soft.length > f.hold.length) ? 'check' : 'wrong', rounding: quiet, g, r, c: f.k, stated: K, expected: x.v, uses: [[r, f.a], [r, f.b]],
        math: f.R.math((A.v < 0 ? '-' : '') + digits(A, g.style), (B.v < 0 ? '-' : '') + digits(B, g.style)), subject: g.rowName[r] || `Row ${r + 1}`, hint: back, support: f.hold.length });
    }
  }
}
export function simpleHint(stated, x) {
  if (swapped(stated.v, x.v)) return 'Two digits next to each other look swapped.';
  const p = powerOfTen(stated.v, x.v);
  return p ? `It is ${show(10 ** Math.abs(p))} times too ${p > 0 ? 'high' : 'low'}, so check the zeros and the decimal point.` : null;
}
export function changeHint(A, B, P) {
  const near = (v) => Math.abs(Math.abs(v) - Math.abs(P.v)) <= (P.hi - P.lo) * 0.51;
  const diff = B.v - A.v;
  if (near(diff / B.v * 100)) return 'It was divided by the new value. A change is measured against the old one.';
  if (near(B.v / A.v * 100)) return 'That is the new value as a share of the old one, not the change.';
  return null;
}

/** "11 (3.2%)" in a cell: the count and its share of the column total. */
const BOTH = /^([\d.,\s\u00a0]*\d)\s?[([]\s?(\d+(?:[.,]\d+)?)\s?%?\s?[)\]]$/;
function counts(g, out) {
  for (let c = 0; c < g.w; c++) {
    const cells = [];
    for (let r = g.head; r < g.n; r++) { const m = BOTH.exec(g.text(r, c)); const n = m && cellNumber(m[1], g.style), p = m && cellNumber(m[2], g.style); if (n && p && n.whole && p.v <= 100) cells.push({ r, n: n.v, p, total: isTotal(g.rowName[r]) }); }
    const parts = cells.filter((x) => !x.total);
    if (parts.length < 3) continue;
    const bases = new Set([...g.val.map((v, r) => (isTotal(g.rowName[r]) ? v[c]?.v : null)), parts.reduce((n, x) => n + x.n, 0), ...[...`${g.colName[c]}`.matchAll(/n\s?=\s?([\d,.]+)/gi)].map((m) => cellNumber(m[1], g.style)?.v)].filter(Boolean));
    let best = null;
    for (const T of bases) { const bad = parts.filter((x) => Math.abs(x.n / T * 100 - x.p.v) > (x.p.hi - x.p.lo) * 1.02), good = parts.length - bad.length; if (good >= 2 && good >= bad.length * 2 && (!best || good > best.good)) best = { T, bad, good }; }
    if (!best) continue;
    for (const x of parts) if (!best.bad.includes(x)) g.ok.push({ c: [x.r, c], uses: [[x.r, c]], exact: true });
    for (const x of best.bad) out.push({ id: 'share', level: 'wrong', g, r: x.r, c, stated: { ...x.p, raw: `${x.p.num}%`, unit: '%' }, expected: x.n / best.T * 100, uses: [], math: `${show(x.n, g.style)} / ${show(best.T, g.style)}`, subject: g.rowName[x.r] || `Row ${x.r + 1}` });
  }
}

/** Each percentage should be its own row's part of the whole. */
function shares(g, out) {
  const rows = [];
  for (let r = g.head; r < g.n; r++) if (!isTotal(g.rowName[r]) && !isAverage(g.rowName[r])) rows.push(r);
  for (let p = 0; p < g.w; p++) {
    const P = rows.map((r) => g.val[r][p]).filter(Boolean), pctCol = P.filter((x) => x.unit === '%').length > P.length / 2 || /%|percent|share/i.test(g.colName[p]);
    if (P.length < 3 || !pctCol || isChange(g.colName[p])) continue;
    let done = false;
    for (let a = p - 1; a !== p && !done; a = a <= 0 ? g.w - 1 : a - 1) {
      if (a < 0) { a = g.w; continue; }
      const use = rows.filter((r) => g.val[r][a] && g.val[r][p] && g.val[r][a].unit !== '%');
      if (use.length < 3) continue;
      const whole = [];
      for (let r = g.head; r < g.n; r++) if (isTotal(g.rowName[r]) && g.val[r][a]?.v) whole.push({ v: g.val[r][a].v, r });
      whole.push({ v: add(rows.map((r) => g.val[r][a] ?? zero)).v, r: null });
      for (const T of whole) {
        if (!T.v) continue;
        const hold = [], fail = [], tick = () => { for (const r of hold) g.ok.push({ c: [r, p], uses: [[r, a]], exact: true }); };
        for (const r of use) {
          const x = g.val[r][a].v / T.v * 100, K = g.val[r][p], u = K.hi - K.lo;
          if (Math.abs(x - K.v) <= u * 0.5000001) { if (K.v) hold.push(r); } else if (Math.abs(x - K.v) > u * 1.02) fail.push({ r, x });
        }
        if (hold.length < 2 || fail.length > hold.length / 2 || (hold.length < 3 && !isShare(g.colName[p]))) continue;
        done = true; tick();
        for (const { r, x } of fail) out.push({ id: 'share', level: 'wrong', g, r, c: p, stated: g.val[r][p], expected: x, uses: [[r, a], ...(T.r !== null ? [[T.r, a]] : [])], math: `${show(g.val[r][a].v, g.style)} / ${show(T.v, g.style)}`, subject: g.rowName[r] || `Row ${r + 1}`, hint: swapped(g.val[r][p].v, +x.toFixed(g.val[r][p].dec)) ? 'Two digits next to each other look swapped.' : null });
        break;
      }
      if (a === 0) a = g.w;
      if (a === p + 1) break;
    }
    if (done) continue;
    // No amounts to compare with. The shares should still come to 100.
    const total = [...Array(g.n).keys()].some((r) => isTotal(g.rowName[r]) && g.val[r][p]);
    if (total || !/share|split|allocation|mix|distribution|weight|of total|proportion|anteil/i.test(g.colName[p]) || P.some((x) => x.v < 0) || P.length !== rows.filter((r) => g.val[r].some(Boolean)).length) continue;
    const s = add(P);
    if (s.v < 85 || s.v > 115 || (s.lo <= 100 && s.hi >= 100)) continue;
    const last = rows.filter((r) => g.val[r][p]).pop();
    out.push({ id: 'hundred', level: 'check', g, r: last, c: p, stated: s, expected: 100, uses: rows.filter((r) => g.val[r][p]).map((r) => [r, p]), math: P.length <= 8 ? P.map((x) => show(x.v, g.style)).join(' + ') : `${P.length} rows`, subject: g.colName[p], whole: true });
  }
}

/** Excel only: a SUM that stops too early, or skips a number stored as text. */
function formulas(g, block, out) {
  const { rows } = block;
  if (!block.origin) return;
  const cell = (row, col) => { const r = row - block.origin.row, c = col - block.origin.col; return rows[r]?.[c]; };
  for (let r = 0; r < Math.min(rows.length, MAX_ROWS); r++) {
    for (let c = 0; c < rows[r].length; c++) {
      const m = /^SUM\(\$?([A-Z]{1,3})\$?(\d+):\$?([A-Z]{1,3})\$?(\d+)\)$/i.exec(rows[r][c]?.formula ?? '');
      if (!m) continue;
      const num = (s) => [...s.toUpperCase()].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0), c1 = num(m[1]), c2 = num(m[3]), r1 = +m[2], r2 = +m[4], down = c1 === c2;
      if (!down && r1 !== r2) continue;
      const row = r + block.origin.row, col = c + block.origin.col, from = down ? Math.min(r1, r2) : Math.min(c1, c2), to = down ? Math.max(r1, r2) : Math.max(c1, c2), here = down ? row : col;
      if ((down ? c1 !== col : r1 !== row) || to >= here || to - from > 5000) continue;
      const get = (i) => (down ? cell(i, col) : cell(row, i)), spot = (i) => (down ? [i - block.origin.row, c] : [r, i - block.origin.col]);
      // A row that adds up its own cells is one more item, not another total of this column.
      const item = (x, i) => x?.value && (!x.formula || (down && new RegExp(`^SUM\\([A-Z]+${i}:[A-Z]+${i}\\)$`, 'i').test(x.formula)));
      const missed = [], asText = [];
      if (down) for (let i = to + 1; i < here; i++) { const x = get(i); if (item(x, i)) { if (x.value.v) missed.push(i); } else if (x?.formula) { missed.length = 0; break; } }
      for (let i = from; i <= to; i++) { const x = get(i); if (x?.typed === 'text' && cellNumber(x.text, g.style) && !/^0\d/.test(x.text.trim())) asText.push(i); }
      const report = (id, list) => {
        const extra = list.reduce((n, i) => n + (get(i).value ?? cellNumber(get(i).text, g.style)).v, 0);
        out.push({ id, level: 'wrong', g, r, c, stated: g.val[r][c], expected: (g.val[r][c]?.v ?? 0) + extra, uses: list.map(spot), math: rows[r][c].formula, subject: g.rowName[r] || 'The total', column: g.colName[c], missed: list.map((i) => get(i).ref) });
      };
      if (missed.length && missed.length <= 5 && g.val[r][c]) report('range', missed);
      if (asText.length && g.val[r][c]) report('as-text', asText);
    }
  }
}

/** Run every table check, then untangle findings that share one cause. */
export function checkTable(block, docStyle, until) {
  const g = readGrid(block, docStyle), raw = [];
  g.caption = block.name ?? ''; g.partial = !!block.partial; g.until = until;
  if (g.val.flat().filter(Boolean).length < 2) return { found: [], grid: g, ok: [] };
  formulas(g, block, raw);
  relations(g, raw); shares(g, raw); counts(g, raw); sums(g, raw); sideways(g, raw); averages(g, raw); taxes(g, raw);
  const cellAt = (f) => { const [r, c] = at(f.g, f.r, f.c); return block.rows[r]?.[c]; };
  const real = raw.filter((f) => {
    if (!f.whole && f.stated && asText(f, g.style) === String(f.stated.raw).trim()) return false; // the same once written down
    if (!cellAt(f)?.formula || ['range', 'as-text', 'hundred'].includes(f.id)) return true;
    // Excel worked this one out, so the arithmetic is right. Only a forgotten or doubled row is worth a mention.
    f.level = 'check';
    return f.id === 'total' && ['left-out', 'twice'].includes(f.kind);
  });
  for (const f of real) if (['line', 'sum', 'share', 'change'].includes(f.id) && cellAt(f) && f.uses.length && block.origin && block.rows.some((row, r) => r !== at(f.g, f.r, f.c)[0] && row[at(f.g, f.r, f.c)[1]]?.formula)) f.hint ??= 'This cell was typed in. Others in the column are formulas.';
  const list = real.map((f) => { const [r, c] = at(f.g, f.r, f.c); return { ...f, r, c, uses: f.uses.map(([a, b]) => at(f.g, a, b)), g: undefined, isGrand: isGrand(f.subject) }; });
  const keep = [], byCell = new Map(), rank = { wrong: 0, check: 1, note: 2 };
  for (const f of list) { // one finding per cell, the surest one
    const k = `${f.r},${f.c}${f.whole ? 'w' : ''}`, old = byCell.get(k);
    if (!old) { byCell.set(k, f); keep.push(f); } else if (rank[f.level] < rank[old.level]) { keep[keep.indexOf(old)] = f; byCell.set(k, f); }
  }
  // If the total fits once the wrong line is corrected, only the line is wrong.
  for (const t of keep.filter((f) => (f.id === 'total' && !f.across) || f.id === 'sum')) {
    const lines = keep.filter((f) => f !== t && !f.drop && f.level !== 'note' && (['line', 'sum', 'tax', 'share'].includes(f.id) || f.across) && t.uses.some(([r, c]) => r === f.r && c === f.c));
    if (!lines.length) continue;
    const fix = lines.reduce((n, f) => n + (f.expected - f.stated.v) * (t.signs?.[t.uses.findIndex(([r, c]) => r === f.r && c === f.c)] ?? 1), 0);
    if (Math.abs(t.expected + fix - t.stated.v) <= Math.max(t.stated.hi - t.stated.lo, 1e-6)) { t.drop = true; for (const f of lines) f.hint = t.id === 'total' ? 'The total already uses the right value, so only this line needs fixing.' : `With ${asText(f, g.style)} the rest of the row fits too.`; } else t.hint ??= `Fix "${lines[0].subject}" first. Its amount is part of this total.`;
  }
  const notes = keep.filter((f) => f.level === 'note'), rest = keep.filter((f) => !f.drop && f.level !== 'note');
  if (notes.length > 1) rest.push({ ...notes[0], many: notes.length }); else rest.push(...notes);
  const flagged = new Set(rest.map((f) => `${f.r},${f.c}`));
  return { found: rest, grid: g, ok: g.ok.filter((o) => !flagged.has(o.c.join())) };
}
export const asText = (f, style) => (f.whole ? '100%' : writeLike(f.expected, f.stated ?? {}, style));
