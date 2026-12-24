import test from 'node:test';
import assert from 'node:assert/strict';
import { check } from '../src/index.js';

const run = (t) => check(t).findings.map((f) => `${f.level} ${f.id}: ${f.title}`);
const ids = (t) => check(t).findings.map((f) => f.id);
test('x of y (z%)', () => {
  assert.deepEqual(run('156 of 240 (62%) agreed.'), ['wrong ratio: That is 65%, not 62%']);
  for (const t of ['156 of 240 (65%) agreed.', 'about 160 of 240 (two thirds, 66%)', 'Page 3 of 10 (Draft 2)', '1 of 3 (33%)', '2 of 3 (67%)', '1.2 million of 4.8 million (25%)']) assert.deepEqual(ids(t), [], t);
});
test('growth', () => {
  assert.deepEqual(run('Revenue grew 12% from $1,350 to $1,480.'), ['wrong change: The change is 9.6%, not 12%']);
  assert.match(check('Leads fell from 400 to 300, a 33% drop.').findings[0].hint, /divided by the new value/);
  assert.deepEqual(ids('Conversion rose 5% from 20% to 25%.'), ['points']);
  for (const t of ['Sales grew from 1.2 million to 1.5 million, up 25%.', 'It grew 12% per year from 100 to 125.', 'Costs fell from 400 to 300, a 25% drop.', 'Churn fell from 5% to 4%, a drop of 20%.', 'From 2019 to 2024 it rose 40%.', 'from 20 per cent at Site A to 48.4 per cent at Site B and even 108 per cent at Site C, an increase']) assert.deepEqual(ids(t), [], t);
});
test('written-out sums', () => {
  assert.deepEqual(run('15 x 480 = 7,300'), ['wrong equation: That makes 7,200, not 7,300']);
  assert.deepEqual(run('5% of 2,450 = 125.50'), ['wrong equation: That makes 122.50, not 125.50']);
  for (const t of ['15 hours \u00d7 $480 = $7,200', '2,000 + 3,500 - 500 = 5,000', '10 / 3 = 3.33', '995 MB / 1.9 GB = 51%', 'cpu = 100 \\times 1024 / 1000 = 102', '(2 + 3) x 4 = 20', 'x = 5']) assert.deepEqual(ids(t), [], t);
});
test('shares and groups in a sentence', () => {
  assert.deepEqual(run('The budget is 60% paid, 30% organic and 15% email.'), ['check hundred: These shares add up to 105%, not 100%']);
  assert.deepEqual(run('We have 120 staff (70 in Dubai and 45 in Kochi).'), ['check split: The parts add up to 115, not 120']);
});
test('weekdays in many languages', () => {
  assert.deepEqual(run('See you Friday, 26 December 2026.'), ['wrong weekday: 26 December 2026 is a Saturday, not a Friday']);
  for (const t of ['Freitag, 26. Dezember 2026', 'vendredi 26 d\u00e9cembre 2026', 'viernes, 26 de diciembre de 2026', '\u0627\u0644\u062c\u0645\u0639\u0629 26 \u062f\u064a\u0633\u0645\u0628\u0631 2026', '2026\u5e7412\u670826\u65e5\uff08\u91d1\uff09', '\u043f\u044f\u0442\u043d\u0438\u0446\u0430, 26 \u0434\u0435\u043a\u0430\u0431\u0440\u044f 2026', 'Friday 12/26/2026', '2026-12-26 (Fri)']) assert.deepEqual(ids(t), ['weekday'], t);
  for (const t of ['Saturday, 26 December 2026', 'Samstag, 26. Dezember 2026', 'She sat March 3, 2026', 'Friday 25/12/2026', 'Thursday 05/11/2026']) assert.deepEqual(ids(t), [], t);
});
test('dates that do not exist and ranges of the wrong length', () => {
  assert.deepEqual(run('Due 31 June 2026.'), ['wrong no-such-date: 31 June 2026 does not exist']);
  assert.deepEqual(ids('29 February 2028'), []);
  assert.deepEqual(run('Camp runs 12-16 March 2026 (6 days).'), ['wrong length: That is 5 days, not 6 days']);
  for (const t of ['12\u201316 March 2026 (5 days)', '12\u201316 March 2026 (4 nights)', '1 to 14 June 2026 (2 weeks)']) assert.deepEqual(ids(t), [], t);
});
test('counted lists', () => {
  assert.deepEqual(run('There are four reasons:\n\n1. One\n2. Two\n3. Three'), ['check count: It says four, but the list has three']);
  assert.deepEqual(ids('There are three reasons:\n\n1. One\n2. Two\n3. Three'), []);
  assert.deepEqual(ids('Do at least four things:\n\n- One\n- Two\n- Three'), []);
});
test('text against table', () => assert.deepEqual(run('The total cost is $5,600.\n\n| Item | Cost |\n|---|---|\n| Design | $1,200 |\n| Build | $3,400 |\n| Hosting | $800 |\n| Total | $5,400 |'), ['check conflict: The text says $5,600, the table says $5,400']));
test('an email with amounts under each other', () => assert.deepEqual(run('Hi Sam,\n\nDesign: 1,200\nBuild: 3,400\nHosting: 800\nTotal: 4,600'), ['wrong total: Total should be 5,400, not 4,600']));
test('cells pasted from a spreadsheet', () => assert.deepEqual(run('Item\tCost\nDesign\t1,200\nBuild\t3,400\nHosting\t800\nTotal\t4,600'), ['wrong total: Total should be 5,400, not 4,600']));
test('code blocks are not checked', () => assert.deepEqual(ids('```\n2 + 2 = 5\n```'), []));
test('nasty input does not hang', () => {
  const t = Date.now();
  for (const s of ['1,'.repeat(20000), 'from 1 to '.repeat(5000), '('.repeat(20000), '5% '.repeat(8000), '| 1 '.repeat(5000), '1 a b c d e f g '.repeat(4000), '*a'.repeat(9000)]) check(s);
  assert.ok(Date.now() - t < 15000, `${Date.now() - t} ms`);
});
