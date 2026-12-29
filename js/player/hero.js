// The visible body of the player: walking, jumping, sitting in vehicles, falling. Uses the hero pack (own pictures, normal map, three levels of detail).
import { THREE } from '../render/shared.js';
import { Animator, B, NB, NQ } from '../actors/anim.js';
import { Ragdoll, toPose } from '../phys/ragdoll.js';
import { clamp, damp, smooth, wrap, lerp } from '../core/util.js';
const UP = new THREE.Vector3(0,1,0), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), V = new THREE.Vector3(), I0 = new THREE.Quaternion();
/** clip for sitting in or on a vehicle */
export const ridePose = m => m.rider ? { stand:'ride_stand', pedal:'cycle' }[m.rider.pose] || 'ride' : m.wheels.length === 2 ? 'ride' : 'drive';
export class Hero {
  constructor(g) { this.g = g; this.B = g.bodies; this.sex = 'm'; this.an = new Animator(this.B.lib, 'm'); this.sk = this.an.sk; this.s = 1; this.k = { tone:1, seed:.37, girth:0 }; this.wear = []; this.x = this.y = this.z = this.yaw = 0; this.height = this.sk.top || 1.8; this.G = new Float32Array(NB*7); this.steps = 0; this.v = 0; }
  /** pose for somebody on foot; p = interpolated position */
  foot(P, p, dt) {
    const a = this.an; if (this.rag) return; this.x = p.x; this.y = p.y; this.z = p.z; this.yaw = P.yaw; a.v = P.speed; if (P.jumped) { P.jumped = false; a.play('jump_start', { fade:.08, next:'fall_loop' }); } else if (!P.ground && P.air > .24 && a.mode === 'loco') a.play('fall_loop', { fade:.18 }); else if (P.ground && a.mode === 'clip' && /^(fall_loop|jump_start)$/.test(a.clip.name) && P.air === 0 && !P.jumpT) { if (P.speed > 1.2 || (P.land || 0) < 4) a.loco(.14); else a.play('land', { fade:.07, next:'loco' }); this.g.sound.play('land', { vol:.4 }); P.land = 0; }
    const want = P.lookYaw ?? this.g.rig.yaw, l = wrap(want-P.yaw), idle = P.speed < .3; a.gaze(Math.abs(l) < 1.9 && !P.car ? l*(idle ? .75 : .45) : 0, Math.abs(l) < 1.9 ? -this.g.rig.pitch*.35+.05 : 0, dt); a.update(dt); // steps
    if (a.mode === 'loco' && P.ground && P.speed > .5) { const f = Math.floor(a.p*2); if (f !== this.steps) { this.steps = f; const s = this.g.groundInfo(p.x, p.y, p.z), n = s === 6 || s === 5 || s === 7 ? 'grass' : s === 0 || s === 1 ? 'asphalt' : 'tile'; this.g.sound.play(['step_'+n+'_1','step_'+n+'_2','step_'+n+'_3'], { vol:clamp(.10+P.speed*.045, 0, .42), rate:.92+Math.random()*.16 }); } }
  }
  /** where a body sits in a vehicle -> world transform of its feet point */
  seat(c, clip, i = 0, k = .93) { const m = this.g.look.model(c.type), R = m.rider?.hip, s = !i && R ? { x:R[0], y:R[1], z:R[2] } : m.seats?.[i] || { x:0, y:m.hei*.5, z:0 }, h = clip.hip, v = c.v, q = c.q || v; if (R) k = 1; Q2.set(q.x, q.y, q.z, q.w); V.set(s.x-h[0]*k, s.y-h[1]*k, s.z-h[2]*k).applyQuaternion(Q2); return { x:(c.ix ?? v.x)+V.x, y:(c.iy ?? v.y)+V.y, z:(c.iz ?? v.z)+V.z, q:Q2 }; }
  ride(P, c, dt) {
    const a = this.an, m = this.g.look.model(c.type), clip = ridePose(m); if (a.mode !== 'clip' || a.clip.name !== clip) a.play(clip, { fade:P.getIn ? .4 : 0 }); const s = c.v.input.steer || 0; if (clip === 'drive') { a.layer('sl', s > .04 ? 'drive_turn_l' : null, { w:clamp(s*1.1), fade:.1, mask:'upper', once:false }); a.layer('sr', s < -.04 ? 'drive_turn_r' : null, { w:clamp(-s*1.1), fade:.1, mask:'upper', once:false }); } if (clip === 'cycle') a.rate = clamp(c.v.speed/4.2, 0, 2.4); const l = wrap(this.g.rig.yaw-Math.atan2(c.v.fx, c.v.fz)); a.gaze(Math.abs(l) < 1.6 ? l*.6 : 0, .02, dt); a.update(dt);
  }
  /** one frame: put the body into the draw list */
  draw(P, dt) {
    const B0 = this.B, cam = this.g.R.cam.position; let x = this.x, y = this.y, z = this.z, f; if (this.rag || this.lying) { if (this.rag) { this.rag.read(this.G); this.x = this.rag.x; this.y = this.rag.y; this.z = this.rag.z; } f = B0.poseRaw(this.sk, this.G); this.put(this.x, this.y, this.z, I0, f, cam); return; }
    Q.setFromAxisAngle(UP, this.yaw); this.s = 1; const c = P.car; if (c) { if (!c.v.bike) this.s = .93;  const md = this.g.rig.mode; if ((md === 1 || md === 2) && !P.getIn) return; const s = this.seat(c, this.an.clip || this.B.lib.get('drive', 'm')); x = s.x; y = s.y; z = s.z; Q.copy(s.q); const g = P.getIn; if (g) { g.t += dt/g.d; const k = smooth(0, 1, g.t); this.s = 1-(1-this.s)*k; V.set(g.x, g.y, g.z); if (g.local) { V.applyQuaternion(s.q); V.x += c.ix ?? c.v.x; V.y += c.iy ?? c.v.y; V.z += c.iz ?? c.v.z; } x = lerp(V.x, x, k); y = lerp(V.y, y, k)+Math.sin(Math.min(1, g.t)*Math.PI)*g.lift; z = lerp(V.z, z, k); Q2.setFromAxisAngle(UP, g.yaw+(g.local ? Math.atan2(c.v.fx, c.v.fz) : 0)); Q.copy(Q2.slerp(s.q.clone(), k)); if (g.t >= 1) P.getIn = null; } }
    else if (P.getOut) { const g = P.getOut; g.t += dt/g.d; const k = smooth(0, 1, g.t); x = lerp(g.x, x, k); y = lerp(g.y, y, k); z = lerp(g.z, z, k); Q.copy(Q2.copy(g.q).slerp(Q, k)); if (g.t >= 1) P.getOut = null; }
    f = B0.pose(this.an); this.cx = x; this.cy = y; this.cz = z; this.put(x, y, z, Q, f, cam);
  }
  put(x, y, z, q, f, cam) { if (f === null) return; const d = Math.hypot(x-cam.x, y-cam.y, z-cam.z), H = this.B.hero, S = H[Math.min(H.length-1, d < 9 ? 0 : d < 26 ? 1 : 2)]; this.B.push(S, x, y, z, this.s, q, f, f, 0, 0, .2, this.k); for (const w of this.wear) this.B.attach(w[0], 'm', w[1], x, y, z, this.s, q, f, f, 0, w[2], w[3], (w[4] || 0)+(this.k.room ? 510 : 0), .3); }
  // ------------------------------------------------------------------ falling and getting up
  fall(P, vel, spin = [0,0,0]) { if (this.rag) return; const a = this.an; Q.setFromAxisAngle(UP, this.yaw); if (P.car) { const s = this.seat(P.car, this.B.lib.get('drive', 'm')); Q.copy(s.q); } a.solve(); a.layers.length = 0; this.rag = new Ragdoll(this.g.phys, this.sk, a.G, this.cx ?? this.x, (this.cy ?? this.y)+.03, this.cz ?? this.z, Q.clone(), this.s, vel, spin); this.ragT = 0; this.rag.read(this.G); }
  still(dt) { this.ragT += dt; return this.rag ? this.rag.rest(dt) : 9; }
  /** stands up again; returns the seconds it takes and the new place */
  rise() {
    const g = this.g, a = this.an, G = this.G; this.rag.read(G); const y0 = this.rag.y, x0 = this.rag.x, z0 = this.rag.z; this.rag.dispose(); this.rag = null; const h = B.head*7, w = B.pelvis*7, c = this.B.lib.get('get_up', 'm'); this.B.lib.sample(c, 0, a.pose); const S = this.sk.fk(a.pose, [a.pose[NQ], a.pose[NQ+1], a.pose[NQ+2]]), a0 = Math.atan2(S[h+4]-S[w+4], S[h+6]-S[w+6]), yaw = Math.atan2(G[h+4]-G[w+4], G[h+6]-G[w+6])-a0, hx = S[w+4], hz = S[w+6], cy = Math.cos(yaw), sy = Math.sin(yaw), x = x0-(hx*cy+hz*sy), z = z0-(-hx*sy+hz*cy), y = g.phys.floor(x0, z0, y0+.9, 3) ?? y0-.1, q = new THREE.Quaternion().setFromAxisAngle(UP, yaw), pose = toPose(this.sk, G, q, new Float32Array(NQ+3)), lx = x0-x, lz = z0-z, T = this.sk.T; pose[NQ] = lx*cy-lz*sy-T[3]; pose[NQ+1] = y0-y-T[4]; pose[NQ+2] = lx*sy+lz*cy-T[5]; a.pose.set(pose); a.fresh = 1; a.mode = 'x'; const d = a.play('get_up', { fade:.5, next:'loco', rate:1.25 }); this.x = x; this.y = y; this.z = z; this.yaw = yaw; return { d, x, y, z, yaw };
  }
}
