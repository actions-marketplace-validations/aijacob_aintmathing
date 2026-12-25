import { TooBig } from './inflate.js';

// A small XML tree. Attributes stay as raw text, so an untouched node serialises back byte for byte.

const ENT = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
export const unescapeXml = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
  if (e[0] !== '#') return ENT[e] ?? m;
  const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
  return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
});
/**
 * Walk through XML once, from left to right, and call back for every piece.
 * Every character is looked at a fixed number of times, so damaged or hostile files cannot make it slow.
 * What cannot be understood is handed on as text, never dropped.
 */
function pieces(src, { open, close, text }) {
  const end = src.length, missing = new Map();
  // What is not found from one place on is not found further on either, so nothing is searched for twice.
  const find = (what, from) => { if (from >= (missing.get(what) ?? Infinity)) return -1; const i = src.indexOf(what, from); if (i < 0) missing.set(what, from); return i; };
  let i = 0;
  const raw = (to) => { text(src.slice(i, to)); i = to; };
  while (i < end) {
    if (src.charCodeAt(i) !== 60) { const j = find('<', i); raw(j < 0 ? end : j); continue; }
    const c = src.charCodeAt(i + 1);
    if (c === 33 || c === 63) { // <!-- -->, <![CDATA[ ]]>, <!DOCTYPE >, <? ?>
      const stop = c === 63 ? '?>' : src.startsWith('<!--', i) ? '-->' : src.startsWith('<![CDATA[', i) ? ']]>' : '>', j = find(stop, i + 2);
      raw(j < 0 ? end : j + stop.length);
      continue;
    }
    if (c === 47) {
      const j = find('>', i + 2);
      if (j < 0) { raw(end); continue; }
      close(src.slice(i + 2, j).trimEnd());
      i = j + 1;
      continue;
    }
    let j = i + 1;
    for (; j < end; j++) {
      const q = src.charCodeAt(j);
      if (q === 62) break;
      if (q === 34 || q === 39) { const k = find(q === 34 ? '"' : "'", j + 1); if (k < 0) { j = find('>', j); if (j < 0) j = end; break; } j = k; }
    }
    if (j >= end) { raw(end); continue; }
    let k = i + 1;
    while (k < j) { const x = src.charCodeAt(k); if (x === 47 || x <= 32) break; k++; }
    if (k === i + 1) { raw(i + 1); continue; } // a lone "<"
    const self = src.charCodeAt(j - 1) === 47 && j - 1 >= k;
    open(src.slice(i + 1, k), src.slice(k, self ? j - 1 : j), self);
    i = j + 1;
  }
}

const MAX_NODES = 2.5e6; // a real document has far fewer, a zip bomb far more
const MAX_DEPTH = 1000; // the deepest real document out of 6,600 had 64 levels

export const parseXml = (src) => {
  const root = { name: '#root', attrs: '', children: [], parent: null }, inside = new Map();
  let cur = root, count = 0, depth = 0;
  const more = () => { if (++count > MAX_NODES) throw new TooBig('This file has too many parts'); };
  pieces(src, {
    open(name, attrs, self) {
      more();
      const el = { name, attrs, children: [], parent: cur };
      cur.children.push(el);
      if (self) return;
      if (++depth > MAX_DEPTH) throw new TooBig('This file is nested too deeply');
      cur = el; inside.set(name, (inside.get(name) ?? 0) + 1);
    },
    close(name) {
      more();
      if (!inside.get(name)) return; // closes something that was never opened
      while (cur !== root) { const was = cur.name; inside.set(was, inside.get(was) - 1); cur = cur.parent; depth--; if (was === name) break; }
    },
    text(t) { more(); cur.children.push({ text: t, parent: cur }); },
  });
  return root;
};

/**
 * Every element with this name, whatever its prefix, as { ns, attrs, body, from, to }. An element ends at the first closing tag
 * with the same name, and one that is never closed is left out. This is a pattern like <row>...</row> that cannot be made slow:
 * the text is read once, and once more if something in it was never closed.
 */
const tags = new Map();
export const elements = (src, name) => {
  if (!tags.has(name)) tags.set(name, [new RegExp(`<(/?)((?:[\\w.-]+:)?)${name}(?=[\\s/>])`, 'g'), new RegExp(`</((?:[\\w.-]+:)?)${name}\\s*>`, 'g')]);
  const [tag, close] = tags.get(name), out = [];
  let open = null, last = null;
  tag.lastIndex = 0;
  for (;;) {
    const m = tag.exec(src);
    if (!m) {
      if (!open || last) return out;
      last = new Map(); // where each closing tag is seen for the last time
      for (const c of src.matchAll(close)) last.set(c[1], c.index);
      tag.lastIndex = open.at; open = null;
      continue;
    }
    const ns = m[2];
    if (open ? !m[1] || open.ns !== ns : m[1]) continue;
    const from = tag.lastIndex, to = src.indexOf('>', from);
    if (to < 0) return out;
    tag.lastIndex = to + 1;
    if (open) { out.push({ ns, attrs: open.attrs, body: src.slice(open.at, m.index), from: open.from, to: to + 1 }); open = null; continue; }
    const self = src[to - 1] === '/', attrs = src.slice(from, self ? to - 1 : to);
    if (self) out.push({ ns, attrs, body: '', from: m.index, to: to + 1 });
    else if (!last || (last.get(ns) ?? -1) > to) open = { ns, attrs, from: m.index, at: to + 1 };
  }
};
/** The text without the elements of this name. */
export const without = (src, name) => {
  let out = '', at = 0;
  for (const e of elements(src, name)) { out += src.slice(at, e.from); at = e.to; }
  return at ? out + src.slice(at) : src;
};

export const attr = (n, name) => {
  const src = typeof n === 'string' ? n : n.attrs;
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(src);
  return m ? unescapeXml(m[1] ?? m[2]) : undefined;
};
/** Depth-first walk. Return false from the visitor to skip a node's children. */
export const walk = (n, fn) => {
  if (n.text !== undefined) return;
  if (n.name !== '#root' && fn(n) === false) return;
  for (const c of [...n.children]) walk(c, fn);
};
export const find = (n, name) => {
  const out = [];
  walk(n, (x) => { if (x.name === name) out.push(x); });
  return out;
};
export const child = (n, name) => n.children.find((c) => c.name === name);
