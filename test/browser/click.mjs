// Clicks through the built page in a real browser: node test/browser/click.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const { chromium } = await import('playwright');
const root = fileURLToPath(new URL('../../', import.meta.url)), url = pathToFileURL(`${root}docs/index.html`).href;
const browser = await chromium.launch(), errors = [], requests = [];
for (const [width, height, scheme] of [[1440, 900, 'light'], [390, 844, 'dark']]) {
  const page = await browser.newPage({ viewport: { width, height }, colorScheme: scheme });
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); page.on('request', (r) => { if (/^https?:/.test(r.url())) requests.push(r.url()); });
  await page.goto(url);
  const verdict = () => page.locator('#verdict').innerText(), items = page.locator('#findings li'), marks = page.locator('#paper .loop');
  const settle = async (text) => { await page.waitForFunction((t) => document.getElementById('summary').textContent.startsWith(t), text, { timeout: 20000 }); await page.waitForFunction(() => document.getElementById('verdict').textContent !== 'Checking'); };
  await settle('quote-harbour-cafe.pdf:');
  assert.match(await verdict(), /3 wrong/); assert.equal(await items.count(), 3); assert.equal(await marks.count(), 3);
  for (const [name, start, n] of [['Budget', 'budget-2027.xlsx:', 4], ['Report', 'q3-report.docx:', 7], ['US government table', 'us-arrests-2009.pdf:', 2]]) {
    await page.getByRole('button', { name, exact: true }).click(); await settle(start);
    assert.equal(await items.count(), n, name);
    if (width > 1000) assert.equal(await marks.count(), n, `${name} circles`);
    await items.last().locator('button').click(); assert.equal(await items.last().locator('button').getAttribute('aria-current'), 'true');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} fits ${width}`);
  }
  await page.getByRole('button', { name: 'Paste text instead' }).click();
  await page.fill('#paste-text', 'Item\tCost\nDesign\t1,200\nBuild\t3,400\nHosting\t800\nTotal\t4,600'); await page.getByRole('button', { name: 'Check it' }).click(); await settle('Your text:');
  assert.match(await items.first().innerText(), /5,400/); assert.match(await page.locator('#paper .fix').textContent(), /5,400/);
  await page.fill('#paste-text', '15 x 480 = 7,200'); await page.getByRole('button', { name: 'Check it' }).click(); await page.waitForFunction(() => /adds up/.test(document.getElementById('verdict').textContent));
  await page.fill('#paste-text', '<img src=x onerror=alert(1)> 156 of 240 (62%)'); await page.getByRole('button', { name: 'Check it' }).click(); await page.waitForFunction(() => /1 wrong/.test(document.getElementById('verdict').textContent));
  assert.equal(await page.locator('#paper img').count(), 0, 'text stays text');
  await page.setInputFiles('#file', { name: 'broken.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 nope') }); await settle('broken.pdf:'); assert.match(await verdict(), /could not check/);
  await page.setInputFiles('#file', `${root}samples/q3-report.docx`); await settle('q3-report.docx:'); assert.equal(await items.count(), 7);
  await page.setInputFiles('#file', [['samples/', 'q3-report.docx'], ['', 'fine.md'], ['test/fixtures/', 'aes-256.pdf'], ['test/fixtures/', 'password.pdf']].map(([dir, name]) => ({ name, mimeType: 'application/octet-stream', buffer: dir ? readFileSync(root + dir + name) : Buffer.from('15 x 480 = 7,200') })));
  await page.waitForFunction(() => !document.getElementById('files').hidden, null, { timeout: 20000 });
  assert.deepEqual((await page.locator('#files button').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()), ['q3-report.docx 4 wrong', 'aes-256.pdf 3 wrong', 'password.pdf not checked', 'fine.md adds up']);
  await page.locator('#files button').nth(1).click(); await settle('aes-256.pdf:'); assert.equal(await marks.count(), 3);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `file list fits ${width}`);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-${width}.png` });
  await page.getByRole('button', { name: 'Quote', exact: true }).click(); await settle('quote-harbour-cafe.pdf:'); assert.ok(await page.locator('#files').isHidden());
  await page.close();
}
await browser.close();
assert.deepEqual(errors, []); assert.deepEqual(requests, [], 'nothing leaves the page');
console.log('The page works on a computer and a phone, and made no requests.');
