// The crowd of a rally: tens of thousands of people close together. This file knows where everybody stands and what everybody does at this moment, and decides who is drawn how:
// far away as a picture (far.js), nearby as a simple moving figure, within arm's reach as a full person (people.js). All three show the same human being in the same moment.
import { THREE } from '../render/shared.js';
import { clamp, damp, dampAngle, rng, dist2 } from '../core/util.js';
import { CLOTHES } from '../../data/people.js';
import { PLACE, KIPPOT, FLAGS, SHOVES, BANDS } from '../../data/rally.js';
import { PropGeo } from '../actors/bodies.js';
import { CrowdAtlas, SIZE as PIC } from './atlas.js';
import { FarCrowd, FS, CU } from './far.js';
import { Banners, sheet } from './banners.js';
import { MV } from './moves.js';
const fr = v => v-Math.floor(v), CELL = 4, BLOCK = 10, RS = .5, WALK = new Set([0,1,2,3,4,5,6,7,8,12,25,32]), ROAD = new Set([0,1,32]);
const VF = new THREE.Frustum(), VM = new THREE.Matrix4(), QY = { x:0, y:0, z:0, w:1 }, K = { girth:0, tone:1, tint:[1,1,1,0], seed:0 };
const DRUM = [['drum','hip',[0,.10,.30],[.03,.14,.55]]], MEGA = [['mega','head',[-.02,-.075,.17],[.80,.80,.78]]];
const CW = CLOTHES.reduce((a, c) => a+c[0], 0);
/** what a crowd does: shares of people per motion for front, middle, back and edge. Whoever is left over stands, looks around or folds the arms */
const MODES = {
  calm:  [['listen',.16,'arms',.10,'talk',.10,'film',.05,'text',.08], ['listen',.10,'arms',.10,'talk',.18,'film',.04,'text',.10], ['arms',.09,'talk',.26,'text',.11,'film',.03], ['arms',.12,'talk',.26,'text',.12,'film',.05]],
  listen:[['listen',.34,'arms',.14,'film',.15,'light',.02], ['listen',.28,'arms',.15,'film',.10,'talk',.05], ['listen',.18,'arms',.14,'film',.07,'talk',.14,'text',.05], ['listen',.12,'arms',.15,'film',.08,'talk',.18,'text',.07]],
  clap:  [['clap',.58,'clap2',.16,'cheer',.06,'film',.10], ['clap',.52,'clap2',.12,'film',.08], ['clap',.40,'clap2',.06,'film',.06,'arms',.08], ['clap',.26,'film',.08,'arms',.12,'talk',.12]],
  cheer: [['cheer',.40,'clap2',.20,'chant',.12,'jump',.08,'film',.08], ['cheer',.34,'clap2',.20,'clap',.14,'film',.08], ['cheer',.26,'clap',.26,'film',.07,'clap2',.08], ['clap',.24,'cheer',.12,'film',.10,'talk',.10]],
  chant: [['chant',.56,'jump',.12,'clap2',.12,'film',.07,'clap',.05], ['chant',.48,'clap2',.12,'clap',.12,'film',.07,'jump',.04], ['chant',.36,'clap',.18,'film',.06,'arms',.08], ['chant',.18,'clap',.16,'film',.10,'arms',.12,'talk',.10]],
  jump:  [['jump',.62,'chant',.18,'clap2',.08,'film',.06], ['jump',.42,'chant',.22,'clap2',.12,'film',.06], ['jump',.20,'chant',.24,'clap',.18,'film',.06], ['clap',.22,'chant',.12,'film',.12,'talk',.08]],
  light: [['light',.86], ['light',.80], ['light',.66,'arms',.06], ['light',.42,'film',.10,'talk',.12]],
  sing:  [['sway',.60,'light',.14,'clap',.10], ['sway',.54,'light',.12,'clap',.08], ['sway',.40,'light',.08,'listen',.10,'arms',.08], ['sway',.18,'listen',.14,'arms',.14,'film',.08,'talk',.10]],
  boo:   [['chant',.40,'cheer',.14,'hands',.06,'film',.08], ['chant',.34,'cheer',.10,'film',.07,'arms',.08], ['chant',.22,'arms',.16,'film',.06], ['chant',.10,'arms',.20,'film',.09,'talk',.12]],
};
export const DENS = d => { const D = PLACE.density; for (let i = 1; i < D.length; i++) if (d < D[i][0]) { const a = D[i-1], b = D[i]; return a[1]+(b[1]-a[1])*(d-a[0])/(b[0]-a[0]); } return D[D.length-1][1]*Math.max(0, 1-(d-740)/60); };
export class Crowd {
  constructor(g) {
    this.g = g; this.shoves = SHOVES; this.n = 0; this.t = 0; this.beat = 0; this.on = false; this.full = []; this.loose = []; this.near = { low:13, medium:17, high:23, ultra:28 }[g.R.preset] || 17; this.cap = { low:22, medium:36, high:56, ultra:74 }[g.R.preset] || 36; this.reach = 4; this.mode = 'calm'; this.r = Math.random; this.hush = 0;
    this.brain = (p, dt) => this.mind(p, dt); g.on('harm', e => { if (this.on && this.inside(e.p.x, e.p.z)) this.scare(e.p.x, e.p.z, e.dead ? 16 : e.how === 'fist' ? 3.5 : 8, e.how === 'fist' ? .4 : .8); }); g.on('crash', (c, e) => { if (this.on && e.dv > 2.4 && this.inside(e.x, e.z)) this.scare(e.x, e.z, 9, .7); });
  }
  inside(x, z, m = 0) { return x > PLACE.x0-m && x < PLACE.x1+20+m && z > PLACE.z0-m && z < PLACE.z1+m; }
  // ------------------------------------------------------------------ setting up
  /** half-metre map of the places where somebody can stand: 0 no, 1 pavement and square, 2 roadway */
  raster(keep = []) {
    const P = PLACE, g = this.g, x0 = this.x0 = P.x0-20, z0 = this.z0 = P.z0-24, W = this.W = Math.ceil((P.x1+34-x0)/RS), H = this.H = Math.ceil((P.z1+24-z0)/RS), R = this.R = new Uint8Array(W*H); this.nx = Math.ceil(W*RS/CELL); this.nz = Math.ceil(H*RS/CELL);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const s = g.ground.surface(x0+(i+.5)*RS, z0+(j+.5)*RS); R[j*W+i] = WALK.has(s) ? (ROAD.has(s) ? 2 : 1) : 0; }
    const cut = (x, z, hx, hz, yaw, m) => { const r = Math.hypot(hx, hz)+m, c = Math.cos(yaw), s = Math.sin(yaw); for (let j = Math.max(0, Math.floor((z-r-z0)/RS)); j <= Math.min(H-1, Math.floor((z+r-z0)/RS)); j++) for (let i = Math.max(0, Math.floor((x-r-x0)/RS)); i <= Math.min(W-1, Math.floor((x+r-x0)/RS)); i++) { const dx = x0+(i+.5)*RS-x, dz = z0+(j+.5)*RS-z, a = Math.abs(dx*c-dz*s), b = Math.abs(dx*s+dz*c); if (a < hx+m && b < hz+m) R[j*W+i] = 0; } };
    for (const c of g.phys.scells.values()) { if (c.x < x0-64 || c.x > x0+W*RS+64 || c.z < z0-64 || c.z > z0+H*RS+64) continue; for (const e of c.l) { if (e.off) continue; const [x, y, z, p, q, r] = e.a; if (y-q > g.city.T(x, z)+2.1) continue; e.kind === 'cyl' ? cut(x, z, p*.8, p*.8, 0, .28) : cut(x, z, p, r, e.yaw, .28); } }
    for (const l of g.graph.links) if (l.low) for (let s = 0; s <= l.len; s += 1.5) { const p = g.graph.at(l, s, l.mid); if (Math.abs(p.y-g.city.T(p.x, p.z)) > .35) cut(p.x, p.z, l.w/2+.6, 1, p.yaw, .2); } for (const k of keep) cut(...k, .2);
  }
  free(x, z) { const i = Math.floor((x-this.x0)/RS), j = Math.floor((z-this.z0)/RS); return i < 0 || j < 0 || i >= this.W || j >= this.H ? 0 : this.R[j*this.W+i]; }
  /** finds a place for n people: dense at the stage, looser towards Ibn Gabirol, never closer than two shoulders */
  place(n, seed) {
    const P = PLACE, r = rng(seed), S = P.stage, L = []; let sum = 0; for (let x = P.x0; x < P.x1; x++) for (let z = P.z0-7; z < P.z1+7; z++) { const f = this.free(x+.5, z+.5); if (!f) continue; const out = z < P.z0 || z >= P.z1; if (out && f !== 2) continue; const d = S.x-x; if (d < 11) continue; const w = Math.sin(x*.11+Math.sin(z*.17)*2)*Math.sin(z*.23+x*.031), q = DENS(d)*(out ? .4 : f === 2 ? 1 : .6)*(.86+.24*w); L.push([x, z, q, d]); sum += q; }
    // a smaller crowd stays dense at the stage and gets thinner towards the end of the street
    if (sum > n) { const b = .55*n/sum, tot = l => L.reduce((a, q) => a+q[2]*(b+(1-b)*Math.exp(-q[3]/l)), 0); let lo = 5, hi = 5000; for (let i = 0; i < 22; i++) { const m = Math.sqrt(lo*hi); tot(m) > n ? hi = m : lo = m; } for (const q of L) q[2] *= b+(1-b)*Math.exp(-q[3]/lo); sum = n; }
    const k = Math.min(1.12, n/sum), W = this.W, O = new Int32Array(W*this.H).fill(-1), X = [], Z = []; const near = (x, z, m) => { const i = Math.floor((x-this.x0)/RS), j = Math.floor((z-this.z0)/RS); for (let b = j-1; b <= j+1; b++) for (let a = i-1; a <= i+1; a++) { const o = O[b*W+a]; if (o >= 0 && (X[o]-x)**2+(Z[o]-z)**2 < m*m) return true; } return O[j*W+i] >= 0; };
    for (const [x, z, q] of L) { let c = Math.floor(q*k+r()); for (; c > 0; c--) for (let t = 0; t < 7; t++) { const px = x+r(), pz = z+r(); if (!this.free(px, pz) || near(px, pz, .44)) continue; O[Math.floor((pz-this.z0)/RS)*W+Math.floor((px-this.x0)/RS)] = X.length; X.push(px); Z.push(pz); break; } } return [X, Z];
  }
  /** loads figures, takes their pictures and fills the street; `step` lets the game draw in between */
  async build(R, n, step = async () => {}, keep) {
    const g = this.g, B = g.bodies, max = { low:12, medium:18, high:27, ultra:31 }[g.R.preset] || 18, W = B.idx.map(a => [a, R.figures[a.id] ?? 1]).filter(q => q[1] > 0).sort((a, b) => b[1]-a[1]).slice(0, max); if (!this.at) { this.at = new CrowdAtlas(B, PIC[g.R.preset] || PIC.medium, max+4); this.ban = new Banners(g.R, B.lib); }
    for (let i = 0; i < W.length; i += 4) { await B.need(W.slice(i, i+4).map(q => q[0].id)); for (const [a] of W.slice(i, i+4)) { if (B.av[a.id].slots) { this.at.take(B.av[a.id], g.R.preset === 'low' ? 2 : 1); await step(); } } } this.at.finish(); const who = W.map(q => [B.av[q[0].id], q[1]]).filter(q => this.at.layer.has(q[0].id)), ws = who.reduce((a, q) => a+q[1], 0), pick = t => { t *= ws; for (const q of who) if ((t -= q[1]) <= 0) return q[0]; return who[0][0]; };
    this.raster(keep); await step(); const [X, Z] = this.place(n, R.era); this.n = n = X.length; await step(); const id = Array.from({ length:n }, (_, i) => i), key = X.map((x, i) => Math.floor((x-this.x0)/CELL)*this.nz+Math.floor((Z[i]-this.z0)/CELL)); id.sort((a, b) => key[a]-key[b]); const C = this.cs = new Int32Array(this.nx*this.nz+1); for (const k of key) C[k+1]++; for (let i = 0; i < C.length-1; i++) C[i+1] += C[i];
    const F = this.F = new Float32Array(n*FS), T = this.T = new Uint8Array(n*8); this.who = new Array(n); this.zone = new Uint8Array(n); this.ds = new Float32Array(n); this.role = new Float32Array(n); this.bi = new Int32Array(n).fill(-1); this.runT = new Float32Array(n); this.kip = new Uint8Array(n); const r = rng(R.era+5), S = PLACE.stage, bans = [], { t:tex, size } = await sheet(R), fl = Object.entries(R.mix), SW = R.shirts.reduce((a, c) => a+c[0], 0), sy = g.city.T(S.x, S.z); CU.uSt.value.set(S.x, sy, S.z, 0); this.sx = S.x; this.sz = S.z;
    for (const U2 of [CU, B.un]) U2.uKp.value.forEach((v, i) => i && KIPPOT[i-1] ? v.set(...KIPPOT[i-1].map(q => q**2.2)) : v.set(-1, 0, 0)); let tick = performance.now();
    for (let a = 0; a < n; a++) {
      const x = X[id[a]], z = Z[id[a]], o = a*FS, av = pick(r()), base = g.city.T(x, z), y = g.phys.floor(x, z, base+1.1, 1.6) ?? base+.02, d = Math.hypot(x-S.x, z-S.z), edge = this.free(x, z) === 1; const u = r(), face = Math.atan2(S.x-x, S.z-z); this.zone[a] = edge && d > 60 ? 3 : d < 70 ? 0 : d < 260 ? 1 : 2; const turn = r() < (this.zone[a] === 3 ? .42 : d < 90 ? .04 : .13); this.who[a] = av; this.ds[a] = d; let role = 0; const seed = r();
      const s = (av.sex === 'f' ? .935 : .945)+r()*.095, yaw = turn ? r()*6.283 : face+(r()-.5)*(.35+d*.0011), tone = .80+r()*.34, girth = (r()*r()*.030-.004)*(av.tags.includes('older') ? 1.5 : 1);
      if (u < R.flags*(d < 260 ? 1 : .7)) { role = MV.flag+1; let t = r(), c = 0; for (const [k2, w] of fl) if ((t -= w) <= 0) { c = +k2; break; } const w = .95+r()*.55; this.bi[a] = bans.length; bans.push({ x, y, z, yaw, size:s, seed, ds:d, sign:false, cell:c, w, h:w*(c === FLAGS.IL || c === FLAGS.BLUE ? .727 : .66), pole:.75+r()*.75 }); } else if (u < R.flags+R.signs && size.length) { role = MV.sign+1; const c = Math.floor(r()*size.length), [w, h] = size[c]; this.bi[a] = bans.length; bans.push({ x, y, z, yaw, size:s, seed, ds:d, sign:true, cell:8+c, w, h, pole:.42 }); }
      this.role[a] = role; F[o] = x; F[o+1] = y; F[o+2] = z; F[o+3] = yaw; F[o+7] = role; F[o+8] = this.at.layer.get(av.id); F[o+9] = s; F[o+10] = seed; F[o+11] = av.lum; let q = null; if (av.tintable && r() < .88) { if (r() < .42) { let t = r()*SW; for (const c of R.shirts) if ((t -= c[0]) <= 0) { q = c; break; } } if (!q) { let t = r()*CW; for (const c of CLOTHES) if ((t -= c[0]) <= 0) { q = c; break; } } }
      if (q) { const v = .9+r()*.2; T[a*8] = clamp(q[1]*v, 0, 255); T[a*8+1] = clamp(q[2]*v, 0, 255); T[a*8+2] = clamp(q[3]*v, 0, 255); T[a*8+3] = 255; } T[a*8+4] = tone*127.5; T[a*8+5] = clamp(girth*1.6)*255; T[a*8+6] = Math.round(this.zone[a]*63.75); if (av.sex === 'm' && r() < R.kippa && !/beanie|helmet|hood_up|cap/.test(av.tags.join())) T[a*8+7] = this.kip[a] = 1+Math.floor(r()*r()*KIPPOT.length); this.girth ||= []; this.girth[a] = girth; if (performance.now()-tick > 12) { await step(); tick = performance.now(); }
    }
    this.bands = this.band(X, Z, id); this.far = new FarCrowd(g.R, this.at, F, T, [...this.ban.hand('phone_light'), ...this.ban.hand('film')]); this.far.F.count = n; const NB = Math.ceil(this.nx/BLOCK); this.blocks = []; for (let b = 0; b < NB; b++) { const s = C[b*BLOCK*this.nz], e = C[Math.min(this.nx, (b+1)*BLOCK)*this.nz]; if (e <= s) continue; const c = this.far.cell(s, e-s), x = this.x0+(b+.5)*BLOCK*CELL; c.g.boundingSphere.center.set(x, g.city.T(x, -64)+1.5, (PLACE.z0+PLACE.z1)/2); c.g.boundingSphere.radius = 48; this.blocks.push(c); }
    this.own = bans.length; bans.push({ x:0, y:-50, z:0, yaw:0, size:0, seed:.37, ds:-1, sign:false, cell:FLAGS.IL, w:1.25, h:.91, pole:1.15 }); this.ban.build(bans, tex); this.t = 0; this.beat = 0; this.set('calm'); this.set('calm'); this.on = true; return n;
  }
  /** rings of drummers with somebody who leads the chants through a megaphone */
  band(X, Z, id) {
    const S = PLACE.stage, F = this.F, n = this.n, out = []; this.gear(); for (const [dx, cz] of BANDS) { const cx = S.x+dx, L = []; for (let a = 0; a < n; a++) { const o = a*FS, d = (F[o]-cx)**2+(F[o+2]-cz)**2; if (d < 30 && this.role[a] === 0) L.push([d, a]); } if (L.length < 12) continue; L.sort((p, q) => p[0]-q[0]); L.slice(0, 8).forEach(([, a], i) => { const o = a*FS, lead = i === 0; this.role[a] = F[o+7] = (lead ? MV.mega : MV.drum)+1; const A = i*.8976, R = lead ? 0 : 1.35; F[o] = cx+Math.sin(A)*R; F[o+2] = cz+Math.cos(A)*R; F[o+3] = lead ? Math.atan2(S.x-cx, S.z-cz) : A+Math.PI; }); for (const [d, a] of L.slice(8)) if (d < 4.6) { const o = a*FS, k = 2.25/Math.max(.3, Math.sqrt(d)); F[o] = cx+(F[o]-cx)*k; F[o+2] = cz+(F[o+2]-cz)*k; if (this.role[a] === 0) F[o+3] = Math.atan2(cx-F[o], cz-F[o+2]); } out.push({ x:cx, z:cz, y:this.g.city.T(cx, cz)+1.1 }); } return out;
  }
  /** drum on a strap and megaphone */
  gear() {
    const B = this.g.bodies; if (B.props.drum) return; const chrome = [.72,.73,.75], skin = [.90,.88,.82]; let p = new PropGeo(); p.tube([0,-.13,0], [0,.13,0], .185, .185, [1,1,1], 1, 18, false); for (const y of [-.13, .118]) p.tube([0,y,0], [0,y+.022,0], .195, .195, chrome, 3, 18, false); p.tube([0,.128,0], [0,.131,0], .184, .184, skin, 0, 18); for (let i = 0; i < 6; i++) { const a = i*1.047; p.tube([Math.sin(a)*.196,-.12,Math.cos(a)*.196], [Math.sin(a)*.196,.125,Math.cos(a)*.196], .006, .006, chrome, 3, 4, false); } p.tube([-.17,.12,-.08], [-.13,.50,-.17], .014, .014, [.05,.05,.055], 0, 5, false); p.tube([.17,.12,-.08], [.10,.52,-.17], .014, .014, [.05,.05,.055], 0, 5, false); B.prop('drum', p);
    p = new PropGeo(); p.tube([0,0,-.02], [0,0,.10], .045, .045, [.08,.08,.085], 0, 12); p.tube([0,0,.09], [0,.012,.31], .045, .125, [1,1,1], 1, 16, false); p.tube([0,.012,.312], [0,0,.10], .118, .04, [.16,.16,.17], 0, 16, false); p.tube([0,.012,.305], [0,.012,.318], .128, .128, [.10,.10,.11], 0, 16, false); p.tube([0,-.02,.03], [0,-.13,.02], .016, .018, [.08,.08,.085], 0, 8); B.prop('mega', p);
  }
  /** what somebody with this role carries */
  carries(role) { return role === MV.drum+1 ? DRUM : role === MV.mega+1 ? MEGA : null; }
  clear() { this.on = false; for (const p of [...this.full]) this.g.people.remove(p); this.full.length = 0; this.loose.length = 0; this.far?.clear(); this.far = null; this.ban?.clear(); this.n = 0; }
  // ------------------------------------------------------------------ what everybody does
  /** a new mood; it travels through the street from the stage like the sound does */
  set(mode) {
    this.mode = mode; const N = CU.uMd.value, O = CU.uMo.value; N.forEach((v, i) => O[i].copy(v)); this.old = this.tab || []; this.tab = []; MODES[mode].forEach((m, z) => { let s = 0; for (let i = 0; i < 8; i++) { const k = z*8+i, name = m[i*2]; if (name) { s += m[i*2+1]; N[k].set(s, MV[name]); } else N[k].set(-1, 0); this.tab[k] = [N[k].x, N[k].y]; } }); if (!this.old.length) this.old = this.tab; this.tc = this.t; CU.uCr2.value.set(this.t, 0, 0, 1);
  }
  move(role, sd, zone, ds) { if (role > .5) return role-1; const h = fr(sd*61.7+Math.floor((this.t+sd*50)/(6+sd*5))*.6180339)*(1.35-.65*Math.exp(-ds/70)), T = this.t-ds*.003-sd*.35 > this.tc ? this.tab : this.old, z = zone*8; for (let i = 0; i < 8; i++) if (h < T[z+i][0]) return T[z+i][1]; const q = fr(sd*17.3); return q < .36 ? 0 : q < .66 ? 1 : q < .84 ? 2 : q < .94 ? 3 : 4; }
  cyc(m, sd, ds) { const q = this.at.mv[m]; return q.beat ? this.beat*q.rate+sd*.13-ds*.0011 : this.t*q.rate*(.92+sd*.16)+sd*7; }
  /** everybody around a point: f(index, squared distance) */
  each(x, z, r, f) {
    const F = this.F, t = this.t, r2 = r*r, one = a => { const o = a*FS, ts = clamp(t-F[o+6], 0, 2), dx = F[o]+F[o+4]*ts-x, dz = F[o+2]+F[o+5]*ts-z, d = dx*dx+dz*dz; if (d < r2) f(a, d); }; const i0 = Math.max(0, Math.floor((x-r-this.x0)/CELL)), i1 = Math.min(this.nx-1, Math.floor((x+r-this.x0)/CELL)), j0 = Math.max(0, Math.floor((z-r-this.z0)/CELL)), j1 = Math.min(this.nz-1, Math.floor((z+r-this.z0)/CELL));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i*this.nz+j; for (let a = this.cs[k]; a < this.cs[k+1]; a++) if (!this.away?.has(a)) one(a); } for (const a of this.loose) one(a);
  }
  // ------------------------------------------------------------------ running away
  /** fright: people around a spot run off, some stay and stare */
  scare(x, z, r, k = .9) { const L = []; this.each(x, z, r, (a, d2) => { if (this.F[a*FS+7] > -.5 && this.runT[a] < this.t && Math.random() < k*(1.25-Math.sqrt(d2)/r)) L.push(a); }); for (const a of L) this.go(a, x, z, 4+Math.random()*4.5); if (L.length > 12) { this.fear = Math.min(1, (this.fear || 0)+L.length/160); this.g.emit('panic', { x, z, n:L.length }); } return L.length; }
  go(a, x, z, s) { const F = this.F, o = a*FS, px = this.px(a), pz = this.pz(a); let dx = px-x, dz = pz-z; const d = Math.hypot(dx, dz) || 1; dx = dx/d+(Math.random()-.5)*.5+(dx > 0 ? .3 : -.3); dz = dz/d*.8+(Math.random()-.5)*.5; const l = Math.hypot(dx, dz) || 1, v = 2.7+Math.random()*2; if (this.runT[a] < this.t) { (this.away ||= new Set()).has(a) || (this.away.add(a), this.loose.push(a)); } this.runT[a] = this.t+s; if (this.bi[a] >= 0) { this.ban.hide(this.bi[a]); this.bi[a] = -1; this.role[a] = 0; } this.steer(a, px, pz, dx/l*v, dz/l*v, MV.run+1); }
  /** the flag in the hands of the player */
  mine(on) { if (this.ban?.mesh) this.ban.hide(this.own, !on); }
  wield(x, y, z, yaw) { this.ban.move(this.own, x, y, z, yaw); }
  px(a) { const o = a*FS; return this.F[o]+this.F[o+4]*clamp(this.t-this.F[o+6], 0, 2); } pz(a) { const o = a*FS; return this.F[o+2]+this.F[o+5]*clamp(this.t-this.F[o+6], 0, 2); }
  steer(a, x, z, vx, vz, role) { const F = this.F, o = a*FS; F[o] = x; F[o+2] = z; F[o+4] = vx; F[o+5] = vz; F[o+6] = this.t; F[o+7] = role; if (vx || vz) F[o+3] = Math.atan2(vx, vz); this.far.F.addUpdateRange(o, FS); this.dirty = true; }
  runners(dt) {
    const F = this.F, t = this.t, L = this.loose; if (!L.length) return; const m = Math.ceil(L.length*Math.min(1, dt/.3)); for (let q = 0; q < m; q++) { const a = L[this.ri = ((this.ri || 0)+1)%L.length], o = a*FS; if (F[o+7] < -.5 || !F[o+4] && !F[o+5]) continue; const x = this.px(a), z = this.pz(a); F[o+1] = damp(F[o+1], this.g.city.T(x, z)+(this.free(x, z) === 1 ? .13 : .02), 9, .3); if (t > this.runT[a]) { this.steer(a, x, z, 0, 0, this.role[a]); F[o+3] += Math.PI*(.7+Math.random()*.6); continue; }
      let vx = F[o+4], vz = F[o+5]; const open = (c, s) => { const X = vx*c-vz*s, Z = vx*s+vz*c; return this.free(x+X*.45, z+Z*.45) && this.free(x+X*.9, z+Z*.9) ? [X, Z] : null; }; const N = open(1, 0) || open(.64, .77) || open(.64, -.77) || open(-.17, .98) || open(-.17, -.98) || open(-1, 0); if (!N) { this.steer(a, x, z, 0, 0, this.role[a]); continue; } this.steer(a, x, z, N[0], N[1], MV.run+1); }
  }
  // ------------------------------------------------------------------ the people within reach
  promote(dt) {
    const g = this.g, P = g.player, pos = P.pos, v = P.car?.v, L = this.full; if ((this.pt = (this.pt || 0)-dt) > 0) return; this.pt = .08; let x = pos.x, z = pos.z, R = this.reach; if (v && v.speed > 2.5) { x += v.vx*.55; z += v.vz*.55; R += 1.6; if (this.inside(pos.x, pos.z, 12) && (this.vt || 0) < this.t) { this.vt = this.t+.22; this.scare(pos.x+v.vx*.7, pos.z+v.vz*.7, 5+v.speed*.55, .95); } }
    const C = []; if (this.inside(x, z, 10)) this.each(x, z, R, (a, d2) => { if (this.F[a*FS+7] > -.5) C.push([d2, a]); }); C.sort((a, b) => a[0]-b[0]); const room = this.cap-L.length; for (const [, a] of C.slice(0, Math.max(0, room))) this.raise(a); this.reach = clamp(this.reach+(C.length > room ? -.35 : .06), 1.6, 4.4); const out = (this.reach+(v ? 4 : 1.3))**2;
    for (let i = L.length-1; i >= 0; i--) { const p = L[i]; if (p.gone || p.state !== 'crowd') { p.brain = p.brain === this.brain ? null : p.brain; p.keep = false; L.splice(i, 1); continue; } if (dist2(p.x, p.z, x, z) > out && !(p.busy > g.people.time) && p.say < g.people.time) { L.splice(i, 1); this.lower(p); } }
  }
  raise(a) {
    const g = this.g, F = this.F, o = a*FS, T = this.T, k = a*8, av = this.who[a], p = g.people.add(av, { state:'crowd' }); p.crowd = a; p.crole = F[o+7]; p.x = p.hx = this.px(a); p.z = p.hz = this.pz(a); p.y = p.yT = F[o+1]; p.yaw = p.hyaw = F[o+3]; p.s = F[o+9]; p.k = { girth:this.girth[a], tone:T[k+4]/127.5+10*this.kip[a], tint:T[k+3] ? [T[k]/255, T[k+1]/255, T[k+2]/255, 3] : [1, 1, 1, 2], seed:F[o+10] }; p.keep = true; p.sd = F[o+10]; p.czone = this.zone[a]; p.cds = this.ds[a]; p.brain = this.brain; p.mv = -1; p.wear = this.carries(p.crole) || []; p.arms = null; p.temper = fr(p.sd*31.7); p.courage = fr(p.sd*57.3); p.curious = fr(p.sd*77.9); this.full.push(p);
    if (F[o+4] || F[o+5]) { p.brain = null; p.keep = false; p.state = 'walk'; g.people.flee(p, { x:p.x-F[o+4]*3, z:p.z-F[o+5]*3 }, 6); this.full.pop(); } F[o+7] = -1-Math.max(0, p.crole); F[o+4] = F[o+5] = 0; this.far.F.addUpdateRange(o, FS); this.dirty = true;
  }
  lower(p) { const a = p.crowd, F = this.F, o = a*FS; F[o] = p.x; F[o+2] = p.z; F[o+1] = p.y; F[o+3] = p.yaw; F[o+4] = F[o+5] = 0; F[o+7] = p.crole; this.far.F.addUpdateRange(o, FS); this.dirty = true; if (dist2(p.x, p.z, p.hx, p.hz) > 1) { (this.away ||= new Set()).has(a) || (this.away.add(a), this.loose.push(a)); } if (this.bi[a] >= 0) this.ban.move(this.bi[a], p.x, p.y, p.z, p.yaw); this.g.people.remove(p); }
  /** somebody next to the player: the same motion as before, but aware of what happens around */
  mind(p, dt) {
    const P = this.g.people, a = p.crowd; if (p.state !== 'crowd') { p.brain = null; p.keep = false; if (this.bi[a] >= 0) { this.ban.hide(this.bi[a]); this.bi[a] = -1; } return; } if (p.busy > P.time) { p.mv = -1; return; }
    const dx = p.hx-p.x, dz = p.hz-p.z, d = Math.hypot(dx, dz); if (this.bi[a] >= 0) this.ban.move(this.bi[a], p.x, p.y, p.z, p.yaw); if (d > .34 && !this.crush(p)) { p.back = true; } if (p.back) { if (d < .1 || d > 9) { p.back = false; p.v = 0; if (d > 9) { p.hx = p.x; p.hz = p.z; } } else { const v = Math.min(1.1, .25+d); p.x += dx/d*v*dt; p.z += dz/d*v*dt; p.v = damp(p.v, v, 6, dt); if (d > .8) p.yaw = dampAngle(p.yaw, Math.atan2(dx, dz), 5, dt); if (p.mv !== -2) { p.mv = -2; p.act(null, { fade:.25 }); } return; } }
    p.v = 0; const G = p.gz && p.gz.t > P.time && p.mood > .5; p.yaw = dampAngle(p.yaw, G ? Math.atan2(p.gz.x-p.x, p.gz.z-p.z) : p.hyaw, G ? 5 : 2.5, dt); const m = p.crole > .5 ? p.crole-1 : p.join?.t > P.time ? p.join.m : this.move(0, p.sd, p.czone, p.cds), q = this.at.mv[m][p.sex]; if (m !== p.mv) { p.mv = m; p.act(q.c.name, { fade:.3 }); } const f = fr(this.cyc(m, p.sd, p.cds))*q.span*q.c.dur; p.t = f; if (p.an) p.an.t = f-dt; p.mood = damp(p.mood, 0, .05, dt);
    if (p.d2 < 14 && p.say < P.time && (this.chat || 0) < P.time && Math.random() < dt*.35 && !p.busy) { this.chat = P.time+3.5+Math.random()*5; const L = this.lines; if (L?.length) { let i; do i = Math.floor(Math.random()*L.length); while (i === this.li && L.length > 1); this.li = i; p.speak(L[i]); } }
  }
  crush(p) { const c = this.g.player; return !c.car && dist2(p.x, p.z, c.pos.x, c.pos.z) < .9; }
  // ------------------------------------------------------------------ one frame
  update(dt) {
    if (!this.on) return; const g = this.g, cam = g.R.cam; this.t += dt; if (!this.audio) this.beat += dt*(this.bpm || 125)/60; this.fear = Math.max(0, (this.fear || 0)-dt*.04); if (dt > 0) { this.runners(dt); if (g.started) this.promote(dt); }
    CU.uCr.value.set(this.t, this.beat, this.near, 1); this.far.view(cam, g.R.r.domElement.height); for (const b of this.blocks) b.w.visible = dist2(b.g.boundingSphere.center.x, b.g.boundingSphere.center.z, cam.position.x, cam.position.z) < 84*84; if (/light|sing/.test(this.mode)) this.lit = this.t+4; const lit = this.t < (this.lit || 0); for (const b of this.blocks) b.l.visible = lit; if (this.dirty) { this.dirty = false; this.far.F.needsUpdate = true; } this.skinned(cam);
  }
  /** simple figures between arm's reach and the pictures */
  skinned(cam) {
    const g = this.g, B = g.bodies, F = this.F, T = this.T, c = cam.position, near = this.near, R = near*1.06, pl = VF.planes, P = g.player, fx = P.pos.x-c.x, fz = P.pos.z-c.z, fl = Math.hypot(fx, fz) || 1, foot = g.started && !P.car && fl < 7; VM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); VF.setFromProjectionMatrix(VM); let n = 0; this.block = foot ? { x:fx/fl, z:fz/fl, l:fl } : null; CU.uLk.value.set(fx/fl, fz/fl, foot ? fl : 0, 0); if (!this.inside(c.x, c.z, R)) { this.drawn = 0; return; }
    this.each(c.x, c.z, R, a => {
      const o = a*FS, role = F[o+7]; if (role < -.5) return; const x = this.px(a), y = F[o+1], z = this.pz(a), dx = x-c.x, dy = y+.95-c.y, dz = z-c.z, D = Math.sqrt(dx*dx+dy*dy+dz*dz), sd = F[o+10]; if (D >= near*(.94+.12*fr(sd*91.7))) return; for (let i = 0; i < 4; i++) { const N = pl[i].normal; if (N.x*x+N.y*(y+.95)+N.z*z+pl[i].constant < -1.15) return; } if (this.hides(x, z, c)) return;
      const av = this.who[a], m = this.move(role, sd, this.zone[a], this.ds[a]), q = this.at.mv[m][av.sex], w = this.cyc(m, sd, this.ds[a]), f = fr(w)*q.span*(q.c.frames-1), i = f|0, k = a*8, lod = D < 3.6 ? 0 : D < 8.5 ? 1 : 2, h = F[o+3]/2; QY.y = Math.sin(h); QY.w = Math.cos(h); K.girth = this.girth[a]; K.tone = T[k+4]/127.5+10*this.kip[a]; K.seed = sd; K.tint[0] = T[k]/255; K.tint[1] = T[k+1]/255; K.tint[2] = T[k+2]/255; K.tint[3] = T[k+3] ? 3 : 2;
      B.push(av.slots[lod], x, y+(m === MV.jump ? Math.abs(Math.sin(w*Math.PI))*.16 : 0), z, F[o+9], QY, q.c.start+i, q.c.start+i+1, lod < 2 ? f-i : 0, av.i, av.lum, K); if (role > .5) { const w = this.carries(role); if (w) for (const [name, at, off, tint] of w) B.attach(name, av.sex, at, x, y, z, F[o+9], QY, q.c.start+i, q.c.start+i+1, lod < 2 ? f-i : 0, off, tint, 0, sd); } n++;
    }); this.drawn = n;
  }
  /** does somebody at x, z stand between the camera and the player? Those are not drawn, or one would only see backs of heads; neither is anybody who touches the lens */
  hides(x, z, c) { const b = this.block; if (!b) return false; const dx = x-c.x, dz = z-c.z, f = dx*b.x+dz*b.z; if (dx*dx+dz*dz < .2) return true; return f > -.3 && f < b.l-.5 && Math.abs(dx*b.z-dz*b.x) < .34+.22*(1-f/b.l); }
}
