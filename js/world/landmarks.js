// Hand-modelled places (Azrieli, Habima, Sarona...): loads assets/landmarks/<id>.pack.json, see docs/LANDMARKS.md for the format.
import { THREE, U, std } from '../render/shared.js';
import { worldMaterial } from './ground.js';
import { loadPack, loadJSON } from '../core/util.js';
import { GR } from '../phys/world.js';
export class Landmarks {
  constructor(g) { this.g = g; this.list = []; this.zones = []; this.mats = {}; }
  static async load() { let idx = []; try { idx = await loadJSON('assets/landmarks/index.json'); } catch { return []; } return (await Promise.all(idx.map(id => loadPack(`assets/landmarks/${id}.pack.json`).catch(e => (console.warn('landmark', id, e.message), null))))).filter(Boolean); }
  mat(kind, indoor) {
    const key = kind + (indoor || ''); if (this.mats[key]) return this.mats[key]; const { tex, buildings } = this.g; let m;
    if (kind === 'world') m = worldMaterial(tex, { key:'lm', indoor, double:true });
    else if (kind === 'facade') m = buildings.facadeMat({ side:THREE.DoubleSide, vertexColors:true }, { lut:buildings.lut, shop:new Float32Array(16) });
    else if (kind === 'glass') m = std({ vertexColors:true, roughness:.04, transparent:true, opacity:.30, depthWrite:false, side:THREE.DoubleSide }, { key:'lmglass' + (indoor || ''), indoor, final:`{ float fr=pow(1.-abs(dot(normal,normalize(vViewPosition))),4.); diffuseColor.a=mix(.24,.85,fr); outgoingLight+=uFogCol*fr*.5; }` });
    else if (kind === 'glow') m = std({ vertexColors:true, roughness:.4 }, { key:'lmglow' + (indoor || ''), indoor, emissive: indoor ? 'totalEmissiveRadiance+=vColor.rgb*1.5;' : 'totalEmissiveRadiance+=vColor.rgb*(uNight*4.5+.06);' });
    else m = std({ vertexColors:true, side:THREE.DoubleSide }, { key:'lmplain' + (indoor || ''), indoor, vs:'attribute float aL; flat varying float vS;', vmain:'vS=aL;', fs:'flat varying float vS;', rough:'{ int k=int(vS+.5); roughnessFactor=k==0?.86:k==1?.42:k==2?.34:k==3?.10:k==4?.16:.6; metalnessFactor=k==2||k==3?.9:0.; }' });
    return this.mats[key] = m;
  }
  add(pack) {
    const { meta:m, buf:b } = pack, [ox, oy, h] = m.origin, G = new THREE.Group(); G.position.set(ox, h, -oy); G.name = m.id; G.updateMatrixWorld(); const parts = [];
    for (const p of m.parts) { const g = new THREE.BufferGeometry(), n = p.v, P = new Float32Array(n*3); for (let i = 0; i < n*3; i++) P[i] = b.p[p.v0*3+i] / 100; g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(b.n.slice(p.v0*3, (p.v0+n)*3), 3, true)); g.setAttribute('color', new THREE.BufferAttribute(b.c.slice(p.v0*3, (p.v0+n)*3), 3, true));
      if (p.kind === 'facade') { const F = new Float32Array(n*2), B = new Uint8Array(n*4); for (let i = 0; i < n; i++) { F[i*2] = b.f[(p.v0+i)*2]/256; F[i*2+1] = b.f[(p.v0+i)*2+1]/256; B[i*4+1] = b.l[p.v0+i]; B[i*4+2] = p.seed ?? 7; B[i*4+3] = 1; } g.setAttribute('aF', new THREE.BufferAttribute(F, 2)); g.setAttribute('aB', new THREE.BufferAttribute(B, 4)); } else g.setAttribute('aL', new THREE.BufferAttribute(b.l.slice(p.v0, p.v0+n), 1));
      const ix = b.ix.slice(p.i0, p.i0+p.i); g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(ix) : ix, 1)); g.computeBoundingSphere(); const o = new THREE.Mesh(g, this.mat(p.kind, p.indoor)); o.name = p.name; o.castShadow = p.cast ?? (p.kind !== 'glass' && p.kind !== 'glow' && !p.indoor); o.receiveShadow = true; o.renderOrder = p.kind === 'glass' ? 5 : 0; if (p.kind === 'facade') { o.position.set(0,0,0); } G.add(o); parts.push({ o, near:p.near || 0, far:p.far || 5000, spin:p.spin }); }
    // the facade shader works in world space, so those parts get their vertices moved instead of a matrix
    G.updateMatrixWorld(true); for (const q of parts) if (q.o.material === this.mats.facade) { q.o.geometry.applyMatrix4(q.o.matrixWorld); G.remove(q.o); this.g.R.scene.add(q.o); }
    this.g.R.scene.add(G); const L = { id:m.id, meta:m, G, parts, x:ox, z:-oy, h }; const ph = this.g.phys; if (ph) { if (b.cp) { const P = new Float32Array(b.cp.length); for (let i = 0; i < P.length; i += 3) { P[i] = b.cp[i]+ox; P[i+1] = b.cp[i+1]+h; P[i+2] = b.cp[i+2]-oy; } ph.mesh(P, b.ci, { friction:.7, tag:'building' }); } for (const c of m.colliders || []) ph.box(c.c[0]+ox, c.c[1]+h, c.c[2]-oy, ...c.h, c.yaw || 0); }
    for (const z of m.zones || []) this.zones.push({ ...z, L, box:[z.box[0]+ox, z.box[1]+h, z.box[2]-oy, z.box[3]+ox, z.box[4]+h, z.box[5]-oy] }); this.list.push(L); return L;
  }
  /** world position of a local point of a landmark */
  at(L, p) { return [p[0]+L.x, p[1]+L.h, p[2]+L.z]; }
  zone(x, y, z) { for (const q of this.zones) { const b = q.box; if (x > b[0] && x < b[3] && y > b[1] && y < b[4] && z > b[2] && z < b[5]) return q; } return null; }
  update(p, dt = 0) { for (const L of this.list) { const d = Math.hypot(L.x-p.x, L.z-p.z); for (const q of L.parts) { q.o.visible = d < q.far && d >= q.near; if (q.spin && dt) q.o.rotation.y += q.spin*dt; } } }
}
