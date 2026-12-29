// Third-person camera on foot and behind vehicles: spring arm, wall avoidance, speed effects, bumper and hood views.
import { THREE } from '../render/shared.js';
import { clamp, damp, dampAngle, lerp, wrap, smooth } from '../core/util.js';
import { GR } from '../phys/world.js';
export class CameraRig {
  constructor(R, phys) { this.R = R; this.cam = R.cam; this.phys = phys; this.yaw = 0; this.pitch = .16; this.dist = 4; this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.tgt = new THREE.Vector3(); this.shake = 0; this.fov = 60; this.mode = 0; this.free = 0; this.t = 0; this.arm = 4; this.side = .42; this.roll = 0; this.vy = 0; this.baseFov = 60; }
  kick(k) { this.shake = Math.min(1.2, this.shake + k); }
  // behind a vehicle
  vehicle(v, dt, input) {
    // the camera hangs on the direction of the car; the mouse adds an angle that fades away again, so a bend never leaves the view behind
    const [lx, ly] = input.look(dt), s = v.speed; this.t += dt; const vel = Math.atan2(v.vx, v.vz), head = Math.atan2(v.fx, v.fz), look = input.is('lookBack'); if (Math.abs(lx)+Math.abs(ly) > .0015) this.quiet = 0; else this.quiet = (this.quiet ?? 9)+dt; const idle = this.quiet > .9;
    if (this.base === undefined || this.cutNow) { this.base = this.cutNow ? head : this.yaw; this.off = wrap(this.yaw-this.base); this.cy = undefined; this.cutNow = false; } this.off = wrap(this.off-lx); this.pitch = clamp(this.pitch+ly, -.25, 1.15);
    const want = s > 3 && v.vlong > 0 ? head+clamp(wrap(vel-head), -.8, .8)*.5 : head; this.base = dampAngle(this.base, want, 3.4+Math.min(5.2, s*.36), dt); if (idle && (s > 1.5 || this.quiet > 4)) { this.off = damp(this.off, 0, 2.6, dt); this.pitch = damp(this.pitch, v.bike ? .20 : .175-v.fy*.35, 2.2, dt); } this.back = damp(this.back || 0, look ? 1 : 0, 16, dt); this.yaw = this.base+this.off+(this.back > .5 ? Math.PI : 0);
    const L = v.model.len, Hh = v.model.hei, c = this.cam; const ix = v.ix ?? v.x, iy = v.iy ?? v.y, iz = v.iz ?? v.z;
    this.fov = damp(this.fov, this.baseFov + smooth(12, 58, s)*17 + (v.boost||0)*6, 3.5, dt); const rough = this.shake*.06 + smooth(25, 75, s)*.006;
    if (this.mode === 1 || this.mode === 2) { // hood / inside
      const m = v.obj ? v.obj.matrixWorld : null, p = this.mode === 1 ? [0, Hh*.73, L*.12] : [.36, Hh*.80, -L*.02]; if (v.bike) { p[0] = 0; p[1] = Hh+.55; p[2] = 0; } const P = new THREE.Vector3(...p); if (m) P.applyMatrix4(m); else P.set(ix, iy+p[1], iz); this.pos.copy(P); const f = new THREE.Vector3(v.fx, v.fy, v.fz), a = this.off; f.applyAxisAngle(new THREE.Vector3(0,1,0), a); if (look) f.negate(); this.look.copy(P).addScaledVector(f, 10); c.up.set(v.ux*.55, .45+v.uy*.55, v.uz*.55).normalize(); this.arm = 3;
    } else {
      const base = L*.62 + 2.3 + (v.bike ? .6 : 0) + Hh*.35, D = (this.mode === 3 ? 1.7 : 1) * base + smooth(8, 55, s)*1.15, H = Hh*.78 + .28; this.cy = this.cy === undefined || Math.abs(this.cy-iy) > 1.6 ? iy : damp(this.cy, iy, 13, dt); this.tgt.set(ix, this.cy + H, iz); const cp = Math.cos(this.pitch), d = new THREE.Vector3(-Math.sin(this.yaw)*cp, Math.sin(this.pitch), -Math.cos(this.yaw)*cp);
      const hit = this.clear(this.tgt, d, D, v.body); this.arm = hit < this.arm ? hit : damp(this.arm, hit, 3, dt); this.pos.copy(this.tgt).addScaledVector(d, this.arm); this.look.copy(this.tgt).add(new THREE.Vector3(v.fx, 0, v.fz).multiplyScalar(1.2)); this.roll = damp(this.roll, clamp(-v.gy*.018, -.03, .03), 4, dt); c.up.set(Math.sin(this.roll)*Math.cos(this.yaw), 1, -Math.sin(this.roll)*Math.sin(this.yaw));
    }
    this.apply(dt, rough);
  }
  clear(o, d, D, body) { let m = D; const r = this.phys.cast(o.x, o.y, o.z, d.x, d.y, d.z, D+.35, GR.cam, body); if (r < m+.35) m = Math.max(.6, r-.35); return m; }
  foot(p, dt, input, aim, o = {}) {
    const [lx, ly] = input.look(dt); this.t += dt; this.base = undefined; this.yaw -= lx*(aim ? .6 : 1); this.pitch = clamp(this.pitch + ly*(aim ? .6 : 1), -1.0, 1.25); const c = this.cam; c.up.set(0,1,0); this.fov = damp(this.fov, aim ? 42 : this.baseFov + (o.run ? 4 : 0), 8, dt); const cr = this.crowd || 0, h = (o.h ?? 1.62)+cr*.42; const want = aim ? 1.75 : (o.dist ?? (this.mode === 3 ? 5.4 : 3.35))-cr*.35; this.side = damp(this.side, aim ? .52 : .34, 8, dt);
    this.vy = damp(this.vy || p.y, p.y, 14, dt); if (Math.abs(this.vy-p.y) > 2) this.vy = p.y; const cp = Math.cos(this.pitch), sx = -Math.cos(this.yaw), sz = Math.sin(this.yaw); this.tgt.set(p.x, this.vy + h, p.z); const sd = this.clear(this.tgt, new THREE.Vector3(sx,0,sz), this.side+.2, p.body); this.tgt.x += sx*Math.min(this.side, sd); this.tgt.z += sz*Math.min(this.side, sd);
    const d = new THREE.Vector3(-Math.sin(this.yaw)*cp, Math.sin(this.pitch), -Math.cos(this.yaw)*cp), hit = this.clear(this.tgt, d, want, p.body); this.arm = hit < this.arm ? hit : damp(this.arm, hit, 6, dt); this.pos.copy(this.tgt).addScaledVector(d, this.arm); this.look.copy(this.tgt).addScaledVector(d, -4); this.apply(dt, this.shake*.05);
  }
  apply(dt, rough) { const c = this.cam; this.shake = Math.max(0, this.shake - dt*2.2); const t = this.t*31; c.position.copy(this.pos); if (rough > 0) { c.position.x += Math.sin(t*1.3)*rough; c.position.y += Math.sin(t*1.7+1)*rough; c.position.z += Math.cos(t*1.1)*rough; } c.lookAt(this.look); if (Math.abs(c.fov-this.fov) > .01) { c.fov = this.fov; c.updateProjectionMatrix(); } this.R.blurK = 1; }
  cut() { this.R.first = true; this.cutNow = true; }
}
