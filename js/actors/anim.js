// Skeletons, motion clips and poses. 23 bones; everybody of one sex shares one skeleton, so a single table of baked frames animates a whole crowd,
// while people close to the camera get their own blended pose (locomotion mix, arm layers, head turning, ragdolls).
import { THREE } from '../render/shared.js';
import { loadPack, clamp, smooth } from '../core/util.js';
export const B = { root:0, pelvis:1, spine:2, spine1:3, spine2:4, neck:5, head:6, clavL:7, armL:8, foreL:9, handL:10, clavR:11, armR:12, foreR:13, handR:14, thighL:15, calfL:16, footL:17, toeL:18, thighR:19, calfR:20, footR:21, toeR:22 };
export const NB = 23, NQ = NB*4, PN = NQ+3;                      // a pose = 23 local quaternions + pelvis offset in metres
const mask = f => { const m = new Float32Array(NB); for (const k in B) m[B[k]] = f[k] ?? 0; return m; };
export const MASK = {
  upper: mask({ spine:.35, spine1:.7, spine2:1, neck:1, head:1, clavL:1, armL:1, foreL:1, handL:1, clavR:1, armR:1, foreR:1, handR:1 }),
  arms:  mask({ spine2:.25, clavL:1, armL:1, foreL:1, handL:1, clavR:1, armR:1, foreR:1, handR:1 }),
  armR:  mask({ clavR:1, armR:1, foreR:1, handR:1 }), armL: mask({ clavL:1, armL:1, foreL:1, handL:1 }), full: mask(Object.fromEntries(Object.keys(B).map(k => [k, 1]))),
};
export class Skel {
  constructor(m, parents) {
    this.par = parents; this.scale = m.posScale; this.T = new Float32Array(m.restT.flat()); this.R = new Float32Array(m.restR.flat()); this.g = new Float32Array(NB*7); this.top = m.height;
    this.bind = new Float32Array(NB*7); this.inv = null; this.fk(this.R, [0,0,0]); this.bind.set(this.g);
  }
  /** global transforms (quaternion + position, 7 floats per bone) of a pose; `ex` = extra model-space turns {bone:[x,y,z,w]} */
  fk(q, p, ex, G = this.g) {
    const T = this.T, par = this.par; for (let b = 0; b < NB; b++) {
      const i = b*4, o = b*7, t = b*3; let x = q[i], y = q[i+1], z = q[i+2], w = q[i+3], tx = T[t], ty = T[t+1], tz = T[t+2]; if (b === 1) { tx += p[0]; ty += p[1]; tz += p[2]; }
      if (b) { const a = par[b]*7, ax = G[a], ay = G[a+1], az = G[a+2], aw = G[a+3], ux = 2*(ay*tz-az*ty), uy = 2*(az*tx-ax*tz), uz = 2*(ax*ty-ay*tx); G[o+4] = G[a+4]+tx+aw*ux+ay*uz-az*uy; G[o+5] = G[a+5]+ty+aw*uy+az*ux-ax*uz; G[o+6] = G[a+6]+tz+aw*uz+ax*uy-ay*ux; const nx = aw*x+ax*w+ay*z-az*y, ny = aw*y-ax*z+ay*w+az*x, nz = aw*z+ax*y-ay*x+az*w; w = aw*w-ax*x-ay*y-az*z; x = nx; y = ny; z = nz; } else { G[o+4] = tx; G[o+5] = ty; G[o+6] = tz; }
      const e = ex && ex[b]; if (e) { const [ax, ay, az, aw] = e, nx = aw*x+ax*w+ay*z-az*y, ny = aw*y-ax*z+ay*w+az*x, nz = aw*z+ax*y-ay*x+az*w; w = aw*w-ax*x-ay*y-az*z; x = nx; y = ny; z = nz; }
      G[o] = x; G[o+1] = y; G[o+2] = z; G[o+3] = w;
    } return G;
  }
  /** globals -> what the shader needs: turn and shift relative to the bind pose, 8 floats per bone */
  skin(out, o, G = this.g) { const I = this.bind; for (let b = 0; b < NB; b++, o += 8) { const k = b*7, x = G[k], y = G[k+1], z = G[k+2], w = G[k+3], a = -I[k], c = -I[k+1], d = -I[k+2], e = I[k+3], X = w*a+x*e+y*d-z*c, Y = w*c-x*d+y*e+z*a, Z = w*d+x*c-y*a+z*e, W = w*e-x*a-y*c-z*d, px = I[k+4], py = I[k+5], pz = I[k+6], ux = 2*(Y*pz-Z*py), uy = 2*(Z*px-X*pz), uz = 2*(X*py-Y*px); out[o] = X; out[o+1] = Y; out[o+2] = Z; out[o+3] = W; out[o+4] = G[k+4]-(px+W*ux+Y*uz-Z*uy); out[o+5] = G[k+5]-(py+W*uy+Z*ux-X*uz); out[o+6] = G[k+6]-(pz+W*uz+X*uy-Y*ux); out[o+7] = 0; } }
}
export const FRAMES_PER_ROW = 22, TW = FRAMES_PER_ROW*NB*2;    // layout of the frame table: 2 texels per bone
export class Clips {
  static async load(hero, some) { const p = await loadPack('assets/chars/clips.pack.json'); return new Clips(p, hero, some); }
  /** m, f = meta records with the rest pose of a man and a woman */
  constructor(p, m, f) {
    const M = p.meta; this.R = p.buf.rot; this.P = p.buf.pos; this.skel = { m:new Skel(m, M.parents), f:new Skel(f, M.parents) }; this.by = {}; this.list = M.clips; const R = this.R;
    for (const c of M.clips) { c.dur = (c.frames-1)/c.fps; c.sk = c.sex === 'f' ? this.skel.f : this.skel.m; (this.by[c.name] ||= {})[c.sex] = c; for (let i = c.start+1; i < c.start+c.frames; i++) for (let b = 0; b < NB; b++) { const k = (i*NB+b)*4, j = k-NQ; if (R[k]*R[j]+R[k+1]*R[j+1]+R[k+2]*R[j+2]+R[k+3]*R[j+3] < 0) for (let n = 0; n < 4; n++) R[k+n] = Math.max(-32767, -R[k+n]); } }
    this.bake();
  }
  get(name, sex) { const e = this.by[name]; return e ? e[sex] || e.a || e.m || e.f : null; }
  has(name) { return !!this.by[name]; }
  /** table of all frames for the vertex shader + facts per clip: foot phase, hip height, lowest point */
  bake() {
    const n = this.P.length/3, W = TW, H = Math.ceil(n/FRAMES_PER_ROW), D = new Uint16Array(W*H*4), q = new Float32Array(NQ), out = new Float32Array(NB*8), h = THREE.DataUtils.toHalfFloat; D.fill(0);
    for (const c of this.list) { let best = -9; const s = c.sk.scale/1000; for (let i = 0; i < c.frames; i++) { const f = c.start+i; for (let k = 0; k < NQ; k++) q[k] = this.R[f*NQ+k]/32767; const G = c.sk.fk(q, [this.P[f*3]*s, this.P[f*3+1]*s, this.P[f*3+2]*s]); if (!i) c.hip = [G[11], G[12], G[13]]; const lf = G[B.footL*7+6]-G[B.footR*7+6]; if (i < c.frames-1 && lf > best) { best = lf; c.ph = i/(c.frames-1); } c.sk.skin(out, 0); let o = ((f/FRAMES_PER_ROW|0)*W+(f%FRAMES_PER_ROW)*NB*2)*4; for (let k = 0; k < NB*8; k++) D[o+k] = h(out[k]); } }
    const t = this.tex = new THREE.DataTexture(D, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  }
  /** local pose of a clip at time t (seconds) */
  sample(c, t, out) {
    const n = c.frames-1; let f = t*c.fps; if (c.loop) { f %= n; if (f < 0) f += n; } else f = clamp(f, 0, n); const i = Math.min(f|0, n), k = f-i, j = i < n ? NQ : 0, a = (c.start+i)*NQ, R = this.R, s0 = (1-k)/32767, s1 = k/32767; for (let q = 0; q < NQ; q++) out[q] = R[a+q]*s0+R[a+q+j]*s1; const p = (c.start+i)*3, e = i < n ? 3 : 0, s = c.sk.scale/1000, P = this.P; out[NQ] = (P[p]*(1-k)+P[p+e]*k)*s; out[NQ+1] = (P[p+1]*(1-k)+P[p+1+e]*k)*s; out[NQ+2] = (P[p+2]*(1-k)+P[p+2+e]*k)*s; return out;
  }
  phase(c, p, out) { return this.sample(c, ((p+c.ph)%1)*c.dur, out); }
}
/** a := a*(1-w) + b*w, optionally with a weight per bone */
export function mix(a, b, w, m) { if (w <= 0) return a; for (let i = 0; i < NB; i++) { const k = i*4, v = m ? w*m[i] : w; if (v <= 0) continue; const s = a[k]*b[k]+a[k+1]*b[k+1]+a[k+2]*b[k+2]+a[k+3]*b[k+3] < 0 ? -v : v, u = 1-v; a[k] = a[k]*u+b[k]*s; a[k+1] = a[k+1]*u+b[k+1]*s; a[k+2] = a[k+2]*u+b[k+2]*s; a[k+3] = a[k+3]*u+b[k+3]*s; } const v = m ? w*m[1] : w; for (let k = NQ; k < PN; k++) a[k] += (b[k]-a[k])*v; return a; }
export function unit(a) { for (let k = 0; k < NQ; k += 4) { const l = 1/(Math.hypot(a[k], a[k+1], a[k+2], a[k+3]) || 1); a[k] *= l; a[k+1] *= l; a[k+2] *= l; a[k+3] *= l; } return a; }
const T1 = new Float32Array(PN), T2 = new Float32Array(PN), T3 = new Float32Array(PN);
const LOCO = { idle:'idle_neutral_1', walk:'walk_neutral_1', run:'run_neutral_1', sprint:'run_fast' };
/** one individually animated person */
export class Animator {
  constructor(lib, sex, loco) { this.lib = lib; this.sex = sex; this.sk = lib.skel[sex]; this.pose = new Float32Array(PN); this.from = new Float32Array(PN); this.fade = 1; this.ft = .22; this.mode = 'loco'; this.clip = null; this.t = Math.random()*4; this.rate = 1; this.p = Math.random(); this.v = 0; this.layers = []; this.ex = {}; this.yawL = 0; this.pitchL = 0; this.lean = [0,0]; this.setLoco(loco); this.G = new Float32Array(NB*7); this.done = false; }
  setLoco(o) { this.L = {}; for (const k in LOCO) this.L[k] = this.lib.get(o?.[k] || LOCO[k], this.sex) || this.lib.get(LOCO[k], this.sex); }
  cut(t = .22) { this.from.set(this.pose); this.fade = this.fresh === undefined ? 1 : 0; this.ft = t; }
  /** full-body clip; returns its length in seconds */
  play(name, o = {}) { const c = this.lib.get(name, this.sex); if (!c) return 0; if (this.mode === 'clip' && this.clip === c && !o.restart) return c.dur; this.cut(o.fade ?? .2); this.mode = 'clip'; this.clip = c; this.t = o.at || 0; this.rate = o.rate || 1; this.done = false; this.next = o.next; this.hold = o.hold; return c.dur/this.rate; }
  /** back to walking and standing */
  loco(fade = .25) { if (this.mode === 'loco') return; this.cut(fade); this.mode = 'loco'; this.clip = null; }
  /** arm or upper-body clip on top of the rest; name null = fade out */
  layer(slot, name, o = {}) { let l = this.layers.find(x => x.slot === slot); if (!name) { if (l) l.to = 0; return 0; } const c = this.lib.get(name, this.sex); if (!c) return 0; if (l && l.c === c && !o.restart) { l.to = o.w ?? 1; return c.dur; } if (l) this.layers.splice(this.layers.indexOf(l), 1); this.layers.push(l = { slot, c, t:o.at || 0, w:l ? l.w*.5 : 0, to:o.w ?? 1, m:MASK[o.mask || 'upper'], in:o.fade || .16, rate:o.rate || 1, once:o.once ?? !c.loop }); return c.dur/l.rate; }
  update(dt) {
    const L = this.lib, P = this.pose; this.t += dt*this.rate;
    if (this.mode === 'loco') {
      const v = this.v, S = this.L, a = S.walk, b = S.run, c = S.sprint; let A, Bc = null, w = 0, str; const len = x => x.speed*x.dur;
      if (v < a.speed) { A = a; str = len(a)*clamp(v/a.speed, .55, 1); } else if (v < b.speed) { A = a; Bc = b; w = smooth(a.speed*1.12, b.speed*.92, v); str = len(a)*(1-w)+len(b)*w; } else { A = b; Bc = c; w = smooth(b.speed*1.04, c.speed*.97, v); str = len(b)*(1-w)+len(c)*w; }
      this.p = (this.p+dt*Math.max(v, .1)/str) % 1; const k = smooth(.04, .62, v); if (k < 1) L.sample(S.idle, this.t, P); if (k > 0) { const D = k < 1 ? T1 : P; L.phase(A, this.p, D); if (Bc && w > 0) mix(D, L.phase(Bc, this.p, T2), w); if (k < 1) mix(P, T1, k); }
    } else if (this.mode === 'clip') { const c = this.clip; L.sample(c, this.t, P); if (!c.loop && this.t >= c.dur && !this.done) { this.done = true; if (this.next) { const n = this.next; this.next = null; if (n === 'loco') { unit(P); this.loco(.25); } else { unit(P); this.play(n, { fade:.25 }); } } } }
    for (let i = this.layers.length-1; i >= 0; i--) { const l = this.layers[i]; l.t += dt*l.rate; if (l.once && l.t > l.c.dur-l.in) l.to = 0; l.w += clamp(l.to-l.w, -dt/l.in, dt/l.in); if (l.w <= 0 && l.to <= 0) { this.layers.splice(i, 1); continue; } mix(P, L.sample(l.c, l.t, T3), l.w*l.w*(3-2*l.w), l.m); }
    if (this.fade < 1) { this.fade = Math.min(1, this.fade+dt/this.ft); const f = this.fade; mix(P, this.from, 1-f*f*(3-2*f)); } unit(P); this.fresh = 1;
  }
  /** turn head and chest towards a direction relative to the body (radians) */
  gaze(yaw, pitch, dt) { const k = 1-Math.exp(-7*dt); this.yawL += (clamp(yaw, -1.25, 1.25)-this.yawL)*k; this.pitchL += (clamp(pitch, -.6, .7)-this.pitchL)*k; }
  /** globals of the final pose (model space, metres) */
  solve() { const E = this.ex; for (const b in E) delete E[b]; const y = this.yawL, p = this.pitchL; if (Math.abs(y)+Math.abs(p) > .004) { const f = (b, k, kp) => { const a = y*k/2, c = p*kp/2, sy = Math.sin(a), cy = Math.cos(a), sx = Math.sin(c), cx = Math.cos(c); E[b] = [cy*sx, sy*cx, -sy*sx, cy*cx]; }; f(B.spine2, .22, .1); f(B.neck, .28, .3); f(B.head, .42, .5); } const l = this.lean; if (l[0] || l[1]) { const a = l[0]/2, c = l[1]/2; E[B.pelvis] = [Math.sin(a), 0, Math.sin(c), Math.cos(a)*Math.cos(c)]; } const q = this.pose; return this.sk.fk(q, [q[NQ], q[NQ+1], q[NQ+2]], E, this.G); }
}
