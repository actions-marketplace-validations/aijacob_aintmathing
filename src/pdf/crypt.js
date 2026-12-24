// Many PDFs are encrypted but open without a password: bank statements, invoices, forms that may not be edited.
// Every viewer opens those with an empty password, and so does this. A PDF with a real password stays closed.

const PAD = Uint8Array.from([0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41, 0x64, 0x00, 0x4e, 0x56, 0xff, 0xfa, 0x01, 0x08, 0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80, 0x2f, 0x0c, 0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a]);
const join = (...p) => { const out = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of p) { out.set(x, at); at += x.length; } return out; };
const same = (a, b, n) => { for (let i = 0; i < n; i++) if (a[i] !== b[i]) return false; return true; };
const bytes = (s) => Uint8Array.from(s ?? '', (c) => c.charCodeAt(0));

/** Fill a message up to whole blocks with its length at the end. */
function padded(m, block, field, little) {
  const n = Math.ceil((m.length + 1 + field) / block) * block, b = new Uint8Array(n), v = new DataView(b.buffer);
  b.set(m); b[m.length] = 0x80;
  if (little) { v.setUint32(n - 8, (m.length << 3) >>> 0, true); v.setUint32(n - 4, Math.floor(m.length / 0x20000000), true); } else { v.setUint32(n - 4, (m.length << 3) >>> 0); v.setUint32(n - 8, Math.floor(m.length / 0x20000000)); }
  return v;
}

const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21], K5 = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) | 0);
export function md5(m) {
  const v = padded(m, 64, 8, true), h = [0x67452301, 0xefcdab89 | 0, 0x98badcfe | 0, 0x10325476];
  for (let o = 0; o < v.byteLength; o += 64) {
    let [a, b, c, d] = h;
    for (let i = 0; i < 64; i++) {
      const r = i >> 4, f = r === 0 ? (b & c) | (~b & d) : r === 1 ? (d & b) | (~d & c) : r === 2 ? b ^ c ^ d : c ^ (b | ~d), g = r === 0 ? i : r === 1 ? (5 * i + 1) % 16 : r === 2 ? (3 * i + 5) % 16 : (7 * i) % 16;
      const t = (a + f + K5[i] + v.getInt32(o + g * 4, true)) | 0, s = S[r * 4 + (i % 4)];
      a = d; d = c; c = b; b = (b + ((t << s) | (t >>> (32 - s)))) | 0;
    }
    h[0] = (h[0] + a) | 0; h[1] = (h[1] + b) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0;
  }
  const out = new DataView(new ArrayBuffer(16));
  h.forEach((x, i) => out.setInt32(i * 4, x, true));
  return new Uint8Array(out.buffer);
}

export function rc4(key, data) {
  const s = Uint8Array.from({ length: 256 }, (_, i) => i), out = new Uint8Array(data.length);
  for (let i = 0, j = 0; i < 256; i++) { j = (j + s[i] + key[i % key.length]) & 255; const t = s[i]; s[i] = s[j]; s[j] = t; }
  for (let k = 0, i = 0, j = 0; k < data.length; k++) { i = (i + 1) & 255; j = (j + s[i]) & 255; const t = s[i]; s[i] = s[j]; s[j] = t; out[k] = data[k] ^ s[(s[i] + s[j]) & 255]; }
  return out;
}

// The constants of SHA-2 are the first bits of the roots of the first primes, so they can be worked out instead of listed.
const M64 = (1n << 64n) - 1n;
const primes = (n) => { const p = []; for (let i = 2; p.length < n; i++) if (p.every((q) => i % q)) p.push(i); return p; };
const root = (n, k) => { let lo = 0n, hi = 1n << 80n; while (hi - lo > 1n) { const m = (lo + hi) >> 1n; if (m ** k <= n) lo = m; else hi = m; } return lo; };
let K2 = null;
const constants = () => (K2 ??= (() => { const p = primes(80).map(BigInt); return { k: p.map((x) => root(x << 192n, 3n) & M64), h512: p.slice(0, 8).map((x) => root(x << 128n, 2n) & M64), h384: p.slice(8, 16).map((x) => root(x << 128n, 2n) & M64) }; })());

export function sha256(m) {
  const { k, h512 } = constants(), K = k.slice(0, 64).map((x) => Number(x >> 32n) | 0), h = h512.map((x) => Number(x >> 32n) | 0), v = padded(m, 64, 8), w = new Int32Array(64), r = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < v.byteLength; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = v.getInt32(o + i * 4);
    for (let i = 16; i < 64; i++) w[i] = w[i - 16] + (r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + w[i - 7] + (r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10));
    let [a, b, c, d, e, f, g, q] = h;
    for (let i = 0; i < 64; i++) {
      const t = (q + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0, u = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      q = g; g = f; f = e; e = (d + t) | 0; d = c; c = b; b = a; a = (t + u) | 0;
    }
    [a, b, c, d, e, f, g, q].forEach((x, i) => { h[i] = (h[i] + x) | 0; });
  }
  const out = new DataView(new ArrayBuffer(32));
  h.forEach((x, i) => out.setInt32(i * 4, x));
  return new Uint8Array(out.buffer);
}
export function sha512(m, short) {
  const { k, h512, h384 } = constants(), h = [...(short ? h384 : h512)], v = padded(m, 128, 16), w = new Array(80), r = (x, n) => ((x >> n) | (x << (64n - n))) & M64;
  for (let o = 0; o < v.byteLength; o += 128) {
    for (let i = 0; i < 16; i++) w[i] = v.getBigUint64(o + i * 8);
    for (let i = 16; i < 80; i++) w[i] = (w[i - 16] + (r(w[i - 15], 1n) ^ r(w[i - 15], 8n) ^ (w[i - 15] >> 7n)) + w[i - 7] + (r(w[i - 2], 19n) ^ r(w[i - 2], 61n) ^ (w[i - 2] >> 6n))) & M64;
    let [a, b, c, d, e, f, g, q] = h;
    for (let i = 0; i < 80; i++) {
      const t = (q + (r(e, 14n) ^ r(e, 18n) ^ r(e, 41n)) + ((e & f) ^ (~e & M64 & g)) + k[i] + w[i]) & M64, u = ((r(a, 28n) ^ r(a, 34n) ^ r(a, 39n)) + ((a & b) ^ (a & c) ^ (b & c))) & M64;
      q = g; g = f; f = e; e = (d + t) & M64; d = c; c = b; b = a; a = (t + u) & M64;
    }
    [a, b, c, d, e, f, g, q].forEach((x, i) => { h[i] = (h[i] + x) & M64; });
  }
  const out = new DataView(new ArrayBuffer(64));
  h.forEach((x, i) => out.setBigUint64(i * 8, x));
  return new Uint8Array(out.buffer, 0, short ? 48 : 64);
}

const dbl = (x) => ((x << 1) ^ (x & 128 ? 0x11b : 0)) & 255, times = (x, n) => { let r = 0; for (; n; n >>= 1, x = dbl(x)) if (n & 1) r ^= x; return r; };
let BOX = null;
const boxes = () => (BOX ??= (() => {
  const s = new Uint8Array(256), inv = new Uint8Array(256), m = [9, 11, 13, 14].map((n) => Uint8Array.from({ length: 256 }, (_, x) => times(x, n)));
  for (let p = 1, q = 1, i = 0; i < 255; i++) { p ^= dbl(p); q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 255; if (q & 128) q ^= 9; const x = q ^ ((q << 1) | (q >> 7)) ^ ((q << 2) | (q >> 6)) ^ ((q << 3) | (q >> 5)) ^ ((q << 4) | (q >> 4)); s[p] = (x ^ 0x63) & 255; }
  s[0] = 0x63; s.forEach((v, i) => { inv[v] = i; });
  return { s, inv, m };
})());
function schedule(key) {
  const { s } = boxes(), n = key.length / 4, rounds = n + 6, w = new Uint8Array(16 * (rounds + 1));
  w.set(key);
  for (let i = n, rc = 1; i < 4 * (rounds + 1); i++) {
    let t = [...w.subarray(i * 4 - 4, i * 4)];
    if (i % n === 0) { t = [s[t[1]] ^ rc, s[t[2]], s[t[3]], s[t[0]]]; rc = dbl(rc); } else if (n > 6 && i % n === 4) t = t.map((x) => s[x]);
    for (let k = 0; k < 4; k++) w[i * 4 + k] = w[(i - n) * 4 + k] ^ t[k];
  }
  return { w, rounds };
}
/** AES-CBC. Without an iv, the first block of the data is the iv. */
export function aesDecrypt(key, data, iv, unpad = true) {
  if (!iv) { iv = data.subarray(0, 16); data = data.subarray(16); }
  const { inv, m: [m9, mb, md, me] } = boxes(), { w, rounds } = schedule(key), n = data.length & ~15, out = new Uint8Array(n), t = new Uint8Array(16), u = new Uint8Array(16);
  for (let o = 0; o < n; o += 16) {
    for (let i = 0; i < 16; i++) t[i] = data[o + i] ^ w[rounds * 16 + i];
    for (let r = rounds - 1; r >= 0; r--) {
      for (let i = 0; i < 16; i++) u[i] = inv[t[(i + 16 - 4 * (i % 4)) % 16]] ^ w[r * 16 + i];
      if (r) for (let c = 0; c < 16; c += 4) { const [a, b, d, e] = [u[c], u[c + 1], u[c + 2], u[c + 3]]; t[c] = me[a] ^ mb[b] ^ md[d] ^ m9[e]; t[c + 1] = m9[a] ^ me[b] ^ mb[d] ^ md[e]; t[c + 2] = md[a] ^ m9[b] ^ me[d] ^ mb[e]; t[c + 3] = mb[a] ^ md[b] ^ m9[d] ^ me[e]; } else t.set(u);
    }
    for (let i = 0; i < 16; i++) out[o + i] = t[i] ^ (o ? data[o - 16 + i] : iv[i]);
  }
  const p = out[n - 1];
  return unpad && n && p > 0 && p <= 16 ? out.subarray(0, n - p) : out;
}
export function aesEncrypt(key, data, iv) {
  const { s } = boxes(), { w, rounds } = schedule(key), out = new Uint8Array(data.length), t = new Uint8Array(16), u = new Uint8Array(16);
  let last = iv;
  for (let o = 0; o < data.length; o += 16) {
    for (let i = 0; i < 16; i++) t[i] = data[o + i] ^ last[i] ^ w[i];
    for (let r = 1; r <= rounds; r++) {
      for (let i = 0; i < 16; i++) u[i] = s[t[(i + 4 * (i % 4)) % 16]];
      for (let c = 0; c < 16; c += 4) { const [a, b, d, e] = [u[c], u[c + 1], u[c + 2], u[c + 3]], x = a ^ b ^ d ^ e; if (r < rounds) { u[c] = a ^ x ^ dbl(a ^ b); u[c + 1] = b ^ x ^ dbl(b ^ d); u[c + 2] = d ^ x ^ dbl(d ^ e); u[c + 3] = e ^ x ^ dbl(e ^ a); } }
      for (let i = 0; i < 16; i++) t[i] = u[i] ^ w[r * 16 + i];
    }
    out.set(t, o); last = out.subarray(o, o + 16);
  }
  return out;
}
/** The hash of PDF 2.0, algorithm 2.B, for an empty password. */
function hardHash(salt) {
  let k = sha256(salt);
  for (let i = 0, last = 0; i < 64 || last > i - 32; i++) {
    const block = new Uint8Array(k.length * 64);
    for (let j = 0; j < 64; j++) block.set(k, j * k.length);
    const e = aesEncrypt(k.subarray(0, 16), block, k.subarray(16, 32)), kind = e.subarray(0, 16).reduce((n, x) => n + x, 0) % 3;
    k = kind === 0 ? sha256(e) : sha512(e, kind === 1);
    last = e[e.length - 1];
    if (i > 2000) break;
  }
  return k.subarray(0, 32);
}

/**
 * Work out how to read a PDF that opens without a password.
 * @returns {((data: Uint8Array, num: number, gen: number) => Uint8Array) | null} null when it needs a real password
 */
export function unlock(doc, enc, id) {
  const get = (k) => doc.resolve(enc.get(k)), str = (k) => bytes(get(k)?.value), V = doc.num(enc.get('V')), R = doc.num(enc.get('R')), P = doc.num(enc.get('P')) | 0;
  if (get('Filter')?.name !== 'Standard') return null;
  let mode = V < 4 ? 'V2' : 'None', n = V === 1 ? 5 : Math.min(16, Math.max(5, doc.num(enc.get('Length'), 40) >> 3));
  if (V >= 4) {
    const f = get('StmF')?.name ?? 'Identity', cf = doc.dict(doc.dict(enc.get('CF'))?.get(f));
    mode = f === 'Identity' ? 'None' : doc.resolve(cf?.get('CFM'))?.name ?? 'None';
    if (V === 4) n = 16;
  }
  if (V >= 4 && mode === 'None') return (d) => d; // only attachments are locked, the pages are plain
  const U = str('U'), O = str('O');
  if (R >= 5) {
    const hash = R === 5 ? sha256 : hardHash;
    if (U.length < 48 || !same(hash(U.subarray(32, 40)), U, 32)) return null;
    const key = aesDecrypt(hash(U.subarray(40, 48)), str('UE').subarray(0, 32), new Uint8Array(16), false);
    return mode === 'None' ? (d) => d : (d) => (d.length >= 32 ? aesDecrypt(key, d) : d.subarray(0, 0));
  }
  const p = Uint8Array.of(P, P >> 8, P >> 16, P >> 24), first = bytes(id);
  let key = md5(join(PAD, O.subarray(0, 32), p, first, R >= 4 && get('EncryptMetadata') === false ? Uint8Array.of(255, 255, 255, 255) : new Uint8Array(0)));
  if (R >= 3) for (let i = 0; i < 50; i++) key = md5(key.subarray(0, n));
  key = key.subarray(0, n);
  let test;
  if (R < 3) test = rc4(key, PAD); else { test = md5(join(PAD, first)); for (let i = 0; i < 20; i++) test = rc4(key.map((x) => x ^ i), test); }
  if (!same(test, U, R < 3 ? 32 : 16)) return null;
  if (mode === 'None') return (d) => d;
  const aes = mode === 'AESV2', salt = aes ? bytes('sAlT') : new Uint8Array(0);
  return (d, num, gen) => { const k = md5(join(key, Uint8Array.of(num, num >> 8, num >> 16, gen, gen >> 8), salt)).subarray(0, Math.min(16, n + 5)); return aes ? (d.length >= 32 ? aesDecrypt(k, d) : d.subarray(0, 0)) : rc4(k, d); };
}
