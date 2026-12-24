import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { check } from '../src/index.js';

const file = (n) => check(new Uint8Array(readFileSync(new URL(`../samples/${n}`, import.meta.url))), { name: n, pages: true, debug: true });
const ids = (r) => r.findings.map((f) => `${f.level} ${f.id}`).sort();
test('PDF quote', () => {
  const r = file('quote-harbour-cafe.pdf');
  assert.deepEqual(ids(r), ['wrong line', 'wrong tax', 'wrong weekday']);
  const line = r.findings.find((f) => f.id === 'line');
  assert.equal(line.want, '7,200.00'); assert.match(line.hint, /only this line/); assert.equal(line.where, 'page 1');
  assert.ok(line.box.main[2] > line.box.main[0] && line.box.uses.length === 2, 'knows where to draw the circle');
});
test('Excel budget', () => {
  const r = file('budget-2027.xlsx'), by = (id) => r.findings.filter((f) => f.id === id).map((f) => f.where);
  assert.ok(by('range').includes('Budget 2027!B10')); assert.ok(by('as-text').includes('Budget 2027!E10')); assert.ok(by('as-text').includes('Budget 2027!F7'));
});
test('Word report', () => assert.deepEqual(ids(file('q3-report.docx')), ['check count', 'check hundred', 'check points', 'wrong change', 'wrong ratio', 'wrong total', 'wrong weekday']));
test('a real table: Arrests by Sex and Age, US Census Bureau, 2011', () => {
  const r = file('us-arrests-2009.pdf');
  assert.deepEqual(r.findings.filter((f) => f.level !== 'note').map((f) => [f.level, f.says.replace(' ', ''), f.want]), [['wrong', '608.2', '520.5'], ['wrong', '109.2', '10.9']]);
  assert.ok(r.stats.proven > 200);
});
test('says so when it cannot read a file', () => {
  assert.equal(check(Uint8Array.of(0xd0, 0xcf, 0x11, 0xe0, 0, 0), { name: 'old.xls' }).status, 'blocked');
  assert.equal(check(Uint8Array.from({ length: 50 }, (_, i) => i * 5 % 256), { name: 'x.bin' }).status, 'blocked');
  assert.equal(check(new TextEncoder().encode('%PDF-1.4\nnothing here'), { name: 'x.pdf' }).status, 'blocked');
});
