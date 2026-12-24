import test from 'node:test';
import assert from 'node:assert/strict';
import { cellNumber, findNumbers, styleOf, writeLike } from '../src/numbers.js';

const cell = (t, s) => cellNumber(t, s ?? styleOf(t))?.v ?? null;
test('reads numbers the way people write them', () => {
  for (const [t, v] of [['1,200', 1200], ['1.200,50', 1200.5], ['1 200,50', 1200.5], ["1'200.00", 1200], ['12,34,567', 1234567], ['(1,200)', -1200], ['$ (1,200.50)', -1200.5], ['AED 1,200', 1200], ['1,200 AED', 1200], ['12%', 12], ['1.2M', 1200000], ['3 crore', 30000000], ['-5', -5], ['\u22125', -5], ['1,200*', 1200], ['12 hrs', 12], ['40 (12%)', 40], ['\u0661\u066c\u0662\u0660\u0660', 1200], ['.5', 0.5]]) assert.equal(cell(t), v, t);
});
test('leaves words, dates, ranges and codes alone', () => { for (const t of ['12 May', '10-20', '2026-01-02', 'Q3', 'A4', 'abc', '', '-', '1.2.3', '10:30']) assert.equal(cell(t), null, t); });
test('decides between 1.234 and 1,234 from the rest of the document', () => {
  const eu = styleOf('Preis 1.200,50 und 3,5'), en = styleOf('costs 1,200.50 and 3.5');
  assert.equal(cell('1.234', eu), 1234); assert.equal(cell('1.234', en), 1.234); assert.equal(cell('1,234', en), 1234); assert.equal(cell('1,234', eu), 1.234);
});
test('finds numbers in text, without versions, times or dates', () => {
  assert.deepEqual(findNumbers('v1.2.3 at 10:30 on 12/03/2026, 156 of 240 (62%) paid $1.5 million').map((n) => [n.v, n.unit]), [[156, null], [240, null], [62, '%'], [1500000, '$']]);
  assert.equal(findNumbers('10-20 people')[0].range, true);
});
test('writes a value in the same clothes as the original', () => {
  const like = (raw) => cellNumber(raw, styleOf(raw));
  assert.equal(writeLike(1350.5, like('1.200,50 \u20ac'), { decimal: ',' }), '1.350,50 \u20ac');
  assert.equal(writeLike(7200, like('7,400.00')), '7,200.00');
  assert.equal(writeLike(9.6296, like('12.3%')), '9.6%');
  assert.equal(writeLike(1234567, like('12,34,000')), '12,34,567');
  assert.equal(writeLike(-9.8, like('(9.5)')), '(9.8)');
});
