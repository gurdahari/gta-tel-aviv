// A body that has lost control: eleven rigid pieces with joints, started from the pose the person was in.
import { THREE } from '../render/shared.js';
import { GR } from './world.js';
import { B, NB, NQ } from '../actors/anim.js';
// piece: [first bone, bones that move with it, end point bone, radius, mass]
const PARTS = [
  ['pelvis', [B.root, B.pelvis, B.spine], B.pelvis, .125, 15], ['chest', [B.spine1, B.spine2, B.clavL, B.clavR], B.spine2, .15, 24], ['head', [B.neck, B.head], B.head, .105, 5],
  ['armL', [B.armL], B.armL, .046, 2.6, B.foreL], ['foreL', [B.foreL, B.handL], B.foreL, .04, 2.1, B.handL], ['armR', [B.armR], B.armR, .046, 2.6, B.foreR], ['foreR', [B.foreR, B.handR], B.foreR, .04, 2.1, B.handR],
  ['thighL', [B.thighL], B.thighL, .072, 9, B.calfL], ['calfL', [B.calfL, B.footL, B.toeL], B.calfL, .05, 5, B.footL], ['thighR', [B.thighR], B.thighR, .072, 9, B.calfR], ['calfR', [B.calfR, B.footR, B.toeR], B.calfR, .05, 5, B.footR],
];
const JOINTS = [['pelvis','chest',B.spine1,.55], ['chest','head',B.neck,.7], ['chest','armL',B.armL,1.5], ['armL','foreL',B.foreL,1.9], ['chest','armR',B.armR,1.5], ['armR','foreR',B.foreR,1.9], ['pelvis','thighL',B.thighL,1.35], ['thighL','calfL',B.calfL,'knee'], ['pelvis','thighR',B.thighR,1.35], ['thighR','calfR',B.calfR,'knee']];
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), AX = new THREE.Vector3(1,0,0);
export class Ragdoll {
  /** G = globals of the pose in model space, (x,y,z) + Q + s = where the person stands, vel = starting speed, sk = skeleton */
  constructor(phys, sk, G, x, y, z, Q, s, vel, spin = [0,0,0]) {
    const R = phys.R, w = this.w = phys.w; this.phys = phys; this.sk = sk; this.s = s; this.t = 0; this.still = 0; this.p = {}; const W = this.W = new Float32Array(NB*7); // world transforms of all bones at the start
    for (let b = 0; b < NB; b++) { const o = b*7; v1.set(G[o+4]*s, G[o+5]*s, G[o+6]*s).applyQuaternion(Q); q1.set(G[o], G[o+1], G[o+2], G[o+3]).premultiply(Q); W[o] = q1.x; W[o+1] = q1.y; W[o+2] = q1.z; W[o+3] = q1.w; W[o+4] = v1.x+x; W[o+5] = v1.y+y; W[o+6] = v1.z+z; }
    const P = b => new THREE.Vector3(W[b*7+4], W[b*7+5], W[b*7+6]), up = new THREE.Vector3(0,1,0); this.pieces = [];
    for (const [name, bones, b0, r, m, end] of PARTS) {
      const a = P(b0), e = end !== undefined ? P(end) : name === 'pelvis' ? P(B.spine) : name === 'chest' ? P(B.neck) : null; let c, hh = 0, dir = up.clone();
      if (name === 'head') { dir.copy(P(B.head)).sub(P(B.neck)).normalize(); c = a.clone().addScaledVector(dir, .085*s); } else { dir.copy(e).sub(a); const L = dir.length(); dir.normalize(); c = a.clone().addScaledVector(dir, L/2); hh = Math.max(.01, L/2-(name === 'pelvis' || name === 'chest' ? .02 : r*.5)); if (/^calf/.test(name)) { c.addScaledVector(dir, .035); hh += .03; } }
      const bd = R.RigidBodyDesc.dynamic().setTranslation(c.x, c.y, c.z).setLinvel(vel[0], vel[1], vel[2]).setAngvel({ x:spin[0], y:spin[1], z:spin[2] }).setLinearDamping(.08).setAngularDamping(name === 'head' ? 3 : 1.6).setCcdEnabled(true), body = w.createRigidBody(bd); q1.setFromUnitVectors(up, dir);
      const cd = (name === 'head' ? R.ColliderDesc.ball(r*s) : R.ColliderDesc.capsule(hh, r*s)).setRotation({ x:q1.x, y:q1.y, z:q1.z, w:q1.w }).setMass(m).setFriction(.85).setRestitution(.05).setCollisionGroups(GR.rag); w.createCollider(cd, body); body.userData = { rag:this };
      this.p[name] = body; this.pieces.push({ name, body, bones, c, b0 });
    }
    this.j = []; for (const [a, b, at, lim] of JOINTS) { const A = this.pieces.find(p => p.name === a), C = this.pieces.find(p => p.name === b), p = P(at), l1 = p.clone().sub(A.c), l2 = p.clone().sub(C.c); let d;
      if (lim === 'knee') { const o = A.b0*7, I = sk.bind; q1.set(W[o], W[o+1], W[o+2], W[o+3]); q2.set(-I[o], -I[o+1], -I[o+2], I[o+3]); const ax = v1.copy(AX).applyQuaternion(q2).applyQuaternion(q1).normalize(); d = R.JointData.revolute(l1, l2, { x:ax.x, y:ax.y, z:ax.z }); const u = P(at).sub(P(A.b0)).normalize(), e = P(at === B.calfL ? B.footL : B.footR).sub(P(at)).normalize(), f = Math.acos(Math.min(1, Math.max(-1, u.dot(e)))); d.limitsEnabled = true; d.limits = [-Math.max(.02, f)-.02, Math.max(.1, 2.35-f)]; } else d = R.JointData.spherical(l1, l2);
      const j = w.createImpulseJoint(d, A.body, C.body, true); j.setContactsEnabled?.(false); this.j.push({ j, A:A.body, C:C.body, lim }); }
  }
  /** keep shoulders, hips and neck within reach: a spring pushes back when the angle to the starting pose gets too wide */
  step(h) {
    this.t += h; for (const e of this.j) { if (e.lim === 'knee') continue; const a = e.A.rotation(), c = e.C.rotation(); q1.set(-a.x, -a.y, -a.z, a.w); q2.set(c.x, c.y, c.z, c.w); q1.multiply(q2); if (q1.w < 0) { q1.x = -q1.x; q1.y = -q1.y; q1.z = -q1.z; q1.w = -q1.w; } const s = Math.hypot(q1.x, q1.y, q1.z), ang = 2*Math.atan2(s, q1.w); if (ang < e.lim || s < 1e-5) continue; const k = Math.min(1.2, ang-e.lim)*26*h*Math.min(e.C.mass(), 6)*.12; v1.set(q1.x/s, q1.y/s, q1.z/s).applyQuaternion(q2.set(a.x, a.y, a.z, a.w)); e.C.applyTorqueImpulse({ x:-v1.x*k, y:-v1.y*k, z:-v1.z*k }, true); e.A.applyTorqueImpulse({ x:v1.x*k, y:v1.y*k, z:v1.z*k }, true); }
  }
  push(x, y, z, at = 'chest') { this.p[at].applyImpulse({ x, y, z }, true); }
  /** bone globals relative to the pelvis position, in the scale of the skeleton (model space without any turn) */
  read(G) {
    const s = this.s, W = this.W, o0 = this.p.pelvis.translation(); this.x = o0.x; this.y = o0.y; this.z = o0.z; let mv = 0;
    for (const p of this.pieces) { const t = p.body.translation(), r = p.body.rotation(), v = p.body.linvel(); mv = Math.max(mv, Math.hypot(v.x, v.y, v.z)); q1.set(r.x, r.y, r.z, r.w); for (const b of p.bones) { const o = b*7; v1.set(W[o+4]-p.c.x, W[o+5]-p.c.y, W[o+6]-p.c.z).applyQuaternion(q1); q2.set(W[o], W[o+1], W[o+2], W[o+3]).premultiply(q1); G[o] = q2.x; G[o+1] = q2.y; G[o+2] = q2.z; G[o+3] = q2.w; G[o+4] = (v1.x+t.x-o0.x)/s; G[o+5] = (v1.y+t.y-o0.y)/s; G[o+6] = (v1.z+t.z-o0.z)/s; } } this.speed = mv; return G;
  }
  /** seconds without movement */
  rest(dt) { this.still = this.speed < .22 ? this.still+dt : 0; return this.still; }
  dispose() { for (const p of this.pieces) this.w.removeRigidBody(p.body); this.pieces = []; this.j = []; }
}
/** bone globals (no turn, origin at the pelvis) -> local pose for the animator, for a body standing at yaw 0 of its own frame Q */
export function toPose(sk, G, Q, out) { const I = q2.copy(Q).invert(), L = new Float32Array(NB*4); for (let b = 0; b < NB; b++) { const o = b*7; q1.set(G[o], G[o+1], G[o+2], G[o+3]).premultiply(I); L[b*4] = q1.x; L[b*4+1] = q1.y; L[b*4+2] = q1.z; L[b*4+3] = q1.w; } for (let b = 0; b < NB; b++) { const k = b*4; if (!b) { out[0] = L[0]; out[1] = L[1]; out[2] = L[2]; out[3] = L[3]; continue; } const p = sk.par[b]*4, ax = -L[p], ay = -L[p+1], az = -L[p+2], aw = L[p+3], x = L[k], y = L[k+1], z = L[k+2], w = L[k+3]; out[k] = aw*x+ax*w+ay*z-az*y; out[k+1] = aw*y-ax*z+ay*w+az*x; out[k+2] = aw*z+ax*y-ay*x+az*w; out[k+3] = aw*w-ax*x-ay*y-az*z; } return out; }
export { NQ };
