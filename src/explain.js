// Turns a raw finding into words a person can act on.
import { show } from './numbers.js';

export const CHECKS = {
  total: 'Totals and subtotals', line: 'Quantity x price', sum: 'Columns that add up', tax: 'Tax and discounts', share: 'Shares of a total', hundred: 'Shares that should reach 100%', change: 'Growth and change', points: 'Percent or percentage points',
  direction: 'Up or down', multiple: 'Doubled, tripled, halved', average: 'Averages', ratio: 'x of y (z%)', equation: 'Written-out sums', split: 'Parts of a group', count: 'Counted lists', conflict: 'Text against table',
  weekday: 'Weekdays', 'no-such-date': 'Dates that do not exist', length: 'Length of a date range', range: 'SUM that misses rows', 'as-text': 'Numbers stored as text',
};

const pct = (v, dec = 1) => `${show(+v.toFixed(dec))}%`;
export function explain(f, blocks) {
  const says = f.whole ? show(+f.stated.v.toFixed(2)) + '%' : f.says ?? (f.stated ? (f.stated.raw ?? show(f.stated.v, f.style)).replace(/[*\u2020\u2021\u00a7]+$/, '').replace(/(\d) ([.,]\d)/g, '$1$2').trim() : '');
  const fine = ['change', 'ratio'].includes(f.id) && f.stated.dec === 0 && f.stated.unit === '%' && Math.abs(f.expected - Math.round(f.expected)) > 0.05;
  const want = fine ? pct(f.expected) : f.want ?? null, name = (f.subject ?? '').replace(/\s+/g, ' ').replace(/[:\s]+$/, ''), label = name.length > 60 ? `${name.slice(0, 59)}\u2026` : name;
  let title, math = f.math ?? '', hint = f.hint ?? null;
  switch (f.many ? 'many' : f.id) {
    case 'many': title = `${f.many} sums in this table are off by the last digit`; math = `For example ${f.math} = ${want}, written as ${says}`; hint = 'That is normal when the parts were rounded before they were added.'; break;
    case 'total': title = f.rounding ? `${label || 'The total'} says ${says}, the parts come to ${want}` : `${label || 'The total'} should be ${want}, not ${says}`; math = `${f.math} = ${want}`; break;
    case 'line': title = `${label} should be ${want}, not ${says}`; math = `${f.math} = ${want}`; hint ??= `The other ${f.support > 1 ? `${f.support} rows follow` : 'row follows'} quantity x price.`; break;
    case 'sum': if (f.rounding) hint = 'That is normal when the parts were rounded before they were added.'; title = `${label} should be ${want}, not ${says}`; math = `${f.math} = ${want}`; hint ??= `That is how the other ${f.support} rows work.`; break;
    case 'tax': title = `${label} should be ${want}, not ${says}`; math = `${f.math} = ${want}`; break;
    case 'share': title = `${label} is ${want}, not ${says}`; math = `${f.math} = ${pct(f.expected)}`; break;
    case 'average': title = `${label} should be ${want}, not ${says}`; math = `${f.math} = ${want}`; break;
    case 'hundred': title = `These shares add up to ${says}, not 100%`; math = `${f.math} = ${says}`; break;
    case 'change': title = `The change is ${want}, not ${says}`; math = `${f.math} = ${f.stated.unit === 'pp' ? want : pct(f.expected)}`; break;
    case 'points': title = `${says} should be ${says.replace(/\s?(%|per ?cent|pct)/i, '')} percentage points`; math = `${f.math} = ${show(f.expected)} points`; hint = `In percent, that change is ${pct(f.rel)}.`; break;
    case 'direction': title = f.up ? 'It says up, but the numbers go down' : 'It says down, but the numbers go up'; math = f.math; break;
    case 'multiple': title = `"${f.word}" does not fit these numbers`; math = f.math; break;
    case 'ratio': title = `That is ${want}, not ${says}`; math = `${f.math} = ${pct(f.expected)}`; break;
    case 'equation': title = `That makes ${want}, not ${says}`; math = `${f.math} = ${want}`; break;
    case 'split': title = `The parts add up to ${want}, not ${says}`; math = `${f.math} = ${want}`; hint = 'Fine if someone is missing from the list on purpose.'; break;
    case 'count': title = `It says ${says}, but the list has ${want}`; math = `${f.n} ${f.noun} listed`; break;
    case 'conflict': title = `The text says ${says}, the table says ${want}`; math = `${label || 'Total'} in the table: ${want}`; break;
    case 'weekday': title = f.guess ? `That date is a ${want} in ${f.date.slice(-4)}, not a ${says}` : `${f.date} is a ${want}, not a ${says}`; math = ''; break;
    case 'no-such-date': title = `${says} does not exist`; math = `${f.when} has ${f.last} days`; break;
    case 'length': title = `That is ${want} ${f.unit.replace(/s$/, '')}${want === '1' ? '' : 's'}, not ${says}`; math = f.range; hint = /night/.test(f.unit) ? null : 'Counting the first and the last day.'; break;
    case 'range': title = `${label} misses ${f.missed.join(', ')}`; math = f.math; hint = `The formula stops too early. With ${f.missed.length > 1 ? 'those cells' : 'that cell'} it comes to ${want}.`; break;
    case 'as-text': title = `${label} skips ${f.missed.slice(0, 4).join(', ')}${f.missed.length > 4 ? ' and more' : ''}`; math = f.math; hint = `${f.missed.length > 1 ? 'Those cells hold text that looks like numbers' : 'That cell holds text that looks like a number'}, and SUM ignores text. With ${f.missed.length > 1 ? 'them' : 'it'} the total is ${want}.`; break;
    default: title = `Should be ${want}, not ${says}`;
  }
  const note = f.id === 'points' ? `${show(f.expected)} points` : want;
  const table = blocks[f.b].kind === 'table', at = table ? { block: f.b, row: f.r, col: f.c, ...(f.inCell ? { start: f.s, end: f.e } : {}) } : { block: f.b, start: f.s, end: f.e };
  const uses = (f.uses ?? []).map((u) => (Array.isArray(u) ? { block: f.b, row: u[0], col: u[1] } : { block: f.b, ...(f.inCell ? { row: f.r, col: f.c } : {}), start: u.s, end: u.e }));
  if (f.other) uses.push(f.other);
  return { id: f.id, level: f.level, title, says, want: note, math, hint, at, uses };
}
