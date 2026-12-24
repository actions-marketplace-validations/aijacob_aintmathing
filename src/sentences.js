// Checks on running text: "156 of 240 (62%)", "up 12% from 1,350 to 1,480", "15 x 480 = 7,300".
import { findNumbers, show, add, neg, mul, div, sub, times, agree } from './numbers.js';
import { changeHint, powerOfTen, simpleHint } from './tables.js';

const exact = (x) => ({ v: x.v, lo: x.v, hi: x.v });
const HEDGE = /\b(?:about|around|roughly|approximately|approx\.?|circa|ca\.|nearly|almost|over|under|more than|less than|fewer than|just|some|close to|up to|at least|at most|~|\u2248)\s*$/i;
const UP = /\b(?:increas\w*|ris(?:e|es|en|ing)|rose|gr[eo]w\w*|growth|up|jump\w*|gain\w*|climb\w*|surg\w*|soar\w*|higher|expand\w*|improv\w*|uplift|boost\w*|more)\b/i;
const DOWN = /\b(?:decreas\w*|fall\w*|fell|drop\w*|declin\w*|down|reduc\w*|cut\w*|lower\w*|shr[aiu]nk\w*|slump\w*|loss|lost|saving\w*|less|fewer|plung\w*)\b/i;
const YEARLY = /per (?:year|annum|month|week|quarter)|annual(?:ly|i[sz]ed)|a year\b|each (?:year|month|quarter)|cagr|compound|year[- ]on[- ]year|\bp\.?a\.?\b|on average|average/i;

/** Replace every number with a numbered marker, so the patterns below only have to deal with words. */
function mark(text, style) {
  const nums = findNumbers(text, style);
  let out = '', at = 0;
  nums.forEach((n, i) => { out += `${text.slice(at, n.start)}\u27e6${i}\u27e7`; at = n.end; n.hedge = HEDGE.test(text.slice(Math.max(0, n.start - 16), n.start)); });
  return { t: out + text.slice(at), nums };
}
const N = '\u27e6(\\d+)\\u27e7', ANY = '\u27e6\\d+\\u27e7';
const near = (a, b, unit) => Math.abs(a - b) <= unit * 1.02;
const plainText = (t) => t.replace(/[*_`]{1,3}(?=\S)|(?<=\S)[*_`]{1,3}/g, (m) => ' '.repeat(m.length));

export function checkText(text, style, where = {}, ok = []) {
  const src = plainText(text), out = [];
  // Sentence by sentence, keeping positions.
  const cuts = [0];
  for (const m of src.matchAll(/(?<=[.!?;\u3002\u061f])\s+(?=["'\u201c(]?[\p{Lu}\p{Lo}\d$\u20ac\u00a3])|\n+/gu)) cuts.push(m.index + m[0].length);
  cuts.push(src.length);
  for (let i = 0; i + 1 < cuts.length; i++) {
    const s = src.slice(cuts[i], cuts[i + 1]);
    if (!/\d/.test(s) || s.length > 1500) continue;
    const { t, nums } = mark(s, style), base = cuts[i];
    const put = (id, level, n, expected, math, uses, extra) => out.push({ id, level, ...where, s: base + n.start, e: base + n.end, stated: n, expected, math, uses: uses.map((u) => ({ s: base + u.start, e: base + u.end })), ...extra }), good = (n) => ok.push({ s: base + n.start, e: base + n.end });
    ratios(t, nums, put, style, good); changes(t, nums, put, style, good); equations(t, nums, put, style, good); splits(t, nums, put, style);
  }
  const seen = new Set();
  return out.filter((f) => { const k = `${f.s},${f.e}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

function ratios(t, nums, put, style, good) {
  const words = `(?:[ ,]+(?!of\\b|from\\b|to\\b)[\\p{L}'\\u2019-]+){0,6}`;
  const shapes = [
    [new RegExp(`${N}(?: out)? of(?: (?:the|all|our|its|a total of|some))* ${N}${words}[ ,]*[(\\[]\\s?${N}\\s?[)\\]]`, 'giu'), [1, 2, 3]],
    [new RegExp(`${N}\\s?/\\s?${N}${words} ?[(\\[]\\s?${N}\\s?[)\\]]`, 'giu'), [1, 2, 3]],
    [new RegExp(`${N}(?: out)? of(?: (?:the|all|our|its|a total of))* ${N}${words}, (?:or|which is|that is|i\\.e\\.|equal to|equivalent to) (?:about |around |roughly |just |over )?${N}`, 'giu'), [1, 2, 3]],
    [new RegExp(`${N}${words} ?[(\\[]\\s?${N}(?: out of | of | ?/ ?)(?:the )?${N}`, 'giu'), [2, 3, 1]],
  ];
  for (const [re, [a, b, p]] of shapes) {
    for (const m of t.matchAll(re)) {
      const A = nums[m[a]], B = nums[m[b]], P = nums[m[p]];
      if (P.unit !== '%' || A.unit === '%' || B.unit === '%' || A.range || B.range || P.range || !B.v || A.v > B.v || A.v < 0) continue;
      if (B.year && !A.year && A.v < 32) continue; // "3 of 2026 (5%)"
      const x = A.v / B.v * 100, wide = times(div(A.scale > 1 || A.dec ? A : exact(A), B.scale > 1 || B.dec ? B : exact(B)) ?? exact({ v: x / 100 }), 100), u = P.hi - P.lo;
      if (agree(wide, P) || near(x, P.v, u) || (P.hedge || A.hedge || B.hedge ? near(x, P.v, Math.max(3 * u, x * 0.06)) : false)) { good(P); continue; }
      // "of" can also mean "of the remaining". Only speak up when the reading is plain.
      const rest = near(100 - x, P.v, u);
      put('ratio', rest ? 'check' : 'wrong', P, x, `${show(A.v, style)} / ${show(B.v, style)}`, [A, B], { hint: rest ? `${show(P.v)}% is the rest, not this part.` : powerOfTen(P.v, x) ? simpleHint(P, { v: x }) : null });
    }
  }
}

function changes(t, nums, put, style, good) {
  const pairs = [...t.matchAll(new RegExp(`\\bfrom (?:about |around |just |over |under |nearly |roughly |approximately |a |an )*${N}((?: (?!to\\b)[\\p{L}\\d'\\u2019-]+| \\([^)]{1,30}\\)| in ${ANY}){0,5}),? to (?:about |around |just |over |under |nearly |roughly |approximately |a |an )*${N}`, 'giu'))].map((m) => ({ m, a: nums[m[1]], b: nums[m[3]] }));
  for (const m of t.matchAll(new RegExp(`\\bto ${N}((?: (?!from\\b)[\\p{L}'\\u2019-]+){0,4}),? from ${N}`, 'giu'))) pairs.push({ m, a: nums[m[3]], b: nums[m[1]] });
  if (pairs.length !== 1) return;
  const { m, a, b } = pairs[0];
  if (a.year && b.year) return;
  if (a.range || b.range || !a.v || (a.unit === '%') !== (b.unit === '%') || (a.unit && b.unit && a.unit !== b.unit)) return;
  if (a.scale !== b.scale && Math.min(a.scale, b.scale) === 1 && !(a.v > 1000 && b.v > 1000)) return; // "from 1.2 to 1.5 million"
  const rest = nums.filter((n) => n !== a && n !== b && (n.unit === '%' || n.unit === 'pp') && !n.range);
  const lead = t.slice(Math.max(0, m.index - 90), m.index), tail = t.slice(m.index + m[0].length, m.index + m[0].length + 90), around = lead + ' ' + tail;
  if (YEARLY.test(t) || (!a.unit && !b.unit && a.dec && b.dec && /\b(?:version|release|upgrad|updat|compil)/i.test(t))) return;
  const up = UP.test(around), down = DOWN.test(around);
  if (!up && !down && !/change|differen|swing|move|doubl|tripl|trebl|quadrupl|halv/i.test(around)) return;
  if (rest.length !== 1) {
    const mult = /\b(doubl|tripl|trebl|quadrupl|halv)(?:ed|ing|es|e)\b/i.exec(around);
    if (!rest.length && mult) {
      const want = { doubl: 2, tripl: 3, trebl: 3, quadrupl: 4, halv: 0.5 }[mult[1].toLowerCase()], real = b.v / a.v;
      if ((real / want < 0.78 || real / want > 1.45) && (real > 1) === (want > 1)) put('multiple', 'check', b, a.v * want, `${show(b.v, style)} / ${show(a.v, style)} = ${show(real, style)}`, [a], { word: mult[0] });
    }
    return;
  }
  const P = rest[0], order = t.indexOf(`\u27e6${nums.indexOf(P)}\u27e7`);
  if (Math.abs(order - m.index) > 130) return;
  const gap = order > m.index ? t.slice(m.index + m[0].length, order) : t.slice(order, m.index);
  if (/\bof\b|\bwhile\b|\bwhereas\b|\bmargin\b|\bshare\b|\bbut\b/i.test(gap)) return;
  // The percentage has to be the change itself, not a third figure in the same sentence.
  const beside = t.slice(Math.max(0, order - 34), order + 34);
  if (gap.replace(/\W+/g, '').length > 3 && !UP.test(beside) && !DOWN.test(beside) && !/change|differen|swing/i.test(beside)) return;
  if (/\band (?:even|then|later|finally)\b/i.test(gap)) return;
  const u = P.hi - P.lo, size = Math.abs(P.v), slack = P.hedge || a.hedge || b.hedge;
  if (a.unit === '%') {
    const points = Math.abs(b.v - a.v), rel = points / Math.abs(a.v) * 100;
    if (P.unit === 'pp') { if (!agree({ ...P, lo: size - u / 2, hi: size + u / 2 }, sub(b.v > a.v ? b : a, b.v > a.v ? a : b)) && !slack) put('change', 'wrong', P, points, `${show(Math.max(a.v, b.v), style)} - ${show(Math.min(a.v, b.v), style)}`, [a, b], {}); return; }
    if (near(rel, size, u)) { good(P); return; }
    if (near(points, size, u)) { put('points', 'check', P, points, `${show(Math.max(a.v, b.v), style)}% - ${show(Math.min(a.v, b.v), style)}%`, [a, b], { rel }); return; }
    if (!slack) put('change', 'check', P, rel, `(${show(b.v, style)} - ${show(a.v, style)}) / ${show(a.v, style)}`, [a, b], {});
    return;
  }
  if (P.unit === 'pp') return;
  const wide = div(sub(b, a), a), x = (b.v - a.v) / a.v * 100;
  if (!wide) return;
  const w = times(wide, 100), W = x < 0 ? { lo: -w.hi, hi: -w.lo, v: -w.v } : w, p = { v: size, lo: size - u / 2, hi: size + u / 2 };
  const ok = agree(W, p) || near(Math.abs(x), size, u) || (slack && near(Math.abs(x), size, Math.max(3 * u, Math.abs(x) * 0.08)));
  if (ok) {
    if (up !== down && ((up && x < 0) || (down && x > 0)) && Math.abs(x) > 1) put('direction', 'check', b, b.v, `${show(a.v, style)} to ${show(b.v, style)}`, [a], { up }); else good(P);
    return;
  }
  if (near(b.v / a.v * 100, size, u) && /\bto\b|\bof\b/.test(gap)) return;
  put('change', 'wrong', P, Math.abs(x), `(${show(b.v, style)} - ${show(a.v, style)}) / ${show(a.v, style)}`, [a, b], { hint: changeHint(a, b, P) ?? simpleHint({ v: size }, { v: Math.abs(x) }) });
}

function equations(t, nums, put, style, good) {
  const word = `(?: ?[\\p{L}\\u00b2\\u00b3/.]{1,14}){0,2}`;
  const re = new RegExp(`${N}${word}((?: ?[x\\u00d7*\\u00b7+\\u00f7/] ?${N}${word}| [-\\u2212\\u2013] ${N}${word}){1,8}) ?(=|\\u2248|equals) ?${N}(?! ?[x\\u00d7*+\\u00f7/])`, 'giu');
  for (const m of t.matchAll(re)) {
    const before = t[m.index - 1];
    if (before && /[+*/\u00d7x=()^-]/.test(t.slice(Math.max(0, m.index - 2), m.index).trim())) continue;
    if (/^ ?[)^\]]/.test(t.slice(m.index + m[0].length)) && !/[(\[]\s?$/.test(t.slice(0, m.index))) continue; // part of something longer
    if (/\\[a-z]+\s*$/i.test(t.slice(Math.max(0, m.index - 12), m.index))) continue; // the middle of a LaTeX formula
    const R = nums[m[m.length - 1]], ops = [...m[2].matchAll(new RegExp(`([x\\u00d7*\\u00b7+\\u00f7/\\u2212\\u2013-]) ?${N}`, 'giu'))];
    const list = [nums[m[1]], ...ops.map((o) => nums[o[2]])];
    if (list.some((n) => n.range && n.v >= 0 && ops.every((o) => !/[-\u2013\u2212]/.test(o[1])))) continue;
    const val = (n) => (n.unit === '%' && R.unit !== '%' ? times(n, 0.01) : n);
    const run = (get) => {
      const terms = [get(list[0])];
      ops.forEach((o, i) => {
        const x = get(list[i + 1]);
        if (/[x\u00d7*\u00b7]/i.test(o[1])) terms.push(mul(terms.pop(), x));
        else if (/[\u00f7/]/.test(o[1])) terms.push(div(terms.pop(), x) ?? { v: NaN, lo: NaN, hi: NaN });
        else terms.push(/\+/.test(o[1]) ? x : neg(x));
      });
      return add(terms);
    };
    const x = run((n) => exact(val(n)));
    if (!Number.isFinite(x.v)) continue;
    const pct = R.unit === '%' && !list.some((n) => n.unit === '%');
    const want = pct ? { v: x.v * 100, lo: x.lo * 100, hi: x.hi * 100 } : x, u = R.hi - R.lo;
    const wide = run((n) => { const y = val(n); return n.whole ? exact(y) : y; }), W = pct ? times(wide, 100) : wide;
    if (agree(want, R) || agree(W, R) || near(want.v, R.v, u) && (R.dec > 0 || list.some((n) => n.dec))) { good(R); continue; }
    if (/\u2248/.test(m[0]) && Math.abs(want.v - R.v) < Math.abs(want.v) * 0.05) continue;
    // 995 MB / 1.9 GB, or 38.7 GFLOPs: the units do the converting
    const units = [...m[0].matchAll(/\u27e7 ?([\p{L}\u00b2\u00b3]+)/gu)].map((u) => u[1].toLowerCase()).filter((u) => !/^x$/.test(u)), tail = /^ ?\p{L}+/u.exec(t.slice(m.index + m[0].length))?.[0].trim() ?? '';
    if (new Set(units).size > 1 || /^[GMTk]?(?:i?B|bytes?|FLOP|FLOPs|W|Wh|Hz|bit|bps|m|g)$/i.test(tail) && Math.abs(Math.log10(Math.abs(R.v / want.v))) > 0.9) continue;
    if (list.some((n) => n.scale !== 1) !== (R.scale !== 1) && powerOfTen(R.v, want.v)) continue;
    let i = 0;
    const text = t.slice(m.index, m.index + m[0].length).replace(/ ?(=|\u2248|equals) ?\u27e6\d+\u27e7$/, '').replace(/\u27e6(\d+)\u27e7/g, () => list[i++].raw);
    put('equation', 'wrong', R, want.v, text, list, { hint: simpleHint(R, want) });
  }
  for (const m of t.matchAll(new RegExp(`${N} of (?:the )?${N}${word} ?(?:=|equals|comes to|works out (?:at|to)|amounts to) ?${N}`, 'giu'))) {
    const [P, B, R] = [nums[m[1]], nums[m[2]], nums[m[3]]];
    if (P.unit !== '%' || B.unit === '%' || R.unit === '%') continue;
    const x = P.v / 100 * B.v, wide = times(mul(P, B), 0.01);
    if (near(x, R.v, R.hi - R.lo) || (P.dec && agree(wide, R)) || (B.scale > 1 && agree(wide, R))) { good(R); continue; }
    put('equation', 'wrong', R, x, `${P.raw} of ${B.raw}`, [P, B], { hint: simpleHint(R, { v: x }) });
  }
}

/** "120 staff (70 in Dubai and 45 in Kochi)" and "60% paid, 30% organic and 15% email". */
function splits(t, nums, put, style) {
  for (const m of t.matchAll(new RegExp(`${N}((?: [\\p{L}'\\u2019-]+){1,4}) ?\\((${N}(?: [\\p{L}'\\u2019-]+){1,4}(?:(?:, (?:and )?| and | plus |; )${N}(?: [\\p{L}'\\u2019-]+){1,4})+)\\)`, 'giu'))) {
    const T = nums[m[1]], list = [...m[3].matchAll(new RegExp(N, 'g'))].map((x) => nums[x[1]]);
    if (list.length < 2 || T.year || T.range || [T, ...list].some((n) => !n.whole || n.unit !== T.unit || n.range || n.year) || /including|incl|such as|e\.g|of which|mainly|plus|up to/i.test(m[0])) continue;
    const s = list.reduce((n, x) => n + x.v, 0);
    if (s === T.v || s < T.v * 0.8 || s > T.v * 1.25 || T.hedge) continue;
    put('split', 'check', T, s, list.map((n) => show(n.v, style)).join(' + '), list, {});
  }
  const word = `(?: (?!of\\b|from|to\\b|by\\b|than)[\\p{L}'\\u2019&-]+){1,4}`;
  for (const m of t.matchAll(new RegExp(`(?:${N}${word}(?:, (?:and )?| and |; )){2,}(?:and )?${N}${word}`, 'giu'))) {
    const list = [...m[0].matchAll(new RegExp(N, 'g'))].map((x) => nums[x[1]]);
    if (list.length < 3 || list.some((n) => n.unit !== '%' || n.range || n.hedge || n.v < 0) || UP.test(m[0]) || DOWN.test(m[0])) continue;
    const s = add(list);
    if (s.v < 90 || s.v > 112 || (s.lo <= 100 && s.hi >= 100)) continue;
    put('hundred', 'check', list[list.length - 1], 100, list.map((n) => show(n.v, style)).join(' + '), list, { whole: true, stated: s });
  }
}
