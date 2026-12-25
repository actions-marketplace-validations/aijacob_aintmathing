// Word, Excel and PowerPoint: what a reader sees on the page, as paragraphs and tables.
import { Package } from '../office/package.js';
import { attr, child, elements, find, parseXml, unescapeXml, walk } from '../office/xml.js';

const on = (n) => n && !/^(0|false|off|none)$/i.test(attr(n, 'w:val') ?? '1');
const SKIP = new Set(['w:del', 'w:moveFrom', 'w:instrText', 'w:delText', 'mc:Fallback', 'w:pPr', 'w:rPr', 'w:footnoteReference', 'w:commentReference']);
function wordText(n) {
  if (n.text !== undefined) return '';
  if (SKIP.has(n.name)) return '';
  if (n.name === 'w:t') return n.children.map((c) => (c.text !== undefined && c.text[0] !== '<' ? unescapeXml(c.text) : '')).join('');
  if (n.name === 'w:tab') return '\t';
  if (n.name === 'w:br' || n.name === 'w:cr') return '\n';
  if (n.name === 'w:noBreakHyphen') return '-';
  if (n.name === 'w:r') {
    const p = child(n, 'w:rPr');
    if (p && on(child(p, 'w:vanish'))) return '';
    const up = p && child(p, 'w:vertAlign') && attr(child(p, 'w:vertAlign'), 'w:val') === 'superscript', s = n.children.map(wordText).join('');
    return up && /^[\d,*]{1,3}$/.test(s) ? '' : s; // footnote marks are not digits
  }
  if (n.name === 'w:txbxContent') return '';
  return n.children.map(wordText).join('');
}

export function readWord(bytes) {
  const pkg = new Package(bytes), main = pkg.main() ?? 'word/document.xml', blocks = [];
  const styles = pkg.text(pkg.rels(main).find((r) => r.type === 'styles')?.path ?? 'word/styles.xml'), names = new Map();
  for (const e of elements(styles, 'style')) names.set(attr(e.attrs, 'w:styleId'), { name: (attr(/<w:name\s([^<>]*)\/?>/.exec(e.body)?.[1] ?? '', 'w:val') ?? '').toLowerCase(), list: /<w:numPr>/.test(e.body) });
  let title = '';
  const para = (p) => {
    const text = wordText(p).replace(/[ \t]+/g, ' ').trim();
    if (!text) return;
    const pr = child(p, 'w:pPr'), st = names.get(attr(pr ? child(pr, 'w:pStyle') ?? '' : '', 'w:val')), num = pr && child(pr, 'w:numPr');
    const h = /^(?:heading (\d)|title|subtitle)/.exec(st?.name ?? '');
    if (h) { title = text; blocks.push({ kind: 'h', level: h[1] ? +h[1] : 1, text }); return; }
    const id = num && attr(child(num, 'w:numId') ?? '', 'w:val');
    if ((num && id !== '0') || (st?.list && id !== '0')) blocks.push({ kind: 'li', text, depth: +(attr((num && child(num, 'w:ilvl')) ?? '', 'w:val') ?? 0), list: id ?? 's', ordered: /number/.test(st?.name ?? '') });
    else blocks.push({ kind: 'p', text });
  };
  const table = (t) => {
    const rows = [], inner = [];
    const each = (n, fn) => { for (const c of n.children) { if (c.name === 'w:tr') fn(c); else if (/^w:(sdt|sdtContent|ins|customXml)$/.test(c.name ?? '')) each(c, fn); } };
    const cells = (n, fn) => { for (const c of n.children) { if (c.name === 'w:tc') fn(c); else if (/^w:(sdt|sdtContent|customXml)$/.test(c.name ?? '')) cells(c, fn); } };
    each(t, (tr) => {
      const row = [], pr = child(tr, 'w:trPr');
      if (pr && child(pr, 'w:del')) return;
      for (let i = 0; i < +(attr((pr && child(pr, 'w:gridBefore')) ?? '', 'w:val') ?? 0); i++) row.push({ text: '' });
      cells(tr, (tc) => {
        const tp = child(tc, 'w:tcPr'), wide = +(attr((tp && child(tp, 'w:gridSpan')) ?? '', 'w:val') ?? 1), vm = tp && child(tp, 'w:vMerge');
        const text = tc.children.filter((c) => c.name && c.name !== 'w:tbl').map((c) => (c.name === 'w:p' ? wordText(c) : c.name === 'w:sdt' ? find(c, 'w:p').map(wordText).join(' ') : '')).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
        for (const n of tc.children) if (n.name === 'w:tbl') inner.push(n);
        const cell = { text: vm && attr(vm, 'w:val') !== 'restart' ? '' : text };
        // A wide cell that ends in a number belongs with the last column it covers.
        const list = Array.from({ length: Math.min(wide, 60) }, () => ({ text: '' }));
        list[/^[^\p{L}]*\d[^\p{L}]*$/u.test(text) ? list.length - 1 : 0] = cell;
        row.push(...list);
      });
      rows.push(row);
    });
    if (rows.length) blocks.push({ kind: 'table', rows, name: title });
    inner.forEach(table);
  };
  const body = (n) => {
    for (const c of n.children) {
      if (c.name === 'w:p') {
        para(c);
        // A text box inside a text box is found from there, so it is read once.
        const boxes = [];
        walk(c, (n) => { if (n.name === 'w:txbxContent') boxes.push(n); return n.name !== 'w:txbxContent' && n.name !== 'mc:Fallback'; });
        boxes.forEach(body);
      } else if (c.name === 'w:tbl') table(c);
      else if (c.children && !SKIP.has(c.name) && /^(w:(sdt|sdtContent|ins|customXml|smartTag|moveTo|body|document)|mc:.*)$/.test(c.name)) body(c);
    }
  };
  const root = parseXml(pkg.text(main)), top = find(root, 'w:body')[0];
  if (!top) throw new Error('No text found in this Word file');
  body(top);
  return { type: 'docx', blocks };
}

const drawText = (p) => p.children.map((r) => (r.name === 'a:r' || r.name === 'a:fld' ? (() => {
  const s = r.children.filter((c) => c.name === 'a:t').map((c) => c.children.map((x) => (x.text ? unescapeXml(x.text) : '')).join('')).join('');
  const base = attr(child(r, 'a:rPr') ?? '', 'baseline');
  return base && +base > 0 && /^[\d,*]{1,3}$/.test(s) ? '' : s;
})() : r.name === 'a:br' ? '\n' : '')).join('');

export function readSlides(bytes) {
  const pkg = new Package(bytes), main = pkg.main() ?? 'ppt/presentation.xml', rels = new Map(pkg.rels(main).map((r) => [r.id, r])), blocks = [];
  const order = [...pkg.text(main).matchAll(/<p:sldId\s([^<>]*?)\/?>/g)].map((m) => rels.get(attr(m[1], 'r:id'))?.path).filter((p) => p && pkg.has(p));
  order.forEach((path, i) => {
    const page = i + 1, root = parseXml(pkg.text(path));
    if (/^(0|false)$/.test(attr(find(root, 'p:sld')[0] ?? '', 'show') ?? '1')) return;
    blocks.push({ kind: 'page', page, label: `Slide ${page}` });
    for (const s of [...find(root, 'p:sp'), ...find(root, 'p:graphicFrame')]) {
      const ph = attr(find(s, 'p:ph')[0] ?? '', 'type');
      if (/^(sldNum|dt|ftr)$/.test(ph ?? '')) continue;
      for (const t of find(s, 'a:tbl')) blocks.push({ kind: 'table', page, rows: find(t, 'a:tr').map((tr) => tr.children.filter((c) => c.name === 'a:tc').map((tc) => ({ text: find(tc, 'a:p').map(drawText).join(' ').replace(/\s+/g, ' ').trim() }))) });
      const tb = child(s, 'p:txBody');
      if (!tb) continue;
      const list = tb.children.filter((c) => c.name === 'a:p').map((p) => ({ text: drawText(p).replace(/[ \t]+/g, ' ').trim(), depth: +(attr(child(p, 'a:pPr') ?? '', 'lvl') ?? 0) })).filter((x) => x.text);
      for (const x of list) blocks.push(/title/i.test(ph ?? '') ? { kind: 'h', level: 2, text: x.text, page } : list.length > 1 ? { kind: 'li', text: x.text, depth: x.depth, page, list: `${path}${blocks.length - list.indexOf(x)}` } : { kind: 'p', text: x.text, page });
    }
  });
  return { type: 'pptx', blocks };
}
