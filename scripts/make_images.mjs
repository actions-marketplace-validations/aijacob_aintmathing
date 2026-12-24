// Pictures for the README and link previews. Needs playwright and ffmpeg: node scripts/make_images.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const { chromium } = await import('playwright');
const root = fileURLToPath(new URL('..', import.meta.url)), url = pathToFileURL(join(root, 'docs/index.html')).href, tmp = mkdtempSync(join(tmpdir(), 'aint-'));
const browser = await chromium.launch();
const ready = (page, name) => page.waitForFunction((n) => document.getElementById('summary').textContent.startsWith(n) && document.querySelector('#paper .loop'), name);

// 1. The demo: three documents being marked
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 800 }, deviceScaleFactor: 1 });
  await page.goto(url); await ready(page, 'quote');
  // Drive the drawing by hand, so every frame lands where it should.
  const clip = { x: 0, y: 88, width: 1440, height: 640 };
  let n = 0;
  const shoot = async (hold = 1) => { const buf = join(tmp, `f${String(n++).padStart(3, '0')}.png`); await page.screenshot({ path: buf, clip }); for (let i = 1; i < hold; i++) { execFileSync('cp', [buf, join(tmp, `f${String(n++).padStart(3, '0')}.png`)]); } };
  for (const [i, name] of [['1', 'quote'], ['2', 'budget'], ['3', 'q3']]) {
    await page.locator('#samples button').nth(+i - 1).click(); await ready(page, name); await page.evaluate(() => scrollTo(0, 0));
    const seek = (t) => page.evaluate((ms) => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = ms; } }, t);
    await seek(0); await shoot(3);
    for (let t = 80; t <= 1600; t += 110) { await seek(t); await shoot(); }
    await seek(4000); await shoot(20);
  }
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', '10', '-i', join(tmp, 'f%03d.png'), '-vf', 'scale=1088:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle', join(root, 'assets/demo.gif')]);
  await page.close();
}
// 2. The government table, close up
{
  const page = await browser.newPage({ viewport: { width: 1800, height: 1400 }, deviceScaleFactor: 2 });
  await page.goto(url); await page.locator('#samples button').nth(3).click(); await ready(page, 'us-arrests');
  await page.addStyleTag({ content: 'main{max-width:none!important}.ask,.findings,.result-head,header{display:none!important}.desk,.marked{display:block!important;padding:0!important}.sheet{box-shadow:none!important;border-radius:0!important}' });
  await page.waitForTimeout(2500);
  const svg = page.locator('#paper svg').first();
  await svg.evaluate((s) => { const v = s.getAttribute('viewBox').split(' ').map(Number); s.setAttribute('viewBox', `${v[0] + 12} 64 ${v[2] - 20} 206`); s.parentElement.style.width = '1500px'; });
  await svg.screenshot({ path: join(root, 'assets/arrests.png') });
  await page.close();
}
// 3. Link preview
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 640 }, deviceScaleFactor: 2 });
  await page.goto(url); await ready(page, 'quote');
  await page.addStyleTag({ content: `header nav,.lead,.drop,.ask .text-button,.ask .quiet,.samples,.findings,.actions,#summary,#paste,.real,.checks,.terminal,footer{display:none!important}
    header{position:absolute;left:64px;top:40px;padding:0!important}.logo svg{height:52px!important}main{padding:0!important;max-width:none!important}.desk{display:block!important;padding:0!important}
    .ask{position:absolute;left:64px;top:196px;width:470px}h1{font-size:76px!important}.result{position:absolute;left:560px;top:0;width:820px}.result-head{position:absolute;left:-494px;top:412px;width:480px}#verdict{font-size:38px!important}
    .marked{display:block!important}.paper-wrap{transform:rotate(-2deg);transform-origin:0 0;position:absolute;left:40px;top:64px;width:1080px}` });
  await page.locator('#paper svg').first().evaluate((s) => { const v = s.getAttribute('viewBox').split(' ').map(Number); s.setAttribute('viewBox', `${v[0] + 250} ${v[1] + 96} ${v[2] - 250} ${v[3] - 172}`); s.parentElement.style.width = '700px'; });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: join(root, 'docs/social.png') });
}
// 4. Icon for phone home screens
{
  const page = await browser.newPage({ viewport: { width: 180, height: 180 } });
  await page.setContent(`<body style="margin:0">${readFileSync(join(root, 'assets/mark.svg'), 'utf8').replace('<svg ', '<svg width="180" height="180" style="display:block" ').replace('rx="14"', '')}`);
  await page.screenshot({ path: join(root, 'docs/apple-touch-icon.png') });
}
await browser.close(); rmSync(tmp, { recursive: true });
console.log('demo.gif', (readFileSync(join(root, 'assets/demo.gif')).length / 1e6).toFixed(1), 'MB');
