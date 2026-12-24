import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const bin = fileURLToPath(new URL('../bin/aintmathing.js', import.meta.url)), root = fileURLToPath(new URL('..', import.meta.url));
const run = (args, input, env = {}) => { const r = spawnSync(process.execPath, [bin, ...args], { cwd: root, input, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0', GITHUB_ACTIONS: '', ...env } }); return { code: r.status, out: r.stdout + (r.status === 2 ? r.stderr : '') }; };
test('exit codes', () => {
  assert.equal(run(['samples/q3-report.docx']).code, 1);
  assert.equal(run(['-'], '15 x 480 = 7,200').code, 0);
  assert.equal(run(['-'], 'The mix is 60% paid, 30% organic and 15% email.').code, 0);
  assert.equal(run(['-', '--strict'], 'The mix is 60% paid, 30% organic and 15% email.').code, 1);
  assert.equal(run(['samples/q3-report.docx', '--fail-on', 'never']).code, 0);
  assert.equal(run(['nope.pdf']).code, 2);
  assert.equal(run(['--wat']).code, 2);
});
test('json', () => { const r = JSON.parse(run(['samples', '--json']).out); assert.equal(r.length, 4); assert.ok(r.every((x) => x.status === 'wrong')); });
test('ignore', () => assert.doesNotMatch(run(['samples/q3-report.docx', '--ignore', 'weekday,count']).out, /Wednesday|four/));
test('GitHub annotations', () => assert.match(run(['-'], '15 x 480 = 7,300', { GITHUB_ACTIONS: 'true' }).out, /::error file=text,line=1,title=/));
