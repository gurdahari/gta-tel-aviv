// Many copies of the same thing (trees, lamps, benches...) with distance levels. Lists are rebuilt on the CPU when the camera moves,
// so each kind and level costs one draw call however many copies stand in the city.
import { THREE } from '../render/shared.js';
const M = new THREE.Matrix4(), Qn = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Yv = new THREE.Vector3(0, 1, 0), F = new THREE.Frustum(), V = new THREE.Matrix4();
const CELL = 64;
export class Fields {
  constructor(scene) { this.scene = scene; this.kinds = []; this.px = 1e9; this.group = new THREE.Group(); this.group.name = 'fields'; scene.add(this.group); }
  /** items: [{x,y,z,yaw,s,sy?,v?,c?}] ; levels: [{far, parts:[{geo,mat,cast,recv}]}] nearest first ; rad: radius for culling */
  add(name, items, levels, o = {}) {
    const n = items.length, K = { name, n, x:new Float32Array(n), y:new Float32Array(n), z:new Float32Array(n), m:new Float32Array(n*16), a:new Float32Array(n*4), hide:new Uint8Array(n), rad:o.rad ?? 3, top:o.top ?? 3, items, levels:[], far:0, cells:new Map() };
    items.forEach((t, i) => { K.x[i] = t.x; K.y[i] = t.y; K.z[i] = t.z; const s = t.s ?? 1; if (t.q) Qn.copy(t.q); else Qn.setFromAxisAngle(Yv, t.yaw || 0); M.compose(P.set(t.x, t.y, t.z), Qn, S.set(s*(t.sx ?? 1), s*(t.sy ?? 1), s*(t.sz ?? 1))).toArray(K.m, i*16); const c = t.c || [1,1,1]; K.a[i*4] = c[0]; K.a[i*4+1] = c[1]; K.a[i*4+2] = c[2]; K.a[i*4+3] = t.v ?? 0; const k = Math.floor(t.x/CELL)*4096+Math.floor(t.z/CELL); (K.cells.get(k) || K.cells.set(k, []).get(k)).push(i); });
    let cap = o.cap ?? n; for (const L of levels) { const lv = { near:L.near ?? K.far, far:L.far, d2:L.far*L.far, n:0, meshes:[], cap:Math.min(n, L.cap ?? cap) }; K.far = Math.max(K.far, L.far); const im = new Float32Array(lv.cap*16), ia = new Float32Array(lv.cap*4); lv.im = im; lv.ia = ia; let attrM, attrA; for (const p of L.parts) { const g = p.geo.clone(); const mesh = new THREE.InstancedMesh(g, p.mat, 1); attrM ||= new THREE.InstancedBufferAttribute(im, 16).setUsage(THREE.DynamicDrawUsage); attrA ||= new THREE.InstancedBufferAttribute(ia, 4).setUsage(THREE.DynamicDrawUsage); mesh.instanceMatrix = attrM; g.setAttribute('aI', attrA); mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = p.cast ?? true; mesh.receiveShadow = p.recv ?? true; mesh.matrixAutoUpdate = false; if (p.depth) mesh.customDepthMaterial = p.depth; mesh.name = name; mesh.renderOrder = p.order ?? 0; this.group.add(mesh); lv.meshes.push(mesh); } lv.attrM = attrM; lv.attrA = attrA; K.levels.push(lv); }
    this.kinds.push(K); this.px = 1e9; return K;
  }
  hide(K, i, on = 1) { K.hide[i] = on; this.px = 1e9; }
  near(K, x, z, r, f) { const a0 = Math.floor((x-r)/CELL), a1 = Math.floor((x+r)/CELL), b0 = Math.floor((z-r)/CELL), b1 = Math.floor((z+r)/CELL); for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) { const c = K.cells.get(a*4096+b); if (c) for (const i of c) if (!K.hide[i] && (K.x[i]-x)**2+(K.z[i]-z)**2 < r*r) f(i); } }
  update(cam, detail = 1, force) {
    const p = cam.position, e = cam.matrixWorld.elements, dx = -e[8], dy = -e[9], dz = -e[10]; if (!force && Math.hypot(p.x-this.px, p.y-this.py, p.z-this.pz) < 2.5 && dx*this.dx+dy*this.dy+dz*this.dz > .9965) return; this.px = p.x; this.py = p.y; this.pz = p.z; this.dx = dx; this.dy = dy; this.dz = dz;
    const fov = cam.fov; cam.fov = Math.min(110, fov+22); cam.updateProjectionMatrix(); V.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); F.setFromProjectionMatrix(V); cam.fov = fov; cam.updateProjectionMatrix(); const pl = F.planes, m = Math.max(.5, detail), zoom = Math.max(1, 55/fov);
    for (const K of this.kinds) {
      for (const L of K.levels) L.n = 0; const R = Math.min(K.far*m*zoom, 4000), a0 = Math.floor((p.x-R)/CELL), a1 = Math.floor((p.x+R)/CELL), b0 = Math.floor((p.z-R)/CELL), b1 = Math.floor((p.z+R)/CELL), lv = K.levels, nl = lv.length, kd = 1/(m*zoom)**2;
      const visit = c => { for (const i of c) { if (K.hide[i]) continue; const x = K.x[i], y = K.y[i]+K.top*.5, z = K.z[i], d2 = ((x-p.x)**2+(z-p.z)**2+(y-p.y)**2)*kd; let l = 0; while (l < nl && d2 >= lv[l].d2) l++; if (l === nl) continue; const r = K.rad; let ok = true; if (d2*(m*zoom)**2 > 3600) for (let q = 0; q < 4; q++) { const N = pl[q].normal; if (N.x*x+N.y*y+N.z*z+pl[q].constant < -r-(d2 < 40000 ? 14 : 0)) { ok = false; break; } } if (!ok) continue; const L = lv[l]; if (L.n >= L.cap) continue; const o = L.n*16, s = i*16, im = L.im, km = K.m; for (let q = 0; q < 16; q++) im[o+q] = km[s+q]; const oa = L.n*4, sa = i*4; L.ia[oa] = K.a[sa]; L.ia[oa+1] = K.a[sa+1]; L.ia[oa+2] = K.a[sa+2]; L.ia[oa+3] = K.a[sa+3]; L.n++; } };
      if ((a1-a0)*(b1-b0) > K.cells.size) for (const [k, c] of K.cells) visit(c); else for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) { const c = K.cells.get(a*4096+b); if (c) visit(c); }
      for (const L of K.levels) { L.attrM.clearUpdateRanges(); L.attrM.addUpdateRange(0, L.n*16); L.attrM.needsUpdate = true; L.attrA.clearUpdateRanges(); L.attrA.addUpdateRange(0, L.n*4); L.attrA.needsUpdate = true; for (const q of L.meshes) { q.count = L.n; q.visible = L.n > 0; } }
    }
  }
}
