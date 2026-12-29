// Rapier world: fixed 120 Hz steps, static city colliders, collision groups, impact events.
import RAPIER from '../lib/rapier.js';
export const H = 1 / 120;
export const G = { STATIC:1, CAR:2, CHAR:4, PROP:8, RAG:16, SENSOR:32, KIN:64, THIN:128 };
export const groups = (member, filter) => ((member << 16) | filter) >>> 0;
const S = G.STATIC|G.THIN;                                        // posts, trunks, benches are THIN: solid for everything except the camera
export const GR = {
  static: groups(G.STATIC, 0xffff), thin: groups(G.THIN, 0xffff), car: groups(G.CAR, S|G.CAR|G.PROP|G.RAG|G.KIN), char: groups(G.CHAR, G.PROP|G.SENSOR), charQ: groups(G.KIN, S|G.CAR|G.PROP|G.KIN), prop: groups(G.PROP, S|G.CAR|G.CHAR|G.PROP|G.RAG|G.KIN),
  rag: groups(G.RAG, S|G.CAR|G.PROP|G.KIN), kin: groups(G.KIN, G.CAR|G.CHAR|G.PROP|G.RAG), wheel: groups(0xffff, S|G.CAR|G.KIN), ray: groups(0xffff, S), rayAll: groups(0xffff, S|G.CAR|G.PROP|G.KIN|G.CHAR), cam: groups(0xffff, G.STATIC),
};
export class Physics {
  static async create() { const R = RAPIER.default || RAPIER; await R.init(); return new Physics(R); }
  constructor(R) { this.R = R; this.w = new R.World({ x:0, y:-9.81, z:0 }); this.w.timestep = H; this.w.numSolverIterations = 4; this.eq = new R.EventQueue(true); this.acc = 0; this.alpha = 0; this.hits = []; this.ray = new R.Ray({x:0,y:0,z:0}, {x:0,y:-1,z:0}); this.fixed = this.w.createRigidBody(R.RigidBodyDesc.fixed()); this.time = 0; this.slow = 1; this.scells = new Map(); }
  mesh(P, I, o = {}) { const d = this.R.ColliderDesc.trimesh(P, I).setFriction(o.friction ?? .8).setRestitution(.05).setCollisionGroups(o.groups ?? GR.static); const c = this.w.createCollider(d, this.fixed); c.tag = o.tag; return c; }
  box(x, y, z, hx, hy, hz, yaw = 0, o = {}) { const d = this.R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation({ x:0, y:Math.sin(yaw/2), z:0, w:Math.cos(yaw/2) }).setFriction(o.friction ?? .7).setCollisionGroups(o.groups ?? GR.static); return this.w.createCollider(d, this.fixed); }
  cyl(x, y, z, r, hh, o = {}) { return this.w.createCollider(this.R.ColliderDesc.cylinder(hh, r).setTranslation(x, y, z).setCollisionGroups(o.groups ?? GR.static), this.fixed); }
  /** small fixed things (posts, trunks, benches): bodies exist only near `focus`, because every fixed collider costs time in each step */
  prop(kind, a, yaw = 0, o = {}) { const k = Math.floor(a[0]/64)*4096+Math.floor(a[2]/64); let c = this.scells.get(k); if (!c) this.scells.set(k, c = { x:(Math.floor(a[0]/64)+.5)*64, z:(Math.floor(a[2]/64)+.5)*64, l:[], on:null }); const e = { kind, a, yaw, o, col:null, off:false }; c.l.push(e); if (c.on) this.make(e); return e; }
  make(e) { if (e.off || e.col) return; const [x, y, z, p, q, r] = e.a, o = e.o.groups === undefined ? { ...e.o, groups:GR.thin } : e.o; e.col = e.kind === 'cyl' ? this.cyl(x, y, z, p, q, o) : this.box(x, y, z, p, q, r, e.yaw, o); e.col.item = e; }
  drop(e) { e.off = true; if (e.col) { this.w.removeCollider(e.col, false); e.col = null; } }
  focus(list, near = 92, far = 128) { for (const c of this.scells.values()) { let d = 1e9; for (const p of list) d = Math.min(d, Math.max(Math.abs(c.x-p.x), Math.abs(c.z-p.z))-32); if (!c.on && d < near) { c.on = true; for (const e of c.l) this.make(e); } else if (c.on && d > far) { c.on = null; for (const e of c.l) if (e.col) { this.w.removeCollider(e.col, false); e.col = null; } } } }
  city(ground, buildings) {
    for (const t of ground.tiles) if (t.ix.length) this.mesh(t.P, t.ix, { tag:'ground' });
    const cell = new Map(); for (const q of [...ground.wallTris, ...(ground.fenceTris || [])]) { const k = Math.floor(q[0][0]/128)*4096 + Math.floor(q[0][2]/128); let c = cell.get(k); if (!c) cell.set(k, c = { P:[], I:[] }); const o = c.P.length/3; for (const p of q) c.P.push(...p); c.I.push(o,o+1,o+2,o,o+2,o+3); } for (const c of cell.values()) this.mesh(new Float32Array(c.P), new Uint32Array(c.I), { friction:.4 });
    if (buildings) for (const c of buildings.col.values()) if (c.I.length) this.mesh(new Float32Array(c.P), new Uint32Array(c.I), { friction:.45, tag:'building' });
  }
  // cast a ray; returns distance or Infinity
  cast(x, y, z, dx, dy, dz, max, grp = GR.ray, exclude) { const r = this.ray; r.origin = { x, y, z }; r.dir = { x:dx, y:dy, z:dz }; const h = this.w.castRay(r, max, true, undefined, grp, undefined, exclude); this.last = h; return h ? h.timeOfImpact : Infinity; }
  castN(x, y, z, dx, dy, dz, max, grp = GR.ray, exclude) { const r = this.ray; r.origin = { x, y, z }; r.dir = { x:dx, y:dy, z:dz }; return this.w.castRayAndGetNormal(r, max, true, undefined, grp, undefined, exclude); }
  floor(x, z, y = 60, max = 90) { const d = this.cast(x, y, z, 0, -1, 0, max); return d === Infinity ? null : y - d; }
  update(dt, pre, post) {
    this.acc = Math.min(this.acc + dt * this.slow, .1); let n = 0; while (this.acc >= H && n < 12) { pre(H); this.w.step(this.eq); this.time += H; this.eq.drainContactForceEvents(e => { const a = this.w.getCollider(e.collider1()), b = this.w.getCollider(e.collider2()); if (a && b) this.hits.push([a, b, e.totalForceMagnitude(), e.maxForceDirection()]); }); post(H); this.hits.length = 0; this.acc -= H; n++; } this.alpha = this.acc / H; this.steps = n; return n;
  }
}
