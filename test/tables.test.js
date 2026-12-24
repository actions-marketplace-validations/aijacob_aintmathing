import test from 'node:test';
import assert from 'node:assert/strict';
import { checkTable, asText } from '../src/tables.js';

const table = (s, extra) => ({ kind: 'table', rows: s.trim().split('\n').map((l) => l.split('|').map((t) => ({ text: t.trim() }))), ...extra });
const run = (s) => { const { found, grid } = checkTable(table(s), { decimal: '.' }); return found.filter((f) => f.level !== 'note').map((f) => `${f.level} ${f.id} ${f.subject}: ${asText(f, grid.style)}`); };
const hint = (s) => checkTable(table(s), { decimal: '.' }).found[0]?.hint ?? '';

test('a total that adds up is left alone', () => {
  assert.deepEqual(run('Item|Cost\nDesign|1,200\nBuild|3,400\nHosting|800\nTotal|5,400'), []);
  assert.deepEqual(run('Item|Cost\nDesign|1,200\nBuild|3,400\nDiscount|400\nTotal|4,200'), [], 'a discount is taken off');
  assert.deepEqual(run('Item|Cost\nDesign|1,000\nBuild|3,000\nSubtotal|4,000\nVAT 5%|200\nTotal|4,200'), [], 'subtotal, tax, total');
  assert.deepEqual(run('Item|Cost\nA|100\nB|200\nSubtotal|300\nC|50\nD|70\nSubtotal|120\nGrand total|420'), [], 'two groups');
  assert.deepEqual(run('Line|2026\nRevenue|9,000\nCosts|6,500\nNet total|2,500'), [], 'costs taken off revenue');
});
test('explains a total that does not', () => {
  assert.deepEqual(run('Item|Cost\nDesign|1,200\nBuild|3,400\nHosting|800\nTotal|4,600'), ['wrong total Total: 5,400']);
  assert.match(hint('Item|Cost\nDesign|1,200\nBuild|3,400\nHosting|800\nTotal|4,600'), /"Hosting".*left out/);
  assert.match(hint('Item|Cost\nDesign|1,200\nBuild|3,400\nHosting|800\nTotal|6,200'), /"Hosting".*counted twice/);
  assert.match(hint('Item|Cost\nDesign|1,250\nBuild|3,410\nHosting|830\nTotal|5,940'), /swapped|one digit/i);
  assert.match(hint('Item|Cost\nDesign|1,250\nBuild|3,410\nHosting|830\nTotal|54,900'), /10 times too high/);
});
test('quantity x price', () => {
  assert.deepEqual(run('Item|Qty|Unit price|Amount\nA|15|480.00|7,400.00\nB|12|50.00|600.00\nC|3|200.00|600.00\nTotal|||8,400.00'), ['wrong line A: 7,200.00'], 'only the line, the total already has the right value');
  assert.deepEqual(run('a|b|c|d\nx|15|480|7,200\ny|12|50|600\nz|3|200|600\nw|7|130|910\nv|9|410|3,960'), ['wrong line v: 3,690'], 'works without headings it knows');
});
test('total columns, shares, growth, averages', () => {
  assert.deepEqual(run('Region|Q1|Q2|Q3|Total\nN|410|425|445|1,280\nS|300|310|290|900\nE|200|210|250|670\nW|100|120|140|360'), ['wrong total E: 660']);
  assert.deepEqual(run('Segment|Sales|Share\nA|1,200|40%\nB|900|30%\nC|600|25%\nD|300|10%\nTotal|3,000|100%'), ['wrong share C: 20%']);
  assert.deepEqual(run('Product|2025|2026|Change\nA|100|120|20%\nB|200|250|25%\nC|400|300|-25%\nD|1,350|1,480|12.3%'), ['wrong change D: 9.6%']);
  assert.deepEqual(run('City|Temp|Rain\nA|20|100\nB|30|50\nC|40|60\nAverage|30|80'), ['check average Average: 70']);
  assert.deepEqual(run('Group|n (%)\nA|60 (50.0%)\nB|36 (30.0%)\nC|24 (25.0%)\nTotal|120'), ['wrong share C: 20.0%']);
});
test('tax', () => assert.deepEqual(run('Item|AED\nWebsite|12,000\nSEO|3,000\nSubtotal|15,000\nVAT (5%)|850\nGrand total|15,850'), ['wrong tax VAT (5%): 750']));
test('rounding is not a mistake', () => {
  assert.deepEqual(run('Part|Share\nA|33.3%\nB|33.3%\nC|33.3%\nTotal|100%'), []);
  assert.deepEqual(run('Year|A|B|All\n1|10.4|20.3|30.8\n2|11.1|22.2|33.3\n3|12.3|24.1|36.3\n4|13.2|21.4|34.6'), []);
  assert.deepEqual(run('Homes|Number (thousands)\nYes|3,647\nNo|108,151\nTotal|111,800'), []);
});
test('rows that were never meant to add up', () => {
  assert.deepEqual(run('Group|Agriculture|Industry\nMen|11.0|40.7\nWomen|6.6|16.0\nTotal|8.9|28.7'), [], 'averages');
  assert.deepEqual(run('Country|People|Outlets|People per outlet\nDE|80|400|200\nFR|60|200|300\nTotal|140|600|233'), [], 'a rate column');
  assert.deepEqual(run('Route|Load factor (%)\nA|75.0\nB|62.0\nC|82.0\nTotal|74.5'), []);
});
test('works in other languages and number styles', () => {
  assert.deepEqual(run('Posten|Betrag\nEntwurf|1.200,50\nBau|3.400,00\nGesamt|4.500,50'), ['wrong total Gesamt: 4.600,50']);
  assert.deepEqual(run('\u0627\u0644\u0628\u0646\u062f|\u0627\u0644\u0645\u0628\u0644\u063a\n\u062a\u0635\u0645\u064a\u0645|1,200\n\u0628\u0631\u0645\u062c\u0629|3,400\n\u0627\u0633\u062a\u0636\u0627\u0641\u0629|800\n\u0627\u0644\u0645\u062c\u0645\u0648\u0639|4,600'), ['wrong total \u0627\u0644\u0645\u062c\u0645\u0648\u0639: 5,400']);
  assert.deepEqual(run('\u9805\u76ee|\u91d1\u984d\nA|1,200\nB|3,400\nC|800\n\u5408\u8a08|4,600'), ['wrong total \u5408\u8a08: 5,400']);
});
test('big tables stay quick', () => {
  const rows = Array.from({ length: 2500 }, (_, i) => `row ${i}|${i * 3}|${i * 7}|${i * 10}`).join('\n'), t = Date.now();
  assert.deepEqual(run(`name|a|b|c\n${rows}`), []);
  assert.ok(Date.now() - t < 5000);
});
test('an amount that looks like a year is still an amount', () => {
  assert.deepEqual(run('Item|Amount\nDesign|1912\nBuild|5390\nHosting|5646\nSubtotal|12948\nDiscount 10%|-1295\nTotal|11653'), []);
  assert.deepEqual(run('Item|2026\nDesign|1,912\nBuild|5,390\nTotal|7,302'), []);
});
test('thousands with a dot, when nothing in the table has decimals', () => {
  assert.deepEqual(run('Item|Qty|Unit price|Amount\nDesign|18|473|8.514\nBuild|9|35|315\nHosting|1|847|847\nTotal|||9.676'), []);
  assert.deepEqual(run('Item|Amount\nDesign|4.784\nBuild|20.525\nHosting|77\nTotal|24.386'), ['wrong total Total: 25.386']);
});
test('a gap wider than rounding leaves is worth a look', () => {
  assert.deepEqual(run('Item|Amount\nA|2769\nB|2312\nC|5567\nD|2694\nE|4805\nTotal|18146'), [], 'one off is rounding');
  assert.match(run('Item|Amount\nA|2769\nB|2312\nC|5567\nD|2694\nE|4805\nTotal|18150')[0], /^(check|wrong) total/);
});
