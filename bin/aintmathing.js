#!/usr/bin/env node
import { lstatSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, extname, join, relative } from 'node:path';
import { check, LEVELS, EXTENSIONS, CHECKS } from '../src/index.js';

const HELP = `aintmathing: do the numbers in your document add up?

  aintmathing <files or folders>
  aintmathing -                    read text from another command

  --strict            also fail on things to look at, not only on proven mistakes
  --fail-on <level>   wrong (default), check, note or never
  --ignore <ids>      skip some checks, for example --ignore count,weekday
  --notes             also show harmless rounding differences
  --json              machine-readable output
  --list              show every check and its id
  --version, --help

Reads PDF, Word, Excel, PowerPoint, CSV, Markdown and plain text.
Exit codes: 0 the numbers hold up, 1 something is off, 2 a file could not be checked.
Everything runs on this computer. Nothing is uploaded.`;

const args = process.argv.slice(2), opt = { failOn: 'wrong', ignore: [] }, paths = [];
const die = (m) => { console.error(m); process.exit(2); };
for (let i = 0; i < args.length; i++) {
  const a = args[i], value = () => args[++i] ?? die(`${a} needs a value`);
  if (a === '--help' || a === '-h') { console.log(HELP); process.exit(0); }
  else if (a === '--version' || a === '-v') { console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version); process.exit(0); }
  else if (a === '--list') { for (const [id, t] of Object.entries(CHECKS)) console.log(`${id.padEnd(15)}${t}`); process.exit(0); }
  else if (a === '--strict') opt.failOn = 'check';
  else if (a === '--fail-on') opt.failOn = value();
  else if (a === '--ignore') opt.ignore = value().split(',').map((x) => x.trim()).filter(Boolean);
  else if (a === '--notes') opt.notes = true;
  else if (a === '--json') opt.json = true;
  else if (a.startsWith('-') && a !== '-') die(`Unknown option ${a}. Try --help`);
  else paths.push(a);
}
if (!paths.length) { console.log(HELP); process.exit(2); }
if (![...LEVELS, 'never'].includes(opt.failOn)) die('--fail-on takes wrong, check, note or never');
for (const k of opt.ignore) if (!CHECKS[k]) die(`There is no check called "${k}". Run aintmathing --list`);

/** File names can hold control codes and build commands too. */
const plain = (s) => { const t = String(s).replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]+/g, ' '); return t.trimStart().startsWith('::') ? `./${t.trimStart()}` : t; };
const SKIP = new Set(['node_modules', '.git']), files = [];
const walk = (p, top) => {
  if (p === '-') { files.push(p); return; }
  let s;
  try { s = statSync(p); } catch { die(`No such file: ${plain(p)}`); }
  if (s.isDirectory()) {
    let names = [];
    try { names = readdirSync(p).sort(); } catch { console.error(`Cannot open the folder ${plain(p)}`); }
    // Shortcuts inside a folder are left alone: they can point in circles or out of the project.
    for (const n of names) { const q = join(p, n); if (!SKIP.has(n) && !n.startsWith('~$') && !lstatSync(q, { throwIfNoEntry: false })?.isSymbolicLink()) walk(q); }
  } else if (top || EXTENSIONS.includes(extname(p).slice(1).toLowerCase())) files.push(p);
};
for (const p of paths) walk(p, true);

const colour = process.env.FORCE_COLOR ? process.env.FORCE_COLOR !== '0' : process.stdout.isTTY && !process.env.NO_COLOR, paint = (c) => (s) => (colour ? `\u001b[${c}m${s}\u001b[0m` : s);
const bold = paint(1), dim = paint(2), red = paint(31), green = paint(32), yellow = paint(33), tone = { wrong: red, check: yellow, note: dim };
const gh = process.env.GITHUB_ACTIONS === 'true' && !opt.json, many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const escape = (s) => String(s).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A'), prop = (s) => escape(s).replace(/:/g, '%3A').replace(/,/g, '%2C');

const results = [];
let worst = 99, blocked = 0, proven = 0;
for (const f of files) {
  const name = f === '-' ? 'text' : relative('.', f) || f;
  let r;
  try { r = check(f === '-' ? readFileSync(0, 'utf8') : new Uint8Array(readFileSync(f)), { name: basename(f), ignore: opt.ignore }); } catch (e) { r = { status: 'blocked', type: null, message: e.code === 'EACCES' || e.code === 'EPERM' ? 'No permission to open this file' : e.code === 'ERR_FS_FILE_TOO_LARGE' ? 'This file is too big to check' : 'This file could not be opened', findings: [], notes: [] }; }
  if (r.status === 'blocked') blocked++;
  proven += r.stats?.proven ?? 0;
  for (const x of r.findings) worst = Math.min(worst, LEVELS.indexOf(x.level));
  results.push({ file: name, status: r.status, type: r.type, ...(r.message ? { message: r.message } : {}), findings: r.findings, notes: r.notes, stats: r.stats });
  if (!opt.json) print(results.at(-1));
}

function print(r) {
  if (r.status === 'blocked') { console.log(`\n${bold(plain(r.file))}  ${yellow('not checked')}\n  ${r.message}`); if (gh) console.log(`::warning file=${prop(r.file)}::${escape(r.message)}`); return; }
  const list = r.findings.filter((x) => x.level !== 'note' || opt.notes), wrong = list.filter((x) => x.level === 'wrong').length, look = list.filter((x) => x.level === 'check').length, quiet = r.findings.length - list.length;
  if (!list.length && files.length > 8 && !r.notes.length) return; // a long folder only lists what needs attention
  const verdict = wrong ? red(`the math ain't mathing: ${wrong} wrong${look ? `, ${look} to look at` : ''}`) : look ? yellow(`${look} to look at`) : r.stats.numbers ? green('it adds up') : dim('no numbers found');
  console.log(`\n${bold(plain(r.file))}  ${verdict}`);
  for (const x of list) {
    console.log(`\n  ${tone[x.level](x.level === 'wrong' ? '\u2717' : x.level === 'check' ? '?' : '\u2248')} ${bold(x.title)}  ${dim(x.where)}`);
    if (x.math) console.log(`    ${x.math}`);
    if (x.hint) console.log(dim(`    ${x.hint}`));
    if (gh) { const line = /line (\d+)/.exec(x.where)?.[1]; console.log(`::${x.level === 'wrong' ? 'error' : x.level === 'check' ? 'warning' : 'notice'} file=${prop(r.file)}${line ? `,line=${line}` : ''},title=${prop(x.title)}::${escape(`${x.math}. ${x.hint ?? ''} (${x.where})`)}`); }
  }
  for (const n of r.notes) console.log(`\n  ${yellow('!')} ${n}`);
  if (list.length) console.log('');
  if (r.stats.numbers) console.log(dim(`  ${many(r.stats.numbers, 'number')} read, ${r.stats.proven} of them checked against others${quiet ? `, ${quiet} rounding note${quiet > 1 ? 's' : ''} hidden` : ''}`));
}

if (opt.json) console.log(JSON.stringify(results, null, 2));
else if (files.length > 1) {
  const bad = results.filter((r) => r.status === 'wrong').length, look = results.filter((r) => r.status === 'check').length;
  console.log(`\n${many(files.length, 'file')} checked${bad ? `, ${red(`${bad} with wrong numbers`)}` : ''}${look ? `, ${look} to look at` : ''}${blocked ? `, ${blocked} could not be checked` : ''}${!bad && !look && !blocked ? `, ${green('everything adds up')}` : ''}.`);
}
process.exitCode = opt.failOn !== 'never' && worst <= LEVELS.indexOf(opt.failOn) ? 1 : blocked ? 2 : 0;
