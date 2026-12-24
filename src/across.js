// Checks that look at more than one paragraph: "five reasons" followed by four, and totals that differ between text and table.
import { findNumbers, show } from './numbers.js';
import { isTotal } from './words.js';

const WORDS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20 };
const COUNT = new RegExp(`\\b(${Object.keys(WORDS).join('|')}|[2-9]|1\\d|2\\d)\\s+(?:[\\p{L}-]+\\s+){0,3}?(steps?|reasons?|things|ways|tips|points?|items?|options?|phases?|stages?|areas?|pillars?|principles?|rules?|questions?|goals?|objectives?|deliverables?|features?|benefits?|services?|packages?|types|kinds|categories|components?|parts|elements?|factors?|findings|recommendations|priorities|requirements|criteria|tasks|sections|modules|sessions|examples|mistakes|strategies|channels|metrics|lessons|takeaways|changes|actions|topics|people|members|speakers|locations|branches|countries|cities|regions)\\b([^.:;!?]{0,60}):\\s*$`, 'iu');

export function checkLists(blocks) {
  const out = [];
  for (let i = 0; i < blocks.length - 2; i++) {
    const b = blocks[i];
    if (!b.text || (b.kind !== 'p' && b.kind !== 'li') || blocks[i + 1].kind !== 'li') continue;
    const m = COUNT.exec(b.text.slice(-160));
    const tail = b.text.slice(-160);
    if (!m || /\b(?:at least|one of|any of|some of|up to|over|more than|first|last|next|other|out of)\s*$/i.test(tail.slice(Math.max(0, m.index - 16), m.index)) || /\bor more\b|\bof the\b/i.test(m[0])) continue;
    const said = WORDS[m[1].toLowerCase()] ?? +m[1], first = blocks[i + 1];
    let n = 0, k = i + 1;
    for (; k < blocks.length && blocks[k].kind === 'li' && blocks[k].list === first.list; k++) if ((blocks[k].depth ?? 0) <= (first.depth ?? 0)) n++;
    // A list that goes on after a break is not a short list.
    if (n === said || n < 2 || n / said > 1.7 || n / said < 0.6 || (b.kind === 'li' && b.list === first.list && (first.depth ?? 0) <= (b.depth ?? 0)) || blocks.slice(k, k + 3).some((x) => x.kind === 'li' && x.ordered)) continue;
    const s = b.text.length - Math.min(160, b.text.length) + m.index;
    out.push({ id: 'count', level: 'check', b: i, s, e: s + m[1].length, says: m[1], want: /^\d/.test(m[1]) ? String(n) : Object.keys(WORDS).find((w) => WORDS[w] === n) ?? String(n), n, noun: m[2], items: [i + 1, k - 1] });
  }
  return out;
}

const GRAND = /\btotal(?: (?:project|programme|program|estimated|annual|monthly|overall|contract|campaign|proposed|quoted))?(?: (?:cost|price|investment|fee|fees|budget|amount|value|spend|bill|sum|invoice))?(?: \p{L}+){0,3}? (?:is|of|was|comes to|came to|will be|amounts to|stands at|=|:|to)\s*$/iu;

/** "a total cost of AED 45,000" in the text, 44,500 in the only table with a total. */
export function checkTotals(blocks, grids, style, found) {
  const totals = [], every = new Set();
  for (const [i, g] of grids) for (let r = 0; r < g.n; r++) for (let c = 0; c < g.w; c++) { const x = g.val[r][c]; if (!x) continue; every.add(x.v); if (r >= g.head && isTotal(g.rowName[r])) totals.push({ i, r, c, x }); }
  const tables = new Set(totals.map((t) => t.i));
  if (tables.size !== 1 || !totals.length) return [];
  const out = [], said = new Set();
  blocks.forEach((b, i) => {
    if (!b.text || b.kind === 'table') return;
    for (const n of findNumbers(b.text, style)) {
      if (!n.unit || n.unit === '%' || n.unit === 'pp' || n.v < 100 || n.range || !GRAND.test(b.text.slice(Math.max(0, n.start - 80), n.start))) continue;
      if ([...every].some((v) => v >= n.lo && v <= n.hi)) continue;
      if (totals.some((t) => found.some((f) => f.b === t.i && f.id === 'total' && Math.abs(f.expected - n.v) < 0.01))) continue;
      const near = totals.map((t) => ({ ...t, off: Math.abs(t.x.v - n.v) / Math.max(t.x.v, n.v) })).filter((t) => t.off < 0.12 && (!t.x.unit || t.x.unit === n.unit)).sort((p, q) => p.off - q.off)[0];
      if (!near || said.has(n.v)) continue;
      said.add(n.v);
      out.push({ id: 'conflict', level: 'check', b: i, s: n.start, e: n.end, stated: n, want: near.x.raw ?? show(near.x.v, style), other: { block: near.i, row: near.r, col: near.c }, subject: grids.get(near.i).rowName[near.r] });
    }
  });
  return out;
}
