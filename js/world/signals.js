// Traffic lights at the real signal junctions. Israeli sequence: red, red+amber, green, flashing green, amber.
import { THREE, U, Geo, std } from '../render/shared.js';
import { worldMaterial } from './ground.js';
import { dist2 } from '../core/util.js';
const PL = 9, ME = 26, DK = [.10,.11,.11], GR = [.50,.52,.53];
function head(g, x, y, z, s = 1) { g.box(x, y, z, .30*s, .94*s, .20*s, DK, PL); g.box(x, y-.05, z-.11*s, .48*s, 1.06*s, .02, DK, PL); for (let i = 0; i < 3; i++) { const Y = y+(.15+i*.31)*s, r = .125*s; for (let k = 0; k < 9; k++) { const a = -.35+k/9*3.85, b = -.35+(k+1)/9*3.85, c = [x+Math.cos(a)*r, Y+Math.sin(a)*r], d = [x+Math.cos(b)*r, Y+Math.sin(b)*r]; g.quad([c[0],c[1],z+.10*s],[d[0],d[1],z+.10*s],[d[0],d[1],z+.27*s],[c[0],c[1],z+.27*s],DK,PL); } } }
export class Signals {
  /** the pavement beside the stop line: outwards from the lanes (side 1 = right) until the ground is no roadway, a step further back when there is none. Returns [s, offset] */
  kerb(l, side, from, to) {
    const G = this.g.graph, free = (s, d) => { const q = G.at(l, s, l.mid+side*d), k = this.g.ground.surface(q.x, q.z); return k !== 0 && k !== 1 && k !== 32 && k !== 255; }, s0 = l.stop || l.len-3; for (const ds of [.6, -1.4, 2.6, -3.4, -5.4]) { const s = s0+ds; if (s < 3 || s > l.len) continue; for (let d = from; d < to; d += .3) if (free(s, d) && free(s, d+.45)) return [s, l.mid+side*(d+.4)]; } return null;
  }
  constructor(g) {
    this.g = g; const G = g.graph, small = [], mast = []; this.lamps = [];
    for (const l of G.links) {
      if (l.sig < 0 || l.len < 12) continue; const wd = l.w/2, right = this.kerb(l, 1, wd+.3, wd+8.5), multi = l.off.length >= 2 && l.cls !== 'residential' && l.cls !== 'service', left = !right || multi && (!l.two || l.off.length > 2) ? this.kerb(l, -1, wd+.3, right ? wd+3.2 : wd+9) : null;
      const put = ([s, o], big) => { const q = G.at(l, s, o), it = { x:q.x, y:g.city.T(q.x, q.z)+l.rel.at(-1)+.14, z:q.z, yaw:q.yaw+Math.PI }, c = Math.cos(it.yaw), n = Math.sin(it.yaw), lamp = (px, py, pz, k) => this.lamps.push({ x:it.x+px*c+pz*n, y:it.y+py, z:it.z-px*n+pz*c, yaw:it.yaw, l, k }); (big ? mast : small).push(it); lamp(0, 2.62, .12, 1); if (big) lamp(3.6, 5.52, .12, 1.15); };
      if (right) put(right, multi); if (left) put(left, false);
    }
    const mk = big => { const a = new Geo(); a.cyl(0, 0, 0, big ? .11 : .06, big ? .085 : .055, big ? 6.3 : 3.45, 9, GR, ME); a.box(0, 0, 0, .34, .05, .34, GR, ME); head(a, 0, 2.62, .12); if (big) { a.bar([0,6.15,0],[4.1,6.35,0],.05,GR,ME,7); head(a, 3.6, 5.52, .12, 1.15); a.bar([3.6,6.33,0],[3.6,6.4,.05],.04,GR,ME,5); } return a.build(); }; const mat = worldMaterial(g.tex, { inst:1, key:'prop' });
    for (const [n, it, big] of [['siglight', small, 0], ['sigmast', mast, 1]]) if (it.length) { const F = g.fields.add(n, it, [{ far:330, parts:[{ geo:mk(big), mat, cast:true }] }], { rad:big ? 5 : 2, top:big ? 6 : 3 }); it.forEach((t, i) => g.phys.prop('cyl', [t.x, t.y+1.7, t.z, big ? .12 : .07, 1.7], 0, { K:F, i, brk:big ? null : 'siglight' })); }
    // the lit lamps: discs whose colour follows the controller
    const c = new THREE.CircleGeometry(.108, 12), M = this.mat = new THREE.ShaderMaterial({ uniforms:{ uNight:U.uNight }, vertexShader:`attribute vec3 aC; varying vec3 vC; varying vec2 vU; void main(){ vC=aC; vU=uv; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }`, fragmentShader:`uniform float uNight; varying vec3 vC; varying vec2 vU; void main(){ float r=length(vU-.5)*2.; vec2 d=fract(vU*9.)-.5; float led=smoothstep(.55,.15,length(d))*.55+.45; gl_FragColor=vec4(vC*mix(led,1.,.3)*(1.-.35*r*r)*(3.6-1.2*uNight),1.); }` });
    this.cap = 360; this.im = new THREE.InstancedMesh(c, M, this.cap*3); this.col = new THREE.InstancedBufferAttribute(new Float32Array(this.cap*9), 3); this.im.geometry.setAttribute('aC', this.col); this.im.frustumCulled = false; this.im.count = 0; g.R.scene.add(this.im); this.near = []; this.px = 1e9;
  }
  update(dt, force) {
    const p = this.g.R.cam.position; if (force || Math.hypot(p.x-this.px, p.z-this.pz) > 12) { this.px = p.x; this.pz = p.z; this.near = this.lamps.filter(q => dist2(q.x, q.z, p.x, p.z) < 260*260).slice(0, this.cap); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0,1,0), S = new THREE.Vector3(), P = new THREE.Vector3(); let i = 0; for (const q of this.near) for (let k = 0; k < 3; k++) { Q.setFromAxisAngle(Y, q.yaw); M.compose(P.set(q.x+Math.sin(q.yaw)*.112*q.k, q.y+(.15+k*.31)*q.k, q.z+Math.cos(q.yaw)*.112*q.k), Q, S.set(q.k, q.k, q.k)); this.im.setMatrixAt(i++, M); } this.im.count = i; this.im.instanceMatrix.needsUpdate = true; }
    const A = this.col.array, G = this.g.graph; let i = 0; for (const q of this.near) { const s = G.signal(q.l), on = [s === 0 || s === 3 && Math.floor(G.time*2)%2 === 0, s === 1 || s === 4, s === 2 || s === 4]; const C = [[.05,.95,.42],[1,.58,.06],[1,.07,.035]]; for (let k = 0; k < 3; k++) { const f = on[k] ? 1 : .012; A[i++] = C[k][0]*f; A[i++] = C[k][1]*f; A[i++] = C[k][2]*f; } } this.col.needsUpdate = true;
  }
}
