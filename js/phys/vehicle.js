// Wheel-by-wheel vehicle simulation on top of a Rapier rigid body.
//  - every wheel is swept against the world as a ball, so tyres roll up kerbs instead of teleporting
//  - spring + damper + bump stop + anti-roll bar per axle
//  - brush-like transient tyre: combined slip curve with a peak and a falling tail, load sensitivity, relaxation length
//  - engine torque curve, slipping clutch, automatic gearbox, limited-slip differential, engine braking
//  - ABS / traction control / stability control, speed-sensitive steering with automatic counter-steer
// Coordinates: vehicle faces +Z, right side is -X, Y up. Units SI.
import { spec as getSpec, SURFACE, ASSIST } from '../../data/vehicles.js';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, G = 9.81;
const C = 1.40, B = Math.tan(Math.PI / (2 * C)); // slip curve: peak exactly at 1, tail about 0.81
const curve = e => Math.sin(C * Math.atan(B * e));
const SUB = 6;
const _t = {x:0,y:0,z:0}, _q = {x:0,y:0,z:0,w:1}, _v = {x:0,y:0,z:0}, _w = {x:0,y:0,z:0}, _o = {x:0,y:0,z:0}, _d = {x:0,y:0,z:0}, _i = {x:0,y:0,z:0}, _tq = {x:0,y:0,z:0}, _id = {x:0,y:0,z:0,w:1};

export class Vehicle {
  /** R: Rapier module, world: Rapier world, type: key of data/vehicles.js, model: metadata of the 3D model (optional) */
  constructor(R, world, type, model, pos, yaw, opt = {}) {
    this.R = R; this.world = world; this.type = type; const s = this.s = getSpec(type), g = s.geo || getSpec('sedan').geo;
    const m = model || { len:g.len, wid:g.wid, hei:g.hei, wheelbase:g.wb, wheels: s.bike ? [{x:0,y:g.r,z:g.wb/2,r:g.r,w:.1,steer:1,drive:0},{x:0,y:g.r,z:-g.wb/2,r:g.r,w:.12,steer:0,drive:1}]
      : [1,-1].flatMap(f => [1,-1].map(d => ({ x:d*g.track/2, y:g.r, z:f*g.wb/2, r:g.r, w:.21, steer:f>0?1:0, drive:0 }))) };
    this.model = m; this.bike = !!s.bike; this.mass = s.mass + (s.rider || 0) * (opt.rider === false ? 0 : 1);
    const L = m.len, Wd = m.wid, Hh = m.hei, M = this.mass, cg = s.cg;
    this.wb = m.wheelbase || g.wb; this.cg = cg;
    // where the mass sits along the wheelbase (z=0 is midway between the axles)
    let zf = -1e9, zr = 1e9; for (const w of m.wheels) { zf = Math.max(zf, w.z); zr = Math.min(zr, w.z); }
    this.zcg = zr + (zf - zr) * s.front; this.zf = zf; this.zr = zr;
    const bd = R.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setRotation({ x:0, y:Math.sin(yaw/2), z:0, w:Math.cos(yaw/2) })
      .setAdditionalMassProperties(M, { x:0, y:cg, z:this.zcg }, { x:M/12*(Hh*Hh+L*L)*.92, y:M/12*(Wd*Wd+L*L)*.98, z:M/12*(Wd*Wd+Hh*Hh)*(this.bike?.8:1.15) }, _id).setAngularDamping(.12).setCcdEnabled(!!opt.ccd).setCanSleep(true);
    this.body = world.createRigidBody(bd); this.body.userData = this;
    this.colliders = this.buildColliders(L, Wd, Hh, opt);
    // wheels
    const axle = {}; for (const w of m.wheels) (axle[w.z.toFixed(2)] ||= []).push(w);
    const zs = Object.keys(axle).map(Number).sort((a, b) => b - a), nA = zs.length;
    this.wheels = m.wheels.map((w, i) => {
      const fr = w.z > 0 ? 1 : 0, nF = m.wheels.filter(k => (k.z > 0) === (w.z > 0)).length, Fz0 = M * G * (fr ? s.front : 1 - s.front) / nF, f = fr ? s.fF : s.fR, k = Fz0 / G * (2*Math.PI*f) ** 2;
      const drv = nF ? (fr ? 1 - this.driveRear : this.driveRear) : 0;
      return { i, x:w.x, y:w.y, z:w.z, r:w.r, w:w.w, front:fr, left:w.x > .05 ? 1 : 0, steer:w.steer, Fz0, k, cB:2*Math.sqrt(k*Fz0/G)*(s.dampB || .28), cR:2*Math.sqrt(k*Fz0/G)*(s.dampR || .46), sd:Math.min(Fz0/k*.98, this.bike ? .1 : .13), sb:s.mass > 5000 ? .11 : (s.bump || .085),
        share: this.driveShare(fr, nF), I:Math.max(.02, .55*w.r*w.r*(s.mass > 5000 ? 90 : this.bike ? Math.min(12, s.mass*.05+1) : 17+w.w*30)), shape:new R.Ball(w.r), arb:(fr ? (s.arbF || 0) : (s.arbR || 0)) * .6, pair:-1,
        s:0, sp:0, hit:false, Fz:0, om:0, rot:0, ux:0, uy:0, delta:0, slip:0, sx:0, sy:0, abs:1, surf:0, nx:0, ny:1, nz:0, cx:0, cy:0, cz:0, Fx:0, Fy:0, burst:0 };
    });
    for (const a of this.wheels) for (const b of this.wheels) if (a !== b && Math.abs(a.z - b.z) < .05 && a.x * b.x < 0) a.pair = b.i;
    this.input = { throttle:0, brake:0, steer:0, hand:0 };  // what the driver wants; throttle/brake 0..1, steer -1 (right) .. 1 (left)
    this.assist = ASSIST.normal; this.steer = 0; this.gear = 1; this.rpm = s.idle || 0; this.we = (s.idle || 0) * Math.PI / 30; this.shiftT = 0; this.shiftHold = 0; this.clutch = 0; this.tcs = 1; this.dirn = 1;
    this.help = 0; this.hb = 0; this.Iyaw = M/12*(Wd*Wd+L*L)*.98; this.simple = !!opt.simple; this.engineOn = opt.engineOn !== false; this.health = 1; this.power = 1; this.speed = 0; this.vlong = 0; this.vlat = 0; this.yawRate = 0; this.beta = 0; this.grounded = 0; this.airT = 0; this.muScale = 1; this.parked = !!opt.parked; this.gx = 0; this.gy = 0; this.lean = 0; this.boost = 0; this.up = 1; this.handT = 0; this.flood = 0;
    this.ray = new R.Ray({ x:0,y:0,z:0 }, { x:0,y:-1,z:0 }); this.pw = this.peakTorqueScale(); this.groundInfo = opt.groundInfo || null; this.groups = opt.wheelGroups; this.filter = opt.wheelFilter;
    this.fx = this.fy = this.fz = this.tx = this.ty = this.tz = 0; this.x = pos.x; this.y = pos.y; this.z = pos.z;
  }
  get driveRear() { const d = this.s.drive; return d; }           // 0 front wheel drive, 1 rear wheel drive, between = all wheels
  driveShare(front, n) { const d = this.s.drive; return (front ? 1 - d : d) / n; }
  buildColliders(L, Wd, Hh, opt) {
    const R = this.R, out = [], add = d => { d.setDensity(0).setFriction(.32).setRestitution(.12).setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(this.mass * 18); if (opt.groups !== undefined) d.setCollisionGroups(opt.groups); const c = this.world.createCollider(d, this.body); out.push(c); return c; };
    if (this.bike) { const r = this.model.wheels[0].r; add(R.ColliderDesc.roundCuboid(.12, Math.max(.05, Hh*.22), L*.5-.12-r*.35, .08).setTranslation(0, r*.75+Hh*.24, 0)); if (this.s.rider && opt.rider !== false) add(R.ColliderDesc.capsule(.28, .2).setTranslation(0, Hh*.75+.35, -.15)); return out; }
    const big = Hh > 2.2, lo = big ? .32 : .2, h1 = big ? Hh - .05 : Hh * .6, w = Wd/2, l = L/2, P = [];
    const zc = ((this.model.zc) || 0);
    // lower body: chamfered hull so bumpers glance off instead of catching edges
    for (const sx of [-1,1]) for (const sz of [-1,1]) for (const [y, iw, il] of [[lo+.03, .16, L*.24],[lo+.16, .10, .10],[lo+.27, .02, .03],[h1-.1, .03, big?.04:.1],[h1, .14, big?.12:.3]]) { P.push(sx*(w-iw), y, sz*(l-il)+zc, sx*(w-iw-.16), y, sz*(l-il+.03 > l ? l : l-il+.03)+zc); }
    add(R.ColliderDesc.convexHull(new Float32Array(P)));
    if (!big) { const Q = []; for (const sx of [-1,1]) { Q.push(sx*(w-.12), h1-.05, L*.2, sx*(w-.12), h1-.05, -L*.42, sx*(w-.32), Hh, L*.02, sx*(w-.32), Hh, -L*.26); } add(R.ColliderDesc.convexHull(new Float32Array(Q))); }
    return out;
  }
  // scale the curve so that peak power equals the catalogue number
  peakTorqueScale() { const s = this.s; if (s.ev || !s.kw) return 1; let p = 0; for (let r = s.idle; r <= s.red; r += 50) p = Math.max(p, this.rawTorque(r) * r * Math.PI / 30); this.hp = p; return s.kw * 1000 / p; }
  rawTorque(rpm) { const s = this.s, x = rpm / s.peak; if (rpm > s.red * 1.03) return 0; let k = x < 1 ? .52 + .48 * Math.sin(Math.min(1, x) * Math.PI / 2) : 1 - .34 * Math.pow((rpm - s.peak) / (s.red - s.peak), 1.7); if (rpm > s.red) k *= 1 - (rpm / s.red - 1) / .03; return s.nm * k; }
  engineTorque(rpm, thr) { const s = this.s, full = this.rawTorque(rpm) * (rpm > s.peak ? 1 + (this.pw - 1) * Math.min(1, (rpm - s.peak) / (s.red - s.peak) * 2) : 1) * this.power * (1 + .5*this.help); const drag = s.nm * (.07 + .10 * rpm / s.red); return full * thr - drag * (1 - thr); }
  setPose(x, y, z, yaw) { this.body.setTranslation({ x, y, z }, true); this.body.setRotation({ x:0, y:Math.sin(yaw/2), z:0, w:Math.cos(yaw/2) }, true); this.body.setLinvel({ x:0,y:0,z:0 }, true); this.body.setAngvel({ x:0,y:0,z:0 }, true); for (const w of this.wheels) { w.om = w.ux = w.uy = w.s = 0; } }
  setSpeed(v) { this.read(); this.body.setLinvel({ x:this.fx*v, y:this.fy*v, z:this.fz*v }, true); for (const w of this.wheels) w.om = v / w.r; if (!this.s.ev) { let g = 1; while (g < this.s.gears.length && v / this.wheels[0].r * this.s.gears[g-1] * this.s.final * 9.55 > this.s.red * .6) g++; this.gear = g; this.we = Math.max(this.s.idle/9.55, v / this.wheels[0].r * this.s.gears[g-1] * this.s.final); } }
  read() {
    const b = this.body; b.translation(_t); b.rotation(_q); b.linvel(_v); b.angvel(_w);
    const { x, y, z, w } = _q; this.qx = x; this.qy = y; this.qz = z; this.qw = w; this.x = _t.x; this.y = _t.y; this.z = _t.z;
    // body axes: r = +X (left side of the car), u = +Y, f = +Z
    this.rx = 1-2*(y*y+z*z); this.ry = 2*(x*y+w*z); this.rz = 2*(x*z-w*y);
    this.ux = 2*(x*y-w*z); this.uy = 1-2*(x*x+z*z); this.uz = 2*(y*z+w*x);
    this.fx = 2*(x*z+w*y); this.fy = 2*(y*z-w*x); this.fz = 1-2*(x*x+y*y);
    this.vx = _v.x; this.vy = _v.y; this.vz = _v.z; this.wx = _w.x; this.wy = _w.y; this.wz = _w.z;
    this.vlong = _v.x*this.fx + _v.y*this.fy + _v.z*this.fz; this.vlat = _v.x*this.rx + _v.y*this.ry + _v.z*this.rz; this.speed = Math.hypot(_v.x, _v.y, _v.z);
    this.yawRate = _w.x*this.ux + _w.y*this.uy + _w.z*this.uz; this.up = this.uy; this.beta = this.speed > 2 ? Math.atan2(this.vlat, Math.abs(this.vlong)) : 0;
  }
  /** map simple forward/back wishes to throttle, brake and gear direction (brake becomes reverse at standstill) */
  drive(fwd, back, steer, hand) {
    const I = this.input, v = this.vlong; I.steer = steer; I.hand = hand;
    if (this.dirn > 0) { I.throttle = fwd; I.brake = back; if (back > .1 && fwd < .1 && v < .8) { this.dirn = -1; this.gear = -1; this.shiftT = .12; } }
    else { I.throttle = back; I.brake = fwd; if (fwd > .1 && back < .1 && v > -.8) { this.dirn = 1; this.gear = 1; this.shiftT = .12; } }
  }
  /** add wheel, engine and air forces for one physics step; call before world.step() */
  step(dt) {
    const b = this.body, s = this.s, I = this.input;
    if (b.isSleeping()) { if (this.parked && !I.throttle) { this.speed = this.vlong = this.vlat = 0; return; } b.wakeUp(); }
    this.read(); const v = this.vlong, av = Math.abs(v), W = this.wheels, A = this.assist;
    if (I.hand > .1) this.handT = this.help ? .25 : 1; else this.handT = Math.max(0, this.handT - dt);
    const hold = !this.parked && I.throttle < .02 && I.brake < .02 && av < .9 ? 1 : 0;   // automatic brake hold at standstill
    // ---------------------------------------------------------------- steering
    const K = this.help, hbT = I.hand > .1 && av > 3 ? 1 : 0; this.hb = clamp(this.hb + clamp(hbT - this.hb, -dt/.20, dt/.06), 0, 1); const hb = this.hb, big = s.mass > 5000, gK = this.bike ? .55*K : big ? .45*K : .92*K, gF = 1 + gK, gR = (1 + gK*1.10) * (1 - hb * (K ? .38 + .24*Math.min(1, Math.abs(I.steer)*1.5) : 0));
    const muG = this.bike ? s.mu * this.muScale * G * (.74 + .38*K) : s.mu * gF * this.muScale * G, maxA = (s.steer || 37) * Math.PI / 180, lim = Math.min(maxA, Math.atan(this.wb * muG * 1.02 / Math.max(1, v*v)) + (this.bike ? .05 : .135));
    const vfLat = this.vlat + this.yawRate * (this.zf - this.zcg), bf = av > 4 ? clamp(Math.atan2(vfLat, av), -.7, .7) * Math.min(1, (av-4)/6) * A.counter * (v > 0 ? 1 : 0) : 0;
    const vc = Math.sqrt(muG * (this.bike ? 7 : 8.5)), turnIn = clamp((Math.abs(I.steer) - .72) / .24, 0, 1) * (v > vc && !hbT ? 1 : 0); this.cs = clamp((this.cs || 0) + clamp(turnIn - (this.cs || 0), -dt/.16, dt/.40), 0, 1); const ease = this.help * this.cs * this.cs, fast = clamp((v - vc) / 5, 0, 1);
    const slide = Math.abs(this.beta) > .1 && v > 5 ? 1 : 0, target = clamp(I.steer * lim + bf * (slide ? 1 : .55), -maxA, maxA);
    const rate = A.steerRate * (1 + .75*K) * (I.steer === 0 ? 1.35 : 1) * (slide ? 1.8 : 1) * maxA * (s.mass > 5000 ? .55 : 1); this.steer += clamp(target - this.steer, -rate*dt, rate*dt); this.lim = lim;
    // ---------------------------------------------------------------- gather contacts
    let fX = 0, fY = 0, fZ = 0, tX = 0, tY = 0, tZ = 0, ng = 0; const comx = this.x + this.ux*this.cg + this.fx*this.zcg, comy = this.y + this.uy*this.cg + this.fy*this.zcg, comz = this.z + this.uz*this.cg + this.fz*this.zcg;
    const up = 0.34;
    for (const w of W) {
      // wheel centre at rest, raised by the search distance
      const oy = w.y + w.sb + up; _o.x = this.x + this.rx*w.x + this.ux*oy + this.fx*w.z; _o.y = this.y + this.ry*w.x + this.uy*oy + this.fy*w.z; _o.z = this.z + this.rz*w.x + this.uz*oy + this.fz*w.z;
      _d.x = -this.ux; _d.y = -this.uy; _d.z = -this.uz; const max = w.sb + up + w.sd;
      let sNew = -w.sd; w.hit = false;
      if (this.up > -.2) {
        // the ray is exact on flat ground, the swept ball finds kerbs, debris and other cars
        const ray = this.ray; ray.origin = _o; ray.dir = _d; let tp = 1e9; const hr = this.world.castRayAndGetNormal(ray, max + w.r * 1.2, false, undefined, this.groups, undefined, b, this.filter);
        if (hr) { const n = hr.normal, nu = n.x*this.ux + n.y*this.uy + n.z*this.uz; if (nu > .3) { tp = hr.timeOfImpact - (this.bike ? w.r - .05 + .05/nu : w.r / nu); if (tp < max) { w.hit = true; sNew = w.sb + up - tp; w.nx = n.x; w.ny = n.y; w.nz = n.z; w.nu = nu; w.other = hr.collider; } } }
        const h = this.simple ? null : this.world.castShape(_o, _id, _d, w.shape, 0, max, false, undefined, this.groups, undefined, b, this.filter);
        if (h && h.time_of_impact < tp - .006) {
          const n = h.normal1; let nx = n.x, ny = n.y, nz = n.z, nu = nx*this.ux + ny*this.uy + nz*this.uz; if (nu < 0) { nx = -nx; ny = -ny; nz = -nz; nu = -nu; }
          if (nu > .12 && !(this.bike && w.hit && nx*w.nx + ny*w.ny + nz*w.nz > .97)) { w.hit = true; sNew = w.sb + up - h.time_of_impact; w.nx = nx; w.ny = ny; w.nz = nz; w.nu = nu; w.other = h.collider; }
        }
      }
      const s0 = w.s; let sv = (sNew - s0) / dt; if (sv > 4.5) { sv = 4.5; } w.sv = sv; w.s = w.hit ? Math.min(sNew, w.sb + .05) : Math.max(sNew, s0 - 2.2*dt);
      w.over = w.hit ? Math.max(0, sNew - w.sb) : 0;
    }
    for (const w of W) {
      if (!w.hit) { w.Fz = 0; continue; }
      let F = w.Fz0 + w.k * w.s + (w.sv > 0 ? w.cB : w.cR) * w.sv; if (w.over > 0) F += w.k * 6 * w.over; else if (w.s > w.sb*.7) F += w.k * 2.5 * (w.s - w.sb*.7);
      if (w.pair >= 0 && w.arb) F += w.arb * (w.s - W[w.pair].s);
      w.Fz = clamp(F, 0, w.Fz0 * 7); if (w.Fz > 0) ng++;
    }
    this.grounded = ng; this.airT = ng ? 0 : this.airT + dt;
    // ---------------------------------------------------------------- drivetrain
    this.gearbox(dt, v); const ratio = this.gear > 0 ? s.gears[this.gear-1] * s.final : this.gear < 0 ? -(s.gears[0] * s.final * 1.05) : 0, thr = this.engineOn && this.shiftT <= 0 ? I.throttle * (1 - .9*ease*fast) * this.tcsCut(v) * (this.bike ? this.keepDown(dt, ratio) : 1) * clamp((s.top * (this.gear < 0 ? .22 : 1) - av * 3.6) / 6, 0, 1) : 0;
    const totB = this.mass * G * (1.22 + .5*K) * W[0].r * (s.brake || 1), nF = W.reduce((a, w) => a + w.front, 0) || 1, nR = W.length - nF || 1, bias = clamp(s.front + .10, .5, .74);
    // ---------------------------------------------------------------- per wheel kinematics
    let om = 0, sh = 0; const h = dt / SUB;
    for (const w of W) {
      w.delta = w.steer ? this.steer * w.steer : 0; if (w.steer && !this.bike && Math.abs(this.steer) > .02) { const Rr = this.wb / Math.tan(Math.abs(this.steer)), in_ = (this.steer > 0) === (w.x > 0); w.delta = Math.sign(this.steer) * Math.atan(this.wb / (Rr + (in_ ? -1 : 1) * Math.abs(w.x) * .8)); }
      w.brk = I.brake * totB * (w.front ? bias/nF : (1-bias)/nR); if (!w.front && I.hand) w.brk = Math.max(w.brk, I.hand * w.Fz0 * w.r * (K && av > 5 ? 2.6 - 2.15*Math.min(1, Math.abs(I.steer)*1.6) : 2.6)); if (this.parked) w.brk = Math.max(w.brk, w.Fz0 * w.r * 1.2); else if (hold) w.brk = Math.max(w.brk, w.Fz0 * w.r * .35);
      w.Fx = w.Fy = 0; om += w.om * w.share; sh += w.share;
      if (!w.hit || w.Fz <= 0) { w.ax = 0; continue; }
      // contact frame
      const cs = Math.cos(w.delta), sn = Math.sin(w.delta); let hx = this.fx*cs + this.rx*sn, hy = this.fy*cs + this.ry*sn, hz = this.fz*cs + this.rz*sn; const dn = hx*w.nx + hy*w.ny + hz*w.nz; hx -= w.nx*dn; hy -= w.ny*dn; hz -= w.nz*dn; const l = 1/Math.hypot(hx, hy, hz); hx *= l; hy *= l; hz *= l;
      w.hx = hx; w.hy = hy; w.hz = hz; w.lx = w.ny*hz - w.nz*hy; w.ly = w.nz*hx - w.nx*hz; w.lz = w.nx*hy - w.ny*hx; // lateral axis (to the left)
      const cy = w.y + w.s; w.cx = this.x + this.rx*w.x + this.ux*cy + this.fx*w.z - w.nx*w.r; w.cy = this.y + this.ry*w.x + this.uy*cy + this.fy*w.z - w.ny*w.r; w.cz = this.z + this.rz*w.x + this.uz*cy + this.fz*w.z - w.nz*w.r;
      const px = w.cx - comx, py = w.cy - comy, pz = w.cz - comz, vx = this.vx + this.wy*pz - this.wz*py, vy = this.vy + this.wz*px - this.wx*pz, vz = this.vz + this.wx*py - this.wy*px;
      w.vf = vx*w.hx + vy*w.hy + vz*w.hz; w.vl = vx*w.lx + vy*w.ly + vz*w.lz;
      const g = this.groundInfo ? this.groundInfo(w.cx, w.cy, w.cz, w.other) : 0, S = SURFACE[g] || SURFACE[0]; w.surf = g; w.roll = S.roll;
      const load = w.Fz / w.Fz0; w.D = s.mu * S.mu * (w.front ? gF : gR) * this.muScale * (1 - .09 * (load - 1)) * w.Fz * (w.burst ? .55 : 1); if (w.D < 0) w.D = 0;
      w.kp = w.surf === 6 || w.surf === 5 || w.surf === 7 ? .16 : .092; w.ap = (s.mass > 5000 ? .17 : .128) * (this.bike ? 1 : w.front ? 1.10 : .88) * (w.surf === 6 || w.surf === 5 || w.surf === 7 ? 1.5 : 1);
      const V = Math.abs(w.vf), Ly = .36; w.uy = (w.uy - w.vl * dt) / (1 + V * dt / Ly); w.Ly = Ly; w.sFx = 0; w.sFy = 0; w.V = V;
      w.emax = 1 + 14 * Math.min(1, Math.hypot(w.vf, w.vl, w.om*w.r*.5) / 3);
    }
    om /= sh || 1;
    // ---------------------------------------------------------------- sub-stepped wheel spin + engine + clutch
    const cut = 1 - .62*K*(1 - hb), ice = !s.ev, Ie = s.mass > 5000 ? 1.6 : this.bike ? .02 : .16; let we = this.we, lastC = 0; this.whp = 0;
    for (let k = 0; k < SUB; k++) {
      let axleT = 0;
      if (ratio && !this.dead) {
        if (ice) {
          const ws = om * ratio, rpm = we * 9.5493, idle = s.idle, open = this.shiftT > 0 ? 0 : 1;
          let Te = this.engineOn ? this.engineTorque(rpm, thr) : -s.nm*.15; if (this.engineOn && rpm < idle * 1.05) Te += clamp((idle * 1.05 - rpm) / idle * 4, 0, 1) * s.nm * .8;
          const cap = open * s.nm * 1.7 * clamp((rpm - idle * .92) / (idle * (thr > .2 ? 1.9 : 6)), 0, 1), Kc = s.nm * .16, lock = Math.abs(ws) * 9.5493 > idle * 1.25 ? open * s.nm * 1.7 : cap;
          const Tc = clamp((we - ws) * Kc, -lock, lock); we += (Te - Tc) / Ie * h; if (we < 0) we = 0; axleT = Tc * ratio * .92; lastC = Tc;
        } else { const wm = Math.abs(om * ratio), P = s.kw * 1000 * this.power * (1 + .35*this.help), T = Math.min(s.nm * (1 + .3*this.help), P / Math.max(1, wm)); axleT = (T * thr * (Math.abs(v) * 3.6 > s.top ? 0 : 1) - (thr < .05 && Math.abs(om) > 2 ? Math.sign(om) * (this.gear > 0 ? 1 : -1) * s.nm * .09 : 0)) * ratio * .95; we = wm; }
      } else if (ice) { const rpm = we * 9.5493; we += (this.engineOn ? this.engineTorque(rpm, I.throttle) + (rpm < s.idle ? s.nm*.5 : 0) : -s.nm*.2) / Ie * h; if (we < 0) we = 0; }
      let on = 0;
      for (const w of W) {
        let T = 0; if (w.share) { T = axleT * w.share + (om - w.om) * w.share * (s.lsd || (this.s.nm * 1.1)); }   // limited slip coupling
        const Inert = w.I + (w.share && ice && ratio ? Ie * ratio * ratio * w.share * .22 : 0);
        if (w.Fz > 0) {
          const Vs = w.om * w.r - w.vf, Lx = .17; let ux = (w.ux + Vs * h) / (1 + w.V * h / Lx); let ex = ux / Lx / w.kp, ey = w.uy / w.Ly / w.ap, e = Math.hypot(ex, ey);
          if (e > w.emax) { const q = w.emax / e; ux *= q; ex *= q; ey *= q; e = w.emax; }
          w.ux = ux; const m = e > 1e-4 ? w.D * curve(e) / e : w.D * C * B, el = K ? Math.hypot(ex * cut, ey) : e, ml = K ? (el > 1e-4 ? w.D * curve(el) / el : w.D * C * B) : m; const dmp = w.V < 1.5 ? (1.5 - w.V) / 1.5 : 0;
          let Fx = m * ex + dmp * clamp(Vs * w.Fz0 * .25, -w.D*.3, w.D*.3), Fy = ml * ey - dmp * clamp(w.vl * w.Fz0 * .35, -w.D*.3, w.D*.3); w.Fx = Fx; w.Fy = Fy; w.sFx += Fx; w.sFy += Fy; w.e = e; w.ex = ex;
          // brakes with anti-lock
          let Tb = w.brk; if (A.abs && !(I.hand && !w.front) && Tb > 0 && w.V > 1.6) { w.abs = clamp(w.abs + clamp((1.04 + (w.vf > 0 ? ex : -ex)) * 22, -30, 9) * h, .06, 1); Tb *= w.abs; } else w.abs = 1;
          Tb += w.Fz * .012 * w.roll * w.r * (w.burst ? 6 : 1); if (w.eb) Tb += w.eb;
          let o = w.om + (T - Fx * w.r) / Inert * h; const db = Tb / Inert * h; o = o > db ? o - db : o < -db ? o + db : 0; w.om = o;
        } else { let o = w.om + T / Inert * h; const db = (w.brk + 2) / Inert * h; w.om = o > db ? o - db : o < -db ? o + db : 0; w.ux = w.uy = 0; w.e = 0; w.ex = 0; }
        on += w.om * w.share;
      }
      om = on / (sh || 1);
    }
    this.we = we; this.rpm = s.ev ? we * 9.5493 : we * 9.5493; this.load = clamp(lastC / (s.nm || 1), -1, 1.2);
    // ---------------------------------------------------------------- sum forces
    const hrc = this.cg * (this.bike ? 0 : .10 + .66*K); let maxSlip = 0;
    for (const w of W) {
      w.rot += w.om * dt; if (!(w.Fz > 0)) { w.slip = 0; continue; }
      const Fx = w.sFx / SUB, Fy = w.sFy / SUB, Fn = w.Fz / Math.max(.4, w.nu); w.Fx = Fx; w.Fy = Fy;
      const x = w.nx*Fn + w.hx*Fx + w.lx*Fy, y = w.ny*Fn + w.hy*Fx + w.ly*Fy, z = w.nz*Fn + w.hz*Fx + w.lz*Fy; fX += x; fY += y; fZ += z;
      const px = w.cx + this.ux*hrc - comx, py = w.cy + this.uy*hrc - comy, pz = w.cz + this.uz*hrc - comz; tX += py*z - pz*y; tY += pz*x - px*z; tZ += px*y - py*x;
      const vs = Math.hypot(w.om * w.r - w.vf, w.vl); w.slip = vs > .6 ? clamp((w.e - 1.05) / 2.2, 0, 1) * clamp(vs / 4, 0, 1) : 0; if (w.slip > maxSlip) maxSlip = w.slip;
    }
    this.slip = maxSlip;
    // air
    const q = .6 * this.speed; fX -= this.vx*q*s.cda; fY -= this.vy*q*s.cda; fZ -= this.vz*q*s.cda; if (s.cla) { const d = .6 * v * v * s.cla; fX -= this.ux*d; fY -= this.uy*d; fZ -= this.uz*d; }
    if (ease > .01 && ng >= (this.bike ? 1 : 2)) { const a = this.mass * ease * clamp((v - vc) * 1.3, 0, big ? 4 : 7.5) * (I.throttle > .1 ? 1 : .35); fX -= this.fx*a; fY -= this.fy*a; fZ -= this.fz*a; }
    // ---------------------------------------------------------------- stability control and balance
    for (const w of W) w.eb = 0;
    const bk = this.bike, v0 = bk ? .8 : 2; this.refY = 0;
    if (K && ng >= (bk ? 1 : 2) && av > v0) { // direct reaction to the wheel, slides that stay catchable and end when the hand brake is released
      const soft = Math.min(1, (av - v0) / (bk ? 2 : 4)), g0 = muG * .96 / Math.max(av, 1), gm = v * Math.tan(clamp(I.steer * lim, -1.2, 1.2)) / this.wb; let ref = clamp(gm, -g0, g0) * (1 + .75*hb); const be = v > 0 ? this.beta : 0, ab = Math.abs(be), wide = .10 + .42*hb;
      if (hb > .02 && ref * be < 0) ref *= 1 - clamp((ab - .38) / .34, 0, 1);          // far enough sideways: stop turning in further
      this.refY = ref * soft; const yr = bk ? this.wy : this.yawRate, acc = clamp((ref - yr) * (8.5 + 2*hb), -16, 16) * soft, over = be - clamp(be, -wide, wide), al = clamp(over * 16, -9, 9) * Math.min(1, av / 7) * (1 - .6*hb), T = this.Iyaw * K * (acc + al) * (ng / W.length); if (bk) tY += T; else { tX += this.ux*T; tY += this.uy*T; tZ += this.uz*T; }
      const hl = bk ? Math.hypot(this.rx, this.rz) || 1 : 1, dl = v > 0 ? this.vlat - clamp(this.vlat, -av*wide, av*wide) : 0, F = -this.mass * K * clamp(dl * 4.6, -10, 10) * (1 - .8*hb) * (ng / W.length) / hl; fX += this.rx*F; if (!bk) fY += this.ry*F; fZ += this.rz*F; if (dl) { const push = Math.min(Math.abs(F) * .55 * Math.min(1, ab*1.6), this.mass * 4.5) * (I.brake > .1 ? 0 : 1); fX += this.fx*push; fY += this.fy*push; fZ += this.fz*push; }
    }
    if (!K && A.esc && ng >= 3 && v > 7 && !this.handT && !this.bike) {
      const ref = clamp(v * Math.tan(this.steer) / (this.wb * (1 + v*v/900)), -muG*.95/v, muG*.95/v), err = this.yawRate - ref, lim2 = .07;
      if (Math.abs(err) > lim2) { const over = Math.sign(err) === Math.sign(this.yawRate) && Math.abs(this.yawRate) > Math.abs(ref), T = clamp(Math.abs(err) - lim2, 0, .5) * 2 * A.esc * this.mass * G * .3 * W[0].r; const side = err > 0 ? 0 : 1; for (const w of W) if (over ? (w.front && w.left === side) : (!w.front && w.left !== side)) w.eb = T; this.esc = 1; } else this.esc = 0;
    }
    if (this.bike) this.balance(dt, v); else if (!ng && this.up > .3) { // gentle self-levelling in the air so jumps land on wheels
      tX -= this.wx * this.mass * .25; tZ -= this.wz * this.mass * .25; }
    _i.x = fX*dt; _i.y = fY*dt; _i.z = fZ*dt; b.applyImpulse(_i, true); _tq.x = tX*dt; _tq.y = tY*dt; _tq.z = tZ*dt; b.applyTorqueImpulse(_tq, true);
    this.gx += ((fX*this.fx + fY*this.fy + fZ*this.fz) / (this.mass*G) - this.gx) * .2; this.gy += ((fX*this.rx + fY*this.ry + fZ*this.rz) / (this.mass*G) - this.gy) * .2;
    if (this.parked && this.speed < .05 && Math.abs(this.yawRate) < .02 && ng === W.length) { this.still = (this.still || 0) + dt; if (this.still > .6) { b.sleep(); this.still = 0; } } else this.still = 0;
  }
  tcsCut(v) { // traction control: hold the driven wheels near peak grip; `pro` lets them spin
    const A = this.assist; if (!A.tcs || this.handT) { this.tcs = 1; return 1; } let e = 0, n = 0; for (const w of this.wheels) if (w.share && w.Fz > 0) { e += w.ex * (this.gear < 0 ? -1 : 1); n++; } e /= n || 1;
    const lim = 1.05 + (1 - A.tcs) * (2.2 - 1.4*this.help); this.tcs = clamp(this.tcs + clamp((lim - e) * .06, -.10, .03), .1, 1); return this.tcs; }
  /** two-wheelers: as much gas as the front wheel can take without leaving the road */
  keepDown(dt, ratio) { const s = this.s, W = this.wheels, F = W.find(w => w.front); this.fl = (this.fl ?? 1) + clamp(clamp(((F.Fz || 0) / F.Fz0 - .12) / .4, 0, 1) - (this.fl ?? 1), -dt*14, dt*3); const cap = s.ev || !ratio ? 1 : Math.min(1, this.mass * 7.6 * W[1].r / (s.nm * (1 + .5*this.help) * Math.abs(ratio) * .92)); return this.help ? cap * (.25 + .75*this.fl) : 1; }
  gearbox(dt, v) {
    const s = this.s; if (this.shiftT > 0) this.shiftT -= dt; this.shiftHold -= dt; if (s.ev || this.gear < 1) { if (s.ev && this.gear >= 0) this.gear = this.dirn; return; }
    if (this.manual) return; const n = s.gears.length, W = this.wheels; let om = 0; for (const w of W) om += Math.abs(w.vf || v) / w.r; om /= W.length; const rr = g => om * s.gears[g-1] * s.final * 9.5493, thr = this.input.throttle, r = rr(this.gear);
    if (this.shiftHold > 0) return; const up = s.red * (thr > .85 ? .955 : .40 + .42 * thr), dn = s.red * (.17 + .30 * thr * thr);
    if (this.gear < n && Math.max(r, this.input.brake > .1 ? 0 : this.rpm * .985) > up && !(this.slip > .5 && this.gear < 2) && this.grounded) { this.gear++; this.shiftT = (s.shift || .2) * (1 - .55*this.help); this.shiftHold = .55 + (s.shift || .2); }
    else if (this.gear > 1 && r < dn && rr(this.gear-1) < s.red * .9) { this.gear--; this.shiftT = (s.shift || .2) * .8; this.shiftHold = .28; }
    else if (this.gear > 1 && thr > .93 && rr(this.gear-1) < s.red * .80) { this.gear--; this.shiftT = (s.shift || .2) * .7; this.shiftHold = .3; }
  }
  balance(dt, v) { // two-wheelers: a virtual rider keeps the balance and leans into corners
    if (this.fallen) return; const b = this.body, lat = this.help ? clamp(v * (this.refY*.75 + this.wy*.25) / G, -1.15, 1.15) : clamp(v * v * Math.tan(this.steer) / this.wb / G, -1, 1), want = this.grounded ? -Math.atan(lat) + (Math.abs(v) < 1.2 && this.parked ? .16 : 0) : 0;   // lean angle about forward axis
    const roll = Math.atan2(this.ry, this.uy), rr = this.wx*this.fx + this.wy*this.fy + this.wz*this.fz, I = this.mass * .32, k = 90, c = 17; this.lean = roll; const T = (-(roll + want) * k - rr * c) * I * dt; _tq.x = this.fx*T; _tq.y = this.fy*T; _tq.z = this.fz*T; b.applyTorqueImpulse(_tq, true);
    if (this.grounded < 2) { const ga = this.grounded ? 34 : 14, gd = this.grounded ? 9 : 5, pr = this.wx*this.rx + this.wy*this.ry + this.wz*this.rz, P = -(Math.asin(clamp(-this.fy, -1, 1)) * ga + pr * gd) * I * dt; _tq.x = this.rx*P; _tq.y = this.ry*P; _tq.z = this.rz*P; b.applyTorqueImpulse(_tq, true); }
  }
  dispose() { this.world.removeRigidBody(this.body); }
}
