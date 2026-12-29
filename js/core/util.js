// small helpers shared by everything
export const TAU = Math.PI * 2, DEG = Math.PI / 180;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const wrap = a => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };
export const dampAngle = (a, b, k, dt) => a + wrap(b - a) * (1 - Math.exp(-k * dt));
export const dist2 = (ax, az, bx, bz) => { const x = ax - bx, z = az - bz; return x * x + z * z; };
export function rng(seed) { let s = seed >>> 0 || 1; const f = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.range = (a, b) => a + (b - a) * f(); f.int = n => Math.floor(f() * n); f.pick = a => a[Math.floor(f() * a.length)]; f.sign = () => f() < .5 ? -1 : 1; return f; }
export const hash = (a, b = 0) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const DT = { f32:Float32Array, i16:Int16Array, u16:Uint16Array, i8:Int8Array, u8:Uint8Array, u32:Uint32Array };
function b64(s) { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s); const b = atob(s), n = b.length, u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = b.charCodeAt(i); return u; }
export const base = new URL('../../', import.meta.url).href;       // folder of index.html
const net = { total: 0, done: 0, listeners: [] };
export const progress = net;
async function get(url, kind) {
  net.total++; let err;
  for (let i = 0; i < 3; i++) { try { const r = await fetch(new URL(url, base)); if (!r.ok) throw new Error(r.status + ' ' + url); const d = await r[kind](); net.done++; for (const f of net.listeners) f(net.done, net.total); return d; } catch (e) { err = e; await new Promise(r => setTimeout(r, 300 * (i + 1))); } }
  throw err;
}
export const loadJSON = u => get(u, 'json');
export const loadBuffer = u => get(u, 'arrayBuffer');
/** geometry pack: plain (one base64 text per buffer) or squeezed by tools/publish/squeeze.py */
export async function loadPack(url) { const d = await loadJSON(url), out = {}; if (d.z) await unsqueeze(d, out); else for (const k in d.buffers) { const b = d.buffers[k], u = b64(b.b64); out[k] = new DT[b.dtype](u.buffer, u.byteOffset, u.byteLength / DT[b.dtype].BYTES_PER_ELEMENT); out[k].shape = b.shape; } return { meta: d.meta, buf: out }; }
async function unsqueeze(d, out) {
  const raw = new Uint8Array(await new Response(new Blob([b64(d.z)]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); let t0 = performance.now();
  for (const k in d.bufs) { const b = d.bufs[k], T = DT[b.t], w = T.BYTES_PER_ELEMENT, n = b.n/w, s = raw.subarray(b.o, b.o+b.n), D = b.d; let a;
    if (w === 1) { a = new Uint8Array(s); if (D) for (let i = D; i < n; i++) a[i] += a[i-D]; }
    else if (w === 2) { a = new Uint16Array(n); for (let i = 0; i < n; i++) a[i] = s[i] | s[n+i] << 8; if (D) for (let i = D; i < n; i++) a[i] += a[i-D]; }
    else { a = new Uint32Array(n); const n2 = n*2, n3 = n*3; for (let i = 0; i < n; i++) a[i] = s[i] | s[n+i] << 8 | s[n2+i] << 16 | s[n3+i] << 24; if (D) for (let i = D; i < n; i++) a[i] += a[i-D]; }
    out[k] = new T(a.buffer); out[k].shape = b.s; if (performance.now()-t0 > 24) { await new Promise(r => setTimeout(r, 0)); t0 = performance.now(); } }
}
export async function loadBitmap(url, opt) { return createImageBitmap(await get(url, 'blob'), { premultiplyAlpha:'none', colorSpaceConversion:'none', ...opt }); }
export class Emitter { constructor() { this.h = {}; } on(e, f) { (this.h[e] ||= []).push(f); return () => { this.h[e] = this.h[e].filter(x => x !== f); }; } emit(e, ...a) { for (const f of this.h[e] || []) f(...a); } }
export const idle = () => new Promise(r => setTimeout(r, 0));
