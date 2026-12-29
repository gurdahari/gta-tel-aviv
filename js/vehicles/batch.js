// Draws many vehicles with few draw calls: per type one instanced mesh for body, glass, wheels, doors and the simple far version.
import { THREE } from '../render/shared.js';
import { forkTurn } from './visual.js';
const M = new THREE.Matrix4(), W = new THREE.Matrix4(), T = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1,1,1), QL = new THREE.Quaternion();
class Slot { // one instanced mesh with its per-instance attributes
  constructor(L, type, name, mat, cap, cast) { const g0 = L.mesh(type, name); this.ok = !!g0; if (!g0) return; const g = new THREE.InstancedBufferGeometry(); g.index = g0.index; for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]); this.S = new THREE.InstancedBufferAttribute(new Float32Array(cap*4), 4).setUsage(THREE.DynamicDrawUsage); this.C = new THREE.InstancedBufferAttribute(new Float32Array(cap*4), 4).setUsage(THREE.DynamicDrawUsage); this.K = new THREE.InstancedBufferAttribute(new Float32Array(cap*3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aS', this.S); g.setAttribute('aC2', this.C); g.setAttribute('color', this.K); const o = this.o = new THREE.InstancedMesh(g, mat, cap); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.castShadow = cast; o.receiveShadow = true; o.count = 0; o.name = 'veh:'+type+':'+name; if (/^panes/.test(name)) o.renderOrder = 4; this.cap = cap; this.n = 0; }
  push(m, c) { if (!this.ok || this.n >= this.cap) return; const i = this.n++; m.toArray(this.o.instanceMatrix.array, i*16); const S = this.S.array, C = this.C.array, K = this.K.array, a = i*4, b = i*3; S[a] = c.lights; S[a+1] = c.brake; S[a+2] = c.blink; S[a+3] = c.dirt; C[a] = c.c2[0]; C[a+1] = c.c2[1]; C[a+2] = c.c2[2]; C[a+3] = c.siren; K[b] = c.c1[0]; K[b+1] = c.c1[1]; K[b+2] = c.c1[2]; }
  end() { if (!this.ok) return; const o = this.o, n = this.n; o.count = n; o.visible = n > 0; if (n) for (const [a, s] of [[o.instanceMatrix,16],[this.S,4],[this.C,4],[this.K,3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n*s); a.needsUpdate = true; } this.n = 0; }
}
export class CarBatch {
  constructor(L, scene, near = 28, far = 260) { this.L = L; this.scene = scene; this.cn = near; this.cf = far; this.t = {}; }
  type(t) {
    let k = this.t[t]; if (k) return k; const L = this.L, s = (n, m, c, sh) => { const q = new Slot(L, t, n, m, c, sh); if (q.ok) this.scene.add(q.o); return q; }, m = L.model(t), bike = m.wheels.length === 2; k = { m, bike, body:s(bike ? 'hullB' : 'hullD', L.mat, this.cn, true), glass:s('panesD', L.glass, this.cn, false), lod:s('lod', L.mat, this.cf, true), w:{} }; k.all = [k.body, k.glass, k.lod]; if (bike) { k.fork = s('fork', L.mat, this.cn, true); k.still = s('hullP', L.mat, this.cn, true); k.all.push(k.fork, k.still); }
    for (const w of m.wheels) { const n = w.mesh || 'wheel'; if (!k.w[n]) { k.w[n] = s(n, L.mat, this.cn*m.wheels.filter(q => (q.mesh || 'wheel') === n).length, true); k.all.push(k.w[n]); } } return this.t[t] = k;
  }
  /** c: {type, x,y,z, q|yaw, c1, c2, lights, brake, blink, dirt, siren, wheels?, doorA?} ; near = detailed */
  add(c, near) {
    const k = this.type(c.type); if (c.q) Q.set(c.q.x, c.q.y, c.q.z, c.q.w); else if (c.nx !== undefined) { Q.setFromUnitVectors(P.set(0,1,0), new THREE.Vector3(c.nx, c.ny, c.nz)); Q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0), c.yaw)); } else Q.setFromAxisAngle(P.set(0,1,0), c.yaw); const rest = k.bike && (c.v ? c.v.parked : !c.ai); if (rest && !c.q) Q.multiply(QL.setFromAxisAngle(P.set(0,0,1), -(k.m.parkLean || 0))); M.compose(P.set(c.x, c.y, c.z), Q, ONE);
    if (!near || !k.body.ok) { k.lod.push(M, c); return; }
    if (rest && k.still.ok) k.still.push(M, c); else { k.body.push(M, c); if (k.fork) { W.identity(); forkTurn(k.m.meshes.steer, c.v?.steer || 0, W, T); k.fork.push(W.premultiply(M), c); } } k.glass.push(M, c);
    for (let i = 0; i < k.m.wheels.length; i++) { const mw = k.m.wheels[i], w = c.wheels?.[i], left = mw.x > .01, r = w ? w.rot : i; W.makeRotationX(left || k.bike ? r : -r); if (!left && !k.bike) W.premultiply(T.makeRotationY(Math.PI)); if (!k.bike && w?.delta) W.premultiply(T.makeRotationY(w.delta)); W.setPosition(mw.x, mw.y + (w ? w.s : 0), mw.z); if (k.bike && mw.parent && !rest) forkTurn(k.m.meshes.steer, c.v?.steer || 0, W, T); W.premultiply(M); k.w[mw.mesh || 'wheel'].push(W, c); }
  }
  end() { for (const t in this.t) for (const s of this.t[t].all) s.end(); }
}
