// How many slips does it catch? Takes real tables that add up, changes one digit in a number that is part of a
// total, a product or a share, and checks the table again. Usage: node scripts/measure.mjs <folder with documents>
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname, basename } from 'node:path';
import { check, EXTENSIONS } from '../src/index.js';
import { checkTable } from '../src/tables.js';

let seed = 7;
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const files = [], names = new Set();
const walk = (d) => { for (const n of readdirSync(d)) { if (n === '.git' || n === 'node_modules') continue; const p = join(d, n), s = statSync(p, { throwIfNoEntry: false }); if (!s) continue; if (s.isDirectory()) walk(p); else if (EXTENSIONS.includes(extname(p).slice(1).toLowerCase()) && s.size < 2e7 && !names.has(n + s.size)) { names.add(n + s.size); files.push(p); } } };
process.argv.slice(2).forEach(walk);
const tally = { files: files.length, tables: 0, tried: 0, caught: 0, exact: 0, total: [0, 0], part: [0, 0] };
for (const p of files) {
  let r;
  try { r = check(new Uint8Array(readFileSync(p)), { name: basename(p), time: 8000 }); } catch { continue; }
  let used = 0;
  for (const b of r.blocks) {
    if (b.kind !== 'table' || b.rows.length > 400) continue;
    const rows = b.rows.map((x) => x.map((c) => ({ text: c.text }))), base = checkTable({ ...b, origin: null, rows });
    if (base.found.some((f) => f.level !== 'note')) continue;
    const ok = base.ok.filter((o) => o.exact && o.uses.length > 1);
    if (!ok.length || used > 3) continue;
    used++; tally.tables++;
    for (let k = 0; k < 6; k++) {
      const o = ok[Math.floor(rnd() * ok.length)], whole = rnd() < 0.5, [R, C] = whole ? o.c : o.uses[Math.floor(rnd() * o.uses.length)], old = rows[R][C].text, at = [...old.matchAll(/\d/g)].map((m) => m.index);
      if (at.length < 2 || !base.grid.val[R][C]) continue;
      const i = at[Math.floor(rnd() * at.length)], d = String((+old[i] + 1 + Math.floor(rnd() * 8)) % 10);
      if (i === at[0] && d === '0') continue;
      const changed = rows.map((x, r2) => x.map((c, c2) => (r2 === R && c2 === C ? { text: old.slice(0, i) + d + old.slice(i + 1) } : c)));
      const found = checkTable({ ...b, origin: null, rows: changed }).found.filter((f) => f.level !== 'note');
      tally.tried++;
      const hit = found.length > 0, box = whole ? tally.total : tally.part;
      box[1]++; if (hit) { tally.caught++; box[0]++; if (found.some((f) => f.r === R && f.c === C || f.uses.some(([a, c]) => a === R && c === C))) tally.exact++; } else if (process.env.SHOW) console.log(basename(p), JSON.stringify([R, C, old, changed[R][C].text]), base.grid.rowName[o.c[0]], '|', base.grid.colName[o.c[1]]);
    }
  }
}
console.log(JSON.stringify(tally));
console.log(`caught ${(100 * tally.caught / tally.tried).toFixed(1)}% of ${tally.tried} planted slips, ${(100 * tally.exact / tally.tried).toFixed(1)}% pointing at the right numbers`);
