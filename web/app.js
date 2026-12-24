/* global SAMPLES */
(() => {
  const $ = (id) => document.getElementById(id), NS = 'http://www.w3.org/2000/svg';
  const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) if (v !== undefined && v !== null) { if (k in n && k !== 'list') n[k] = v; else n.setAttribute(k, v); } n.append(...kids.filter((k) => k !== null && k !== undefined)); return n; };
  const svg = (tag, props = {}, text) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(props)) if (v !== undefined && v !== null) n.setAttribute(k, v); if (text !== undefined) n.textContent = text; return n; };
  const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

  // The checks run in a worker, so a big file does not freeze the page.
  let worker = null, job = 0, source = null;
  const code = `${$('engine').textContent}\nonmessage=(e)=>{let r;try{r=Aintmathing.mark(e.data.input,e.data.name)}catch(x){r={status:'blocked',message:'Something went wrong while reading this file'}}postMessage({id:e.data.id,r})}`;
  function run(input, name) {
    if (worker) { worker.onmessage = null; worker.terminate(); }
    const id = ++job;
    try { source ??= URL.createObjectURL(new Blob([code], { type: 'text/javascript' })); worker = new Worker(source); } catch { worker = null; }
    if (!worker) return Promise.resolve().then(() => window.Aintmathing.mark(input, name));
    return new Promise((ok) => { worker.onmessage = (e) => { if (e.data.id === id) ok(e.data.r); }; worker.onerror = () => ok({ status: 'blocked', message: 'This file is too much for this browser. Try the command line version' }); worker.postMessage({ id, input, name }); });
  }

  // A hand-drawn loop: starts near the top left, overshoots a little at the end. The same number always gets the same loop.
  const wobble = (seed) => { let s = seed * 9301 + 49297; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280 - 0.5; }; };
  function loopPath(x, y, w, h, seed) {
    const r = wobble(seed + 1), px = Math.max(5, h * 0.55), py = Math.max(3, h * 0.42), l = x - px, t = y - py, R = x + w + px, b = y + h + py, W = R - l, H = b - t, j = (k) => r() * k * Math.min(W, H * 2);
    const f = (n) => n.toFixed(1);
    return `M${f(l + W * 0.3 + j(0.08))} ${f(t + H * 0.03 + j(0.05))}C${f(l - W * 0.04)} ${f(t + H * 0.1)} ${f(l - W * 0.05 + j(0.05))} ${f(b - H * 0.12)} ${f(l + W * 0.32)} ${f(b + j(0.06))}`
      + `C${f(l + W * 0.7)} ${f(b + H * 0.08)} ${f(R + W * 0.05)} ${f(b - H * 0.18)} ${f(R + j(0.04))} ${f(t + H * 0.46)}C${f(R - W * 0.03)} ${f(t - H * 0.06)} ${f(l + W * 0.46)} ${f(t - H * 0.12 + j(0.06))} ${f(l + W * 0.14)} ${f(t + H * 0.14)}`;
  }
  /** Circle a spot and write the right value above it, kept inside the page. */
  function drawMark(layer, box, f, i, unit, limit, busy = []) {
    const [x, y, w, h] = box, g = svg('g', { 'data-f': i, style: `--i:${Math.min(i, 12)}` }), look = f.level === 'check' ? ' look' : '';
    g.append(svg('path', { class: `loop${look}`, d: loopPath(x, y, w, h, i + Math.round(x)), 'stroke-width': unit * 1.9, pathLength: 1 }));
    if (f.want && f.want.length < 24 && f.id !== 'hundred') {
      // Try beside it, then above, then below. The first spot with no other words wins.
      const size = Math.max(unit * 13.5, Math.min(h * 1.2, unit * 18)), wide = f.want.length * size * 0.54, px = Math.max(5, h * 0.55), py = Math.max(3, h * 0.42), m = unit * 5;
      const mid = Math.min(Math.max(x + w / 2, wide / 2 + m), limit - wide / 2 - m);
      const spots = [[x + w + px + m + wide / 2, y + h / 2 + size * 0.34], [mid, y - py - m * 0.4], [mid, y + h + py + size * 0.86], [x - px - m - wide / 2, y + h / 2 + size * 0.34]];
      const free = ([cx, by]) => cx + wide / 2 < limit - 2 && cx - wide / 2 > 2 && by - size > 0 && !busy.some(([a, c, d, e]) => a < cx + wide / 2 && a + d > cx - wide / 2 && c < by - size * 0.05 && c + e > by - size * 0.72);
      const [cx, by] = spots.find(free) ?? spots[1];
      busy.push([cx - wide / 2, by - size * 0.72, wide, size * 0.72]);
      g.append(svg('text', { class: `fix${look}`, x: cx.toFixed(1), y: by.toFixed(1), 'font-size': size.toFixed(1), 'text-anchor': 'middle', 'stroke-width': (unit * 4).toFixed(1) }, f.want));
    }
    layer.append(g);
  }
  const under = (layer, [x, y, w, h], unit) => layer.append(svg('path', { class: 'under', d: `M${x} ${y + h + unit * 3}q${w / 2} ${unit * 1.5} ${w} 0`, 'stroke-width': unit * 1.4 }));
  const tick = (layer, [x, y, w, h], unit) => { const s = Math.min(unit * 9, h * 0.9), a = x + w + unit * 3, b = y + h * 0.55; layer.append(svg('path', { class: 'tick', d: `M${a} ${b}l${s * 0.3} ${s * 0.34}L${a + s * 0.95} ${b - s * 0.6}`, 'stroke-width': unit * 1.3 })); };

  const FONT = (k) => (k.includes('m') ? 'ui-monospace, "Courier New", monospace' : k.includes('s') ? '"Times New Roman", Times, serif' : 'Helvetica, Arial, sans-serif');
  function drawPdf(r, shown) {
    for (const s of r.sheets) {
      // Cut the empty margins, so the words are big enough to read.
      const ends = s.runs.flatMap((t) => [[t.x[0], t.y - t.size], [t.x[t.x.length - 1] + t.size * 0.7, t.y + t.size * 0.3]]), pad = Math.min(36, s.w * 0.06), edge = (k, f, d) => (ends.length ? f(...ends.map((e) => e[k])) : d);
      const L = Math.max(0, edge(0, Math.min, 0) - pad), T = Math.max(0, edge(1, Math.min, 0) - pad), Rt = Math.min(s.w, edge(0, Math.max, s.w) + pad * 1.6), Bt = Math.min(s.h, edge(1, Math.max, s.h) + pad);
      const near = shown.some((f) => f.box?.page === s.page && f.box.main && f.box.main[0] + f.box.main[2] > Rt - pad * 1.6 - 60), Ro = Rt + (near ? 56 : 0);
      const page = svg('svg', { viewBox: `${L.toFixed(1)} ${T.toFixed(1)} ${(Ro - L).toFixed(1)} ${(Bt - T).toFixed(1)}`, role: 'img', 'aria-label': `Page ${s.page}, marked` });
      for (const p of s.shapes) page.append(svg('rect', { x: p.x, y: p.y, width: p.w, height: p.h, fill: p.k === 'f' ? p.c : p.k === 'i' ? '#e9edf3' : p.o ? '#7d889b' : 'none', stroke: p.k === 's' && !p.o ? '#7d889b' : null, 'stroke-width': p.k === 's' && !p.o ? 0.6 : null }));
      for (const t of s.runs) page.append(svg('text', { x: t.x.join(' '), y: t.y, 'font-size': t.size, fill: t.fill, 'font-family': FONT(t.font), 'font-weight': t.font.includes('b') ? 700 : null, 'font-style': t.font.includes('i') ? 'italic' : null }, t.t));
      const unit = Math.min(1, (Rt - L) / 620), busy = s.runs.map((t) => [t.x[0], t.y - t.size * 0.72, t.x[t.x.length - 1] - t.x[0] + t.size * 0.5, t.size * 0.72]), here = shown.map((f, i) => ({ f, i })).filter(({ f }) => f.box?.page === s.page && f.box.main), layer = svg('g');
      for (const t of r.ticks) if (t.page === s.page && t.box && r.ticks.length < 400) tick(layer, t.box, unit * Math.min(1, t.box[3] / 7));
      for (const { f } of here) for (const b of f.box.uses) if (b) under(layer, b, unit * 0.8);
      for (const { f, i } of here) drawMark(layer, f.box.main, f, i, unit * 0.86, Ro, busy);
      page.append(layer);
      $('paper').append(el('div', { className: 'sheet' }, page));
    }
    if (r.pages > r.sheets.length) $('paper').append(el('p', { className: 'quiet', style: 'padding-top:16px' }, `Showing ${r.sheets.length} of ${r.pages} pages. The others have nothing marked.`));
  }

  /** Word, Excel, slides and text: a plain page made from the same words. */
  function drawFlow(r, shown) {
    const sheet = el('div', { className: 'sheet flow' }), spots = [], byBlock = new Map();
    const need = (at, role, i) => { if (!byBlock.has(at.block)) byBlock.set(at.block, []); byBlock.get(at.block).push({ ...at, role, i }); };
    shown.forEach((f, i) => { need(f.at, 'main', i); for (const u of f.uses.slice(0, 40)) need(u, 'use', i); });
    r.ticks.slice(0, 400).forEach((t) => need(t, 'tick', -1));
    const fill = (node, text, wants) => { // wrap each marked stretch of text in a span
      const cuts = wants.filter((w) => w.start !== undefined).sort((a, b) => a.start - b.start || (a.role === 'main' ? -1 : 1));
      let at = 0;
      for (const w of cuts) { if (w.start < at) continue; const s = el('span', {}, text.slice(w.start, w.end)); node.append(text.slice(at, w.start), s); spots.push({ ...w, node: s }); at = w.end; }
      node.append(text.slice(at));
    };
    const far = r.blocks.length > 120, keep = new Set();
    if (far) for (const k of byBlock.keys()) if (byBlock.get(k).some((w) => w.role === 'main')) for (let d = -3; d <= 3; d++) keep.add(k + d);
    let list = null, listId = null, skipped = false;
    r.blocks.forEach((b, i) => {
      if (far && keep.size && !keep.has(i)) { skipped = true; return; }
      if (skipped) { sheet.append(el('p', { className: 'cut' }, '[...]')); skipped = false; list = null; }
      const wants = byBlock.get(i) ?? [];
      if (b.kind === 'li') { if (!list || listId !== b.list) { list = el(b.ordered ? 'ol' : 'ul'); listId = b.list; sheet.append(list); } const n = el('li'); fill(n, b.text, wants); list.append(n); return; }
      list = null;
      if (b.kind === 'page') { sheet.append(el('p', { className: 'tab' }, b.label)); return; }
      if (b.kind === 'h') { const n = el('h3'); fill(n, b.text, wants); sheet.append(n); return; }
      if (b.kind === 'p') { const n = el('p'); fill(n, b.text, wants); sheet.append(n); return; }
      const table = el('table', { className: b.rows.some((x) => x.length > 5) ? 'wide' : '' }), marked = new Set(wants.map((w) => w.row)), long = b.rows.length > 60, first = b.rows.findIndex((x) => x.filter(Boolean).length > 1 && !x.some((c) => /^[^\p{L}]*\d[^\p{L}]*$/u.test(c)));
      const numeric = (t) => /\d/.test(t) && t.length < 24 && !/\p{L}{4,}/u.test(t), right = (b.rows[0] ?? []).map((_, x) => { const v = b.rows.slice(first + 1).map((q) => q[x]).filter(Boolean); return v.length > 0 && v.filter(numeric).length > v.length / 2; });
      let gap = false;
      b.rows.forEach((row, y) => {
        if (long && y > 5 && ![-2, -1, 0, 1, 2].some((d) => marked.has(y + d))) { if (!gap) table.append(el('tr', {}, el('td', { colSpan: row.length, className: 'cut' }, '[...]'))); gap = true; return; }
        gap = false;
        const tr = el('tr', { className: y === first && y < 4 ? 'head' : '' });
        row.forEach((text, x) => {
          if (row.filter(Boolean).length === 1 && row.length > 2 && x > row.findIndex(Boolean) && !wants.some((w) => w.row === y && w.col === x)) return;
          const alone = row.filter(Boolean).length === 1 && x === row.findIndex(Boolean) && row.length > 2, td = el('td', { colSpan: alone ? row.length - x : 1, className: numeric(text) || (y === first && right[x]) ? 'n' : '' }), mine = wants.filter((w) => w.row === y && w.col === x), inside = mine.filter((w) => w.start !== undefined), whole = mine.filter((w) => w.start === undefined);
          if (inside.length) fill(td, text, inside); else if (whole.length) { const s = el('span', {}, text || '\u00a0'); td.append(s); for (const w of whole) spots.push({ ...w, node: s }); } else td.append(text);
          tr.append(td);
        });
        table.append(tr);
      });
      sheet.append(el('div', { className: 'scroll' }, table));
    });
    $('paper').append(sheet);
    const pen = svg('svg', { class: 'pen', 'aria-hidden': 'true' });
    sheet.append(pen);
    const draw = (still) => {
      if (!sheet.isConnected) return;
      pen.replaceChildren(); pen.classList.toggle('still', !!still);
      const o = sheet.getBoundingClientRect(), box = (n) => { const q = n.getClientRects()[0], v = n.closest('.scroll')?.getBoundingClientRect(); return q && !(v && (q.right > v.right + 12 || q.left < v.left - 4)) && [q.left - o.left, q.top - o.top + 2, q.width, q.height - 4]; };
      const mains = new Set(spots.filter((s) => s.role === 'main').map((s) => s.node));
      for (const s of spots) { const b = box(s.node); if (b && s.role === 'use' && !mains.has(s.node)) under(pen, b, 1.1); if (b && s.role === 'tick' && !mains.has(s.node)) tick(pen, b, 1.1); }
      const busy = [], range = document.createRange(), nodes = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
      for (let n = nodes.nextNode(); n && busy.length < 3000; n = nodes.nextNode()) if (n.data.trim()) { range.selectNodeContents(n); for (const q of range.getClientRects()) busy.push([q.left - o.left, q.top - o.top + 4, q.width, q.height - 8]); }
      for (const s of spots) { const b = box(s.node); if (b && s.role === 'main') drawMark(pen, b, shown[s.i], s.i, 1.15, o.width, busy); }
    };
    for (const s of spots) if (s.role === 'main') places[s.i] ??= s.node;
    draw();
    let last = sheet.offsetWidth;
    new ResizeObserver(() => { if (sheet.offsetWidth !== last) { last = sheet.offsetWidth; draw(true); } }).observe(sheet);
    for (const s of sheet.querySelectorAll('.scroll')) s.addEventListener('scroll', () => draw(true), { passive: true });
  }

  let listText = '', places = [];
  function show(r, name) {
    const verdict = $('verdict');
    $('paper').replaceChildren(); $('findings').replaceChildren(); $('actions').hidden = true; verdict.className = '';
    if (r.status === 'blocked') { verdict.textContent = 'I could not check this one'; verdict.className = 'look'; $('summary').textContent = `${name}: ${r.message}.`; return; }
    const shown = r.findings.filter((f) => f.level !== 'note'), wrong = shown.filter((f) => f.level === 'wrong').length, look = shown.length - wrong, notes = r.findings.length - shown.length;
    verdict.textContent = wrong ? `The math ain't mathing: ${wrong} wrong` : look ? `${many(look, 'thing')} to look at` : r.stats.numbers ? 'It adds up' : 'No numbers in here';
    if (!wrong) verdict.className = look ? 'look' : 'good';
    const parts = [`${name}: ${many(r.stats.numbers, 'number')} read, ${r.stats.proven} of them checked against others.`];
    if (wrong && look) parts.push(`${many(look, 'more thing')} to look at.`);
    if (!shown.length && r.stats.numbers && r.stats.proven < 3) parts.push('There was little here that could be checked.');
    if (notes) parts.push('A few sums are off by the last digit, which is normal rounding.');
    if (r.notes.length) parts.push(`${r.notes.join('. ')}.`);
    $('summary').textContent = parts.join(' ');
    places = [];
    if (r.sheets.length) drawPdf(r, shown); else drawFlow(r, shown);
    shown.forEach((f, i) => {
      const b = el('button', { type: 'button' }, el('strong', {}, f.title), f.math ? el('span', { className: 'sum' }, f.math) : null, f.hint ? el('span', { className: 'hint' }, f.hint) : null, f.where ? el('span', { className: 'spot' }, f.where) : null);
      b.addEventListener('click', () => {
        for (const o of $('findings').querySelectorAll('button')) o.removeAttribute('aria-current');
        b.setAttribute('aria-current', 'true');
        ($('paper').querySelector(`[data-f="${i}"]`) ?? places[i])?.scrollIntoView({ block: 'center', inline: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      });
      $('findings').append(el('li', { className: f.level }, b));
    });
    listText = [`${name}`, ...shown.map((f) => `- ${f.title} (${f.where})${f.math ? `\n  ${f.math}` : ''}${f.hint ? `\n  ${f.hint}` : ''}`)].join('\n');
    $('actions').hidden = !shown.length;
  }

  async function open(input, name, byUser) {
    if (byUser) { $('verdict').className = 'look'; $('verdict').textContent = 'Checking'; $('summary').textContent = name; $('paper').replaceChildren(); $('findings').replaceChildren(); $('actions').hidden = true; }
    const r = await run(input, name);
    show(r, name);
    if (byUser && matchMedia('(max-width: 880px)').matches) $('result').scrollIntoView({ block: 'start' });
    if (byUser) $('verdict').focus({ preventScroll: true });
  }
  /** Several files: check them all, then list them with the worst first. */
  async function openAll(files) {
    press(null);
    const list = [...files].slice(0, 50), done = [], turn = ++batch;
    if (list.length === 1) { hideFiles(); takeFile(list[0]); return; }
    $('files').hidden = true;
    for (const [i, f] of list.entries()) {
      $('verdict').className = 'look'; $('verdict').textContent = `Checking ${i + 1} of ${list.length}`; $('summary').textContent = f.name; $('paper').replaceChildren(); $('findings').replaceChildren(); $('actions').hidden = true;
      const r = f.size > 1e8 ? { status: 'blocked', message: 'It is larger than 100 MB' } : await run(new Uint8Array(await f.arrayBuffer()), f.name);
      if (turn !== batch) return;
      done.push({ r, name: f.name });
    }
    const rank = { wrong: 0, check: 1, blocked: 2, 'adds-up': 3 }, word = ({ r }) => (r.status === 'blocked' ? 'not checked' : r.status === 'wrong' ? `${r.findings.filter((f) => f.level === 'wrong').length} wrong` : r.status === 'check' ? 'to look at' : r.stats.numbers ? 'adds up' : 'no numbers');
    done.sort((a, b) => rank[a.r.status] - rank[b.r.status]);
    $('files').replaceChildren(...done.map((d) => {
      const b = el('button', { type: 'button' }, el('span', { className: 'file-name' }, d.name), el('span', { className: `file-word ${d.r.status}` }, word(d)));
      b.addEventListener('click', () => { for (const o of $('files').querySelectorAll('button')) o.setAttribute('aria-pressed', String(o === b)); show(d.r, d.name); });
      return el('li', {}, b);
    }));
    $('files').hidden = false;
    $('files').querySelector('button').click();
    if (matchMedia('(max-width: 880px)').matches) $('result').scrollIntoView({ block: 'start' });
  }
  let batch = 0;
  const hideFiles = () => { batch++; $('files').hidden = true; $('files').replaceChildren(); };
  const press = (b) => { for (const o of $('samples').querySelectorAll('button')) o.setAttribute('aria-pressed', String(o === b)); };
  const takeFile = async (f) => { if (!f) return; press(null); if (f.size > 1e8) { show({ status: 'blocked', message: 'It is larger than 100 MB' }, f.name); return; } open(new Uint8Array(await f.arrayBuffer()), f.name, true); };
  $('file').addEventListener('change', (e) => { const list = [...e.target.files]; e.target.value = ''; if (list.length) openAll(list); });
  const over = (on) => $('drop').classList.toggle('over', on);
  addEventListener('dragover', (e) => { e.preventDefault(); over(true); });
  addEventListener('dragleave', (e) => { if (!e.relatedTarget) over(false); });
  addEventListener('drop', (e) => { e.preventDefault(); over(false); if (e.dataTransfer.files.length) openAll(e.dataTransfer.files); });
  $('paste-open').addEventListener('click', () => { const on = $('paste').hidden; $('paste').hidden = !on; $('paste-open').setAttribute('aria-expanded', String(on)); if (on) $('paste-text').focus(); });
  $('paste').addEventListener('submit', (e) => { e.preventDefault(); const t = $('paste-text').value; if (t.trim()) { press(null); hideFiles(); open(t, 'Your text', true); } });
  addEventListener('paste', (e) => { if (/^(TEXTAREA|INPUT)$/.test(e.target.tagName)) return; const f = e.clipboardData.files[0], t = e.clipboardData.getData('text/plain'); if (f) openAll([f]); else if (t.trim()) { press(null); hideFiles(); open(t, 'Your text', true); } });
  $('copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(listText); } catch { const a = el('textarea', { value: listText }); document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); } $('copy').textContent = 'Copied'; setTimeout(() => { $('copy').textContent = 'Copy the list'; }, 1600); });
  $('print').addEventListener('click', () => print());
  const buttons = SAMPLES.map((s) => { const b = el('button', { type: 'button', className: 'text-button', 'aria-pressed': 'false' }, s.title); b.addEventListener('click', () => { press(b); hideFiles(); open(bytes(s.data), s.name, true); }); $('samples').append(b); return b; });
  $('see-real').addEventListener('click', () => { buttons[3].click(); $('result').scrollIntoView({ block: 'start' }); });
  press(buttons[0]); open(bytes(SAMPLES[0].data), SAMPLES[0].name, false);
})();
