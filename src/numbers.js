// Reads numbers the way people write them, and remembers how precisely each one was written.
// "1.2 million" stands for anything from 1.15 to 1.25 million, so 1,180,000 does not contradict it.

const SCALES = {
  k: 1e3, thousand: 1e3, thousands: 1e3, mn: 1e6, mio: 1e6, mln: 1e6, million: 1e6, millions: 1e6, millionen: 1e6, millones: 1e6, milioni: 1e6,
  bn: 1e9, bln: 1e9, billion: 1e9, billions: 1e9, mrd: 1e9, milliarden: 1e9, tn: 1e12, trillion: 1e12, lakh: 1e5, lakhs: 1e5, lac: 1e5, crore: 1e7, crores: 1e7, cr: 1e7,
};
const ISO = 'AED|USD|EUR|GBP|INR|SAR|QAR|KWD|BHD|OMR|EGP|JPY|CNY|RMB|CHF|CAD|AUD|NZD|SGD|HKD|ZAR|NGN|KES|PKR|BDT|LKR|PHP|IDR|MYR|THB|VND|KRW|TWD|BRL|MXN|ARS|CLP|COP|SEK|NOK|DKK|PLN|CZK|HUF|RON|TRY|ILS|RUB|UAH|JOD|MAD|TND';
const CUR = `(?:US\\$|A\\$|C\\$|R\\$|S\\$|NT\\$|HK\\$|RM|Rs\\.?|Dhs?\\.?|kr\\.?|zł|د\\.إ|ر\\.س|[$€£¥₹₽₩₺₪₫฿₱₦₴₨﷼]|\\b(?:${ISO})\\b)`;
const SPACE = '[ \\u00a0\\u202f\\u2009]';
const BODY = [
  "\\d{1,3}(?:['\\u2019]\\d{3})+(?:[.,]\\d+)?",
  '\\d{1,3}(?:[\\u00a0\\u202f\\u2009]\\d{3})+(?:[.,]\\d+)?',
  '\\d{1,2}(?:,\\d{2})+,\\d{3}(?:\\.\\d+)?',
  '\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?(?!\\d)',
  '\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?(?!\\d)',
  '\\d+(?:[.,]\\d+)?',
  '[.]\\d+',
];
const PLAIN_SPACE = '\\d{1,3}(?: \\d{3})+(?:[.,]\\d+)?(?!\\d)';
const SCALE = `(?:${Object.keys(SCALES).sort((a, b) => b.length - a.length).join('|')})`;
const PERCENT = `(?:%|\\uff05|\\u066a|per ?cent(?!age)|pct\\b)`;
const POINTS = '(?:percentage points?|pp\\b|p\\.p\\.|pts?\\b|points\\b)';

/** Same length out as in, so positions stay valid. */
export const western = (s) => s.replace(/[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f\uff10-\uff19\u066b\u066c\uff0c\uff0e]/g, (c) => {
  const n = c.charCodeAt(0);
  if (n === 0x66b || n === 0xff0e) return '.';
  if (n === 0x66c || n === 0xff0c) return ',';
  return String(n >= 0xff10 ? n - 0xff10 : n >= 0x966 ? n - 0x966 : n >= 0x6f0 ? n - 0x6f0 : n - 0x660);
});

const count = (s, re) => (s.match(re) ?? []).length;
/** Does this text write one and a half as 1.5 or as 1,5? */
export function styleOf(text, fallback) {
  const s = western(text);
  // 4.784, 20.525 and 13.650 with never a 4.78 or a 4.7: those dots mark thousands
  const three = count(s, /(?<![\d.,])[1-9]\d{0,2}\.\d{3}(?![\d.,])/g), other = count(s, /(?<![\d.,])\d+\.(?:\d{1,2}|\d{4,})(?![\d.])/g) + count(s, /(?<![\d.,])0\.\d/g) + count(s, /\d,\d{3}(?!\d)/g);
  const comma = (three >= 2 && !other ? three : 0) + 3 * count(s, /\d\.\d{3},\d/g) + 3 * count(s, /(?<![\d.,])\d{1,3}(?:\.\d{3}){2,}(?![\d.,])/g) + 2 * count(s, /\d[ \u00a0\u202f]\d{3},\d/g) + count(s, /(?<![\d.,])\d+,\d{1,2}(?![\d,]|\.\d)/g);
  const point = 3 * count(s, /\d,\d{3}\.\d/g) + 3 * count(s, /(?<![\d.,])\d{1,3}(?:,\d{3}){2,}(?![\d,])/g) + count(s, /(?<![\d.,])\d+\.\d{1,2}(?![\d.]|,\d)/g);
  const spaced = count(s, /(?<![\d.,])\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?![\d])/g);
  if (!comma && !point && fallback) return { ...fallback, spaced: spaced > 1 || fallback.spaced };
  return { decimal: comma > point ? ',' : '.', spaced: spaced > 1 };
}

function decode(raw, style) {
  let s = raw.replace(/[ \u00a0\u202f\u2009'\u2019]/g, '');
  const dots = count(s, /\./g), commas = count(s, /,/g);
  let dec = null;
  if (dots && commas) dec = s.lastIndexOf('.') > s.lastIndexOf(',') ? '.' : ',';
  else if (dots + commas === 1) {
    const sep = dots ? '.' : ',', [a, b] = s.split(sep);
    // 1,234 and 1.234 can both mean two things. The rest of the document decides.
    dec = b.length === 3 && a.length <= 3 && a !== '' && !/^0/.test(a) ? (sep === style.decimal ? sep : null) : sep;
  }
  if (dec) { const i = s.lastIndexOf(dec); s = `${s.slice(0, i).replace(/[.,]/g, '')}.${s.slice(i + 1)}`; } else s = s.replace(/[.,]/g, '');
  return { n: +s, dec: dec ? s.length - s.indexOf('.') - 1 : 0 };
}

const make = (n, dec, scale, extra) => {
  const half = (10 ** -dec * scale) / 2, v = n * scale;
  return { v, dec, scale, lo: v - half, hi: v + half, ...extra };
};

const cache = new Map();
const finder = (spaced) => {
  if (!cache.has(spaced)) {
    const body = (spaced ? [PLAIN_SPACE, ...BODY] : BODY).join('|');
    cache.set(spaced, new RegExp(
      `(?<![\\p{L}\\d_#@\\\\])(?<!(?:^|\\D)/)(?<!\\d[.,:])(?:(?<sign1>[-\\u2212\\u2013+])(?=${SPACE}?(?:${CUR}|[\\d.])))?${SPACE}?(?<cur1>${CUR})?${SPACE}?(?<sign2>[-\\u2212](?=\\d))?(?<num>${body})`
      + `(?:${SPACE}?(?<scale>${SCALE})(?![\\p{L}\\d])|(?<short>[KMB])(?![\\p{L}\\d]))?(?:${SPACE}?-?(?:(?<pct>${PERCENT})|(?<pp>${POINTS}))|${SPACE}?(?<cur2>${CUR}))?`, 'giu'));
  }
  return cache.get(spaced);
};

/** Every number in a piece of running text, with its place in it. Leaves out dates, times, versions, ranges and codes. */
export function findNumbers(text, style = { decimal: '.' }) {
  const s = western(text), out = [];
  for (const m of s.matchAll(finder(!!style.spaced))) {
    const g = m.groups, end = m.index + m[0].length;
    let start = m.index + (m[0].length - m[0].trimStart().length);
    const after = s.slice(end, end + 12), before = s.slice(Math.max(0, start - 12), start);
    if (/^\p{L}/u.test(after) && !g.pct && !g.scale && !g.short && !g.cur2) { if (!/^(?:x|h|hrs?|kg|g|km|m|cm|mm|ml|l|d|min|s|sqm|sqft)\b/i.test(after)) continue; }
    if (/^[.:/]\d/.test(after) && !/^\/\d{1,6}(?![\d/])/.test(after)) continue; // versions, times, 12/03/2026
    if (/\d:$/.test(before) || (/\d\/$/.test(before) && (/^\/\d/.test(after) || /\d\/\d+\/$/.test(before))) || /\d-\d{1,2}-$|\p{L}-$/u.test(before)) continue;
    if (/^-\d/.test(after) || /^-\p{L}/u.test(after)) continue; // 2026-01-02, 24-hour
    const sign = g.sign1 ?? g.sign2;
    // "10-20" and "2019–2021": the dash is a range, not a minus
    const range = (sign && /\d\s?$/.test(before)) || /\d\s?[-\u2013\u2014]\s?[$\u20ac\u00a3]?$/.test(before) || /^\s?[\u2013\u2014-]\s?[$€£]?\d/.test(after);
    const { n, dec } = decode(g.num, style);
    if (!Number.isFinite(n)) continue;
    const scale = g.scale ? SCALES[g.scale.toLowerCase()] : g.short ? { K: 1e3, M: 1e6, B: 1e9 }[g.short.toUpperCase()] : 1;
    if (g.short && g.short !== g.short.toUpperCase() && g.short !== 'k') continue;
    const cur = g.cur1 ?? g.cur2 ?? null, neg = /[-\u2212\u2013]/.test(sign ?? '') && !range;
    const x = make(neg ? -n : n, dec, scale, { unit: g.pct ? '%' : g.pp ? 'pp' : cur, raw: text.slice(start, end), start, end, num: g.num, range });
    x.year = !x.unit && scale === 1 && dec === 0 && /^(19|20)\d\d$/.test(g.num);
    x.whole = scale === 1 && dec === 0;
    out.push(x);
  }
  return out;
}

const WHOLE_CELL = (() => {
  const body = [PLAIN_SPACE, ...BODY].join('|');
  return new RegExp(`^(?<open>\\()?${SPACE}?(?<sign1>[-\\u2212\\u2013+])?${SPACE}?(?<cur1>${CUR})?${SPACE}?(?<open2>\\()?(?<sign2>[-\\u2212\\u2013+])?${SPACE}?(?<num>${body})${SPACE}?(?:(?<scale>${SCALE}|[KMB])(?!\\p{L}))?${SPACE}?`
    + `(?<unit>%|\\uff05|\\u066a|pp|${CUR})?${SPACE}?(?<close>\\))?(?<unit2>%)?(?<trail>-)?${SPACE}?(?<word>\\p{L}[\\p{L}.\\u00b2\\u00b3]{0,11})?${SPACE}?(?<foot>[*\\u2020\\u2021\\u00a7\\u00b9\\u00b2\\u00b3]{1,3})?(?<extra>${SPACE}?\\([^()]{1,14}\\))?$`, 'iu');
})();
const NOTHING = /^(?:[-\u2013\u2014\u2212.]+|nil|n\/?a|tbc|tbd|none|free|included)?$/i;

/** A table cell that holds one number and nothing else worth reading. Null when it holds words, a date or a range. */
export function cellNumber(text, style = { decimal: '.' }) {
  const t = western(text).trim().replace(/(\d) ([.,]\d)/g, '$1$2');
  if (!t || t.length > 40 || !/\d/.test(t)) return null;
  const m = WHOLE_CELL.exec(t);
  if (!m) return null;
  const g = m.groups;
  if (g.extra && g.close) return null;
  if (/^(st|nd|rd|th|am|pm|jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december|q[1-4])\.?$/i.test(g.word ?? '')) return null;
  if (/^[mb]$/.test(g.scale ?? '')) { g.word ??= g.scale; g.scale = undefined; } // 5 m is five metres, 5M is five million
  const { n, dec } = decode(g.num, style);
  if (!Number.isFinite(n)) return null;
  const minus = /[-\u2212\u2013]/, neg = minus.test(g.sign1 ?? '') || minus.test(g.sign2 ?? '') || !!g.trail || ((g.open || g.open2) && g.close);
  const sc = g.scale ? SCALES[g.scale.toLowerCase()] ?? { k: 1e3, m: 1e6, b: 1e9 }[g.scale.toLowerCase()] : 1;
  const pct = /^[%\uff05\u066a]$/.test(g.unit ?? '') || g.unit2;
  const x = make(neg ? -n : n, dec, sc, { unit: pct ? '%' : g.unit?.toLowerCase() === 'pp' ? 'pp' : g.cur1 ?? g.unit ?? null, raw: text.trim(), num: g.num, word: g.word ?? null, sup: !!g.foot });
  x.year = !x.unit && sc === 1 && dec === 0 && !g.word && /^(19|20)\d\d$/.test(g.num);
  x.whole = sc === 1 && dec === 0;
  return x;
}
export const isNothing = (text) => NOTHING.test(text.trim());

const group = (int, like, sep) => {
  if (/\d,\d{2},\d{3}/.test(like)) return int.replace(/(\d)(?=(\d\d)+\d$)/g, '$1,');
  return int.replace(/\B(?=(\d{3})+$)/g, sep);
};
/** Write a value in the same clothes as an existing one: same separators, decimals, currency and unit. */
export function writeLike(v, like, style = { decimal: '.' }) {
  const num = like.num ?? '', seps = num.match(/[ \u00a0\u202f\u2009'\u2019.,]/g) ?? [];
  const decimal = like.dec ? seps[seps.length - 1] ?? style.decimal : style.decimal;
  const thousands = seps.length > (like.dec ? 1 : 0) ? seps[0] : null;
  const sc = like.scale ?? 1;
  let dec = like.dec ?? 0;
  const scaled = Math.abs(v) / sc;
  while (dec < 2 && Math.abs(scaled - +scaled.toFixed(dec)) > 1e-7 * Math.max(1, scaled) && (sc !== 1 || like.unit !== '%')) dec++;
  const [i, f] = scaled.toFixed(dec).split('.');
  const sep = thousands ?? (i.length > (num.replace(/\D/g, '').length > 3 ? 99 : 3) ? (decimal === ',' ? '.' : ',') : '');
  const digits = group(i, num, sep) + (f ? (decimal === ',' ? ',' : '.') + f : '');
  const raw = like.raw ?? num, w = western(raw), at = w.indexOf(num);
  if (at < 0) return (v < 0 ? '-' : '') + digits;
  let head = raw.slice(0, at), tail = raw.slice(at + num.length);
  const wasNeg = (like.v ?? 0) < 0, neg = v < 0;
  if (wasNeg && !neg) { head = head.replace(/[-\u2212\u2013(]/, ''); tail = tail.replace(/[-)]/, ''); }
  if (!wasNeg && neg) head = `-${head}`;
  return (head + digits + tail.replace(/[*\u2020\u2021\u00a7]+$/, '').replace(/\s?\([^()]*\)$/, wasNeg ? '$&' : '')).trim();
}

/** Plain number for showing arithmetic. */
export const show = (x, style = { decimal: '.' }) => {
  if (typeof x === 'object') return (x.raw ?? String(x.v)).replace(/[*\u2020\u2021\u00a7]+$/, '').trim();
  const a = Math.abs(x), dec = Number.isInteger(+a.toFixed(6)) ? 0 : a < 1 ? 4 : a < 100 ? 2 : a < 1e4 ? 2 : 2;
  const [i, f] = a.toFixed(dec).split('.'), eu = style.decimal === ',';
  const tail = f ? f.replace(/0+$/, '') : '';
  return `${x < 0 ? '-' : ''}${i.replace(/\B(?=(\d{3})+$)/g, eu ? '.' : ',')}${tail ? (eu ? ',' : '.') + tail : ''}`;
};

// Ranges. Every value is a small span, and so is every result.
const EPS = 1e-9;
export const add = (xs) => { let lo = 0, hi = 0, v = 0; for (const x of xs) { lo += x.lo; hi += x.hi; v += x.v; } return { lo, hi, v }; };
export const neg = (x) => ({ lo: -x.hi, hi: -x.lo, v: -x.v });
export const sub = (a, b) => add([a, neg(b)]);
export const mul = (a, b) => { const p = [a.lo * b.lo, a.lo * b.hi, a.hi * b.lo, a.hi * b.hi]; return { lo: Math.min(...p), hi: Math.max(...p), v: a.v * b.v }; };
export const div = (a, b) => { if (b.lo <= 0 && b.hi >= 0) return null; const p = [a.lo / b.lo, a.lo / b.hi, a.hi / b.lo, a.hi / b.hi]; return { lo: Math.min(...p), hi: Math.max(...p), v: a.v / b.v }; };
export const times = (a, k) => (k < 0 ? { lo: a.hi * k, hi: a.lo * k, v: a.v * k } : { lo: a.lo * k, hi: a.hi * k, v: a.v * k });
export const agree = (a, b) => { const e = EPS * Math.max(1, Math.abs(a.v), Math.abs(b.v)); return a.lo <= b.hi + e && b.lo <= a.hi + e; };
export const same = (a, b) => Math.abs(a.v - b.v) <= 1e-7 * Math.max(1, Math.abs(a.v), Math.abs(b.v));
