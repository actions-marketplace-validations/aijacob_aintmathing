// "Friday, 26 December 2026" is a Saturday. Month and weekday names come from the language data built into Node and every browser.
import { western } from './numbers.js';

const LANGS = ['en', 'de', 'fr', 'es', 'pt', 'it', 'nl', 'sv', 'da', 'nb', 'fi', 'pl', 'cs', 'sk', 'hr', 'sl', 'bg', 'hu', 'ro', 'tr', 'id', 'fil', 'el', 'ru', 'uk', 'ar', 'he', 'hi', 'bn', 'ta', 'te', 'ml'];
const DAY = 864e5;
export const utc = (y, m, d) => { const t = new Date(Date.UTC(2000, m, d)); t.setUTCFullYear(y, m, d); return t; };
export const daysIn = (y, m) => utc(y, m + 1, 0).getUTCDate();

let book;
function names() {
  if (book) return book;
  const months = new Map(), days = new Map(), langOf = new Map(), clash = new Set();
  const put = (map, k, v, lang) => {
    k = k.toLowerCase().normalize('NFC').replace(/\.$/, '');
    if (k.length < 2) return;
    if (map.has(k) && map.get(k) !== v) { if (langOf.get(k) !== 'en') clash.add(k); return; }
    map.set(k, v); if (!langOf.has(k)) langOf.set(k, lang);
  };
  for (const lang of LANGS) {
    let a, b, c;
    try {
      const o = { calendar: 'gregory', timeZone: 'UTC' };
      a = new Intl.DateTimeFormat(lang, { ...o, day: 'numeric', month: 'long', year: 'numeric' }); b = new Intl.DateTimeFormat(lang, { ...o, month: 'long' }); c = new Intl.DateTimeFormat(lang, { ...o, weekday: 'long' });
    } catch { continue; }
    if (!a.resolvedOptions().locale.startsWith(lang)) continue;
    for (let m = 0; m < 12; m++) { const d = utc(2026, m, 15); put(months, a.formatToParts(d).find((p) => p.type === 'month')?.value ?? '', m, lang); put(months, b.format(d), m, lang); }
    for (let w = 0; w < 7; w++) put(days, c.format(utc(2026, 2, 1 + w)), w, lang); // 1 March 2026 is a Sunday
  }
  ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].forEach((k, i) => { months.set(k, i); langOf.set(k, 'en'); }); months.set('sept', 8);
  [['sun'], ['mon'], ['tue', 'tues'], ['wed', 'weds'], ['thu', 'thur', 'thurs'], ['fri'], ['sat']].forEach((ks, i) => ks.forEach((k) => { days.set(k, i); langOf.set(k, 'en'); }));
  for (const k of clash) { months.delete(k); days.delete(k); }
  const esc = (map) => [...map.keys()].sort((x, y) => y.length - x.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const D = '(\\d{1,2})(?:st|nd|rd|th|er|\\.|\u00ba|\u00aa)?', M = `(${esc(months)})\\.?`, W = `(${esc(days)})`, Y = '((?:19|20)\\d\\d)', of = "(?: de | of | d'| di | ta' | )", sep = '(?:,? | de | del |, )', L = '(?<![\\p{L}\\p{M}\\d])', R = '(?![\\p{L}\\p{M}\\d])';
  const wsep = "(?:,? (?:the |den |le |el |il |a |i |on |dem )?|\\.,? |, )";
  book = {
    months, days, langOf,
    shapes: [
      { re: new RegExp(`${L}${W}${wsep}${D}${of}${M}(?:${sep}${Y})?${R}`, 'giu'), w: 1, d: 2, m: 3, y: 4 },
      { re: new RegExp(`${L}${W}${wsep}${M} ${D}(?:,? ${Y})?${R}`, 'giu'), w: 1, m: 2, d: 3, y: 4 },
      { re: new RegExp(`${L}${D}${of}${M}${sep}${Y},? ?[(\\[]?${W}${R}`, 'giu'), d: 1, m: 2, y: 3, w: 4, late: true },
      { re: new RegExp(`${L}${M} ${D},? ${Y},? ?[(\\[]${W}${R}`, 'giu'), m: 1, d: 2, y: 3, w: 4 },
    ],
    iso: [new RegExp(`${L}${W},? ${Y}-(\\d\\d)-(\\d\\d)${R}`, 'giu'), new RegExp(`${L}${Y}-(\\d\\d)-(\\d\\d),? ?[(\\[]?${W}${R}`, 'giu')],
    slash: [new RegExp(`${L}${W},? (?:the |den )?(\\d{1,2})[./](\\d{1,2})[./]${Y}${R}`, 'giu'), new RegExp(`${L}(\\d{1,2})[./](\\d{1,2})[./]${Y} ?[(\\[]${W}${R}`, 'giu')],
    alone: [{ re: new RegExp(`${L}${D}${of}${M}${sep}${Y}${R}`, 'giu'), d: 1, m: 2, y: 3 }, { re: new RegExp(`${L}${M} ${D},? ${Y}${R}`, 'giu'), m: 1, d: 2, y: 3 }],
    span: new RegExp(`${L}${D}(?: ${M})?(?: ${Y})?(?: ?[\u2013\u2014-] ?| to | until | through )${D} ${M},?(?: ${Y})?,? ?(?:[(\\[]|, |for |= ?)(?:a total of )?(\\d{1,3})[ -](days?|nights?|weeks?)${R}`, 'giu'),
  };
  return book;
}
const key = (s) => s.toLowerCase().normalize('NFC').replace(/\.$/, '');
const CJK = '\u65e5\u6708\u706b\u6c34\u6728\u91d1\u571f', KO = '\uc77c\uc6d4\ud654\uc218\ubaa9\uae08\ud1a0', ZH = '\u65e5\u4e00\u4e8c\u4e09\u56db\u4e94\u516d';

const nameOf = (w, lang, like) => {
  let s = new Intl.DateTimeFormat(lang, { weekday: like.length <= 5 && lang === 'en' && !/day$/i.test(like) ? 'short' : 'long', timeZone: 'UTC' }).format(utc(2026, 2, 1 + w));
  if (/^\p{Lu}/u.test(like)) s = s[0].toUpperCase() + s.slice(1);
  return like === like.toUpperCase() && /\p{Lu}/u.test(like) ? s.toUpperCase() : s;
};
const pretty = (y, m, d) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(utc(y, m, d));

/** Years the document talks about, for dates that leave theirs out. */
export const yearsIn = (text) => new Set((western(text).match(/(?<![\d.,])20\d\d(?![\d,]|\.\d)/g) ?? []).map(Number).filter((y) => y < 2100));

export function checkDates(text, where = {}, docYears = new Set(), ok = []) {
  const t = western(text);
  if (!/\d/.test(t) || !/\p{L}/u.test(t)) return [];
  const b = names(), out = [], taken = [];
  const clear = (s, e) => !taken.some((x) => s < x[1] && e > x[0]);
  const weekday = (m, said, y, mo, d, lang) => {
    const i = m.index + m[0].toLowerCase().lastIndexOf(said.toLowerCase()), first = m[0].toLowerCase().indexOf(said.toLowerCase()), s = first === 0 ? m.index : i;
    taken.push([m.index, m.index + m[0].length]);
    const w = b.days.get(key(said)) ?? -1;
    if (mo > 11 || mo < 0) return;
    if (y && d > daysIn(y, mo)) { out.push({ id: 'no-such-date', level: 'wrong', ...where, s: m.index, e: m.index + m[0].length, says: m[0], want: null, last: daysIn(y, mo), when: pretty(y, mo, 1).slice(2) }); return; }
    if (y) {
      const real = utc(y, mo, d).getUTCDay();
      if (real !== w) out.push({ id: 'weekday', level: 'wrong', ...where, s, e: s + said.length, says: said, want: nameOf(real, lang, said), date: pretty(y, mo, d) }); else ok.push({ s, e: s + said.length });
      return;
    }
    if (d > daysIn(2028, mo) || !docYears.size) return;
    const list = new Set([...docYears].flatMap((v) => [v, v + 1])), latest = Math.max(...docYears);
    if ([...list].some((v) => d <= daysIn(v, mo) && utc(v, mo, d).getUTCDay() === w) || list.size > 4) return;
    const real = utc(latest, mo, d).getUTCDay();
    out.push({ id: 'weekday', level: 'check', ...where, s, e: s + said.length, says: said, want: nameOf(real, lang, said), date: pretty(latest, mo, d), guess: true });
  };
  for (const x of b.shapes) {
    for (const m of t.matchAll(x.re)) {
      if (!clear(m.index, m.index + m[0].length)) continue;
      const said = m[x.w], k = key(said), lang = b.langOf.get(k) ?? 'en';
      if (lang === 'en' && /^(sun|sat|mon|wed|fri)$/i.test(said) && !/^\p{Lu}/u.test(said)) continue;
      if (x.late && !/[(\[,]\s?$/.test(m[0].slice(0, m[0].toLowerCase().lastIndexOf(said.toLowerCase())))) continue;
      weekday(m, said, m[x.y] ? +m[x.y] : null, b.months.get(key(m[x.m])), +m[x.d], lang);
    }
  }
  for (const [i, re] of b.iso.entries()) for (const m of t.matchAll(re)) if (clear(m.index, m.index + m[0].length)) { const [w, y, mo, d] = i ? [m[4], m[1], m[2], m[3]] : [m[1], m[2], m[3], m[4]]; weekday(m, w, +y, +mo - 1, +d, b.langOf.get(key(w)) ?? 'en'); }
  for (const [i, re] of b.slash.entries()) for (const m of t.matchAll(re)) {
    if (!clear(m.index, m.index + m[0].length)) continue;
    const [w, p, q, y] = i ? [m[4], +m[1], +m[2], +m[3]] : [m[1], +m[2], +m[3], +m[4]], want = b.days.get(key(w)), reads = [];
    if (q >= 1 && q <= 12 && p >= 1 && p <= daysIn(y, q - 1)) reads.push([q - 1, p]);
    if (p >= 1 && p <= 12 && q >= 1 && q <= daysIn(y, p - 1) && p !== q) reads.push([p - 1, q]);
    if (!reads.length || reads.some(([mo, d]) => utc(y, mo, d).getUTCDay() === want)) continue;
    weekday(m, w, y, ...reads[0], b.langOf.get(key(w)) ?? 'en');
  }
  for (const [set, re] of [[CJK, /((?:19|20)\d\d)\s?\u5e74\s?(\d{1,2})\s?\u6708\s?(\d{1,2})\s?\u65e5\s?[(\uff08]([\u65e5\u6708\u706b\u6c34\u6728\u91d1\u571f])/g], [ZH, /((?:19|20)\d\d)\s?\u5e74\s?(\d{1,2})\s?\u6708\s?(\d{1,2})\s?\u65e5\s?[(\uff08]?(?:\u661f\u671f|\u5468)([\u65e5\u4e00\u4e8c\u4e09\u56db\u4e94\u516d])/g], [KO, /((?:19|20)\d\d)\ub144\s?(\d{1,2})\uc6d4\s?(\d{1,2})\uc77c\s?[(\uff08]?([\uc77c\uc6d4\ud654\uc218\ubaa9\uae08\ud1a0])(?=\uc694\uc77c|[)\uff09])/g]]) {
    for (const m of t.matchAll(re)) {
      const [y, mo, d] = [+m[1], +m[2] - 1, +m[3]];
      if (mo > 11 || d > daysIn(y, mo)) continue;
      const real = utc(y, mo, d).getUTCDay(), s = m.index + m[0].length - 1;
      if (set[real] !== m[4]) out.push({ id: 'weekday', level: 'wrong', ...where, s, e: s + 1, says: m[4], want: set[real], date: pretty(y, mo, d) });
    }
  }
  for (const x of b.alone) for (const m of t.matchAll(x.re)) {
    if (!clear(m.index, m.index + m[0].length)) continue;
    const y = +m[x.y], mo = b.months.get(key(m[x.m])), d = +m[x.d];
    if (mo === undefined || d <= daysIn(y, mo) || d > 31 || d === 0) continue;
    taken.push([m.index, m.index + m[0].length]);
    out.push({ id: 'no-such-date', level: 'wrong', ...where, s: m.index, e: m.index + m[0].length, says: text.slice(m.index, m.index + m[0].length), want: null, last: daysIn(y, mo), when: pretty(y, mo, 1).slice(2) });
  }
  for (const m of t.matchAll(b.span)) {
    const m2 = b.months.get(key(m[5])), y2 = m[6] ? +m[6] : m[3] ? +m[3] : null, m1 = m[2] ? b.months.get(key(m[2])) : m2;
    if (m1 === undefined || m2 === undefined) continue;
    const y = y2 ?? 2026, y1 = m[3] ? +m[3] : m1 > m2 ? y - 1 : y;
    if (!y2 && (m1 < 2) !== (m2 < 2)) continue; // February without a year
    const n = (utc(y, m2, +m[4]) - utc(y1, m1, +m[1])) / DAY, said = +m[7], unit = m[8].toLowerCase();
    if (n <= 0) continue;
    const ok = /night/.test(unit) ? said === n : /week/.test(unit) ? Math.abs(said - n / 7) < 0.6 : said === n || said === n + 1 || said === workdays(y1, m1, +m[1], n);
    if (ok) continue;
    const s = m.index + m[0].lastIndexOf(m[7]);
    const want = /night/.test(unit) ? n : /week/.test(unit) ? Math.round(n / 7 * 10) / 10 : n + 1;
    out.push({ id: 'length', level: 'wrong', ...where, s, e: s + m[7].length, says: `${m[7]} ${m[8]}`, want: String(want), unit: m[8], range: m[0].slice(0, m[0].lastIndexOf(m[7])).replace(/[(\[,=\s]+$/, '').replace(/ (?:for|a total of)$/, '') });
  }
  return out;
}
function workdays(y, m, d, n) { let k = 0; for (let i = 0; i <= n; i++) { const w = new Date(utc(y, m, d).getTime() + i * DAY).getUTCDay(); if (w && w !== 6) k++; } return k; }
