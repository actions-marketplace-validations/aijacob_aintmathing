// Bundles everything into one HTML file that works offline: docs/index.html
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('..', import.meta.url), rd = (p, enc) => readFileSync(new URL(p, root), enc), text = (p) => rd(p, 'utf8').replace(/\r\n/g, '\n');
const { outputFiles } = await build({ entryPoints: [fileURLToPath(new URL('src/browser.js', root))], bundle: true, minify: true, format: 'iife', globalName: 'Aintmathing', target: 'es2022', write: false, charset: 'ascii' });
const safe = (s) => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const engine = safe(outputFiles[0].text.trim()), b64 = (p) => rd(p).toString('base64');
const samples = [['quote-harbour-cafe.pdf', 'Quote'], ['budget-2027.xlsx', 'Budget'], ['q3-report.docx', 'Report'], ['us-arrests-2009.pdf', 'US government table']].map(([name, title]) => ({ name, title, data: b64(`samples/${name}`) }));
const app = safe(`const SAMPLES=${JSON.stringify(samples)};\n${text('web/app.js')}`);
const font = (family, file, weight) => `@font-face{font-family:"${family}";src:url(data:font/woff2;base64,${b64(file)}) format("woff2");font-weight:${weight};font-display:swap}`;
const css = text('web/style.css').replace('/*FONTS*/', font('Andika', 'web/fonts/andika-400.woff2', 400) + font('Andika', 'web/fonts/andika-700.woff2', 700) + font('Kalam', 'web/fonts/kalam-700.woff2', 700));
const hash = (s) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;
// The browser itself blocks every connection: connect-src is 'none', and only these exact scripts may run.
const csp = `default-src 'none'; script-src ${hash(engine)} ${hash(app)}; worker-src blob:; style-src 'unsafe-inline'; img-src 'self' data:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'`;
const fill = (html, tag, value) => html.replace(`<!--${tag}-->`, () => value);
let html = text('web/index.html');
html = fill(html, 'LOGO', text('assets/logo.svg').trim().replace('role="img" aria-label="aintmathing"', 'aria-hidden="true"'));
html = fill(html, 'ICON', `data:image/svg+xml,${encodeURIComponent(text('assets/mark.svg').trim())}`);
html = fill(html, 'CSP', `<meta http-equiv="Content-Security-Policy" content="${csp}">`);
html = fill(html, 'STYLE', `<style>${css}</style>`);
html = fill(html, 'SCRIPTS', `<script id="engine">${engine}</script>\n<script>${app}</script>`);
writeFileSync(new URL('docs/index.html', root), html);
console.log(`docs/index.html ${(html.length / 1024).toFixed(0)} KB (engine ${(engine.length / 1024).toFixed(0)} KB)`);
