// What stands around a rally: police barriers and patrol cars where the streets are closed, officers, an ambulance, people who sell corn, flags and cold drinks, and news crews.
import { THREE, Geo, std } from '../render/shared.js';
import { hash, dist2, dampAngle } from '../core/util.js';
import { BRK } from '../fx/breakables.js';
import { Car } from '../actors/cars.js';
import { PropGeo } from '../actors/bodies.js';
import { PLACE, SELL, LIVE, COPS } from '../../data/rally.js';
import { CHANNELS } from '../../data/press.js';
const PL = 9, ME = 26, STEEL = [.60,.62,.64], DARK = [.05,.05,.055], WHITE = [.93,.93,.91], BLUE = [.05,.14,.42], YEL = [.93,.74,.12], RED = [.72,.08,.07];
BRK.barrier = [2.4, 42, 'barrier_hit']; BRK.stand = [3.2, 70, 'crash_light', 'splinter'];
const TXT = { police:['#0e2f86','#ffffff','משטרה'], stop:['#ffffff','#c8202c','הרחוב סגור'], corn:['#ffcf2e','#1b1b1b','תירס חם'], flags:['#1447b8','#ffffff','דגלים'], drinks:['#e8f4fb','#0f4f8c','שתייה קרה'], live:['#c01822','#ffffff','שידור חי'] }, TN = Object.keys(TXT);
/** all printed boards in one picture, one line each */
const boards = () => { const c = document.createElement('canvas'), W = 512, H = 96; c.width = W; c.height = H*TN.length; const x = c.getContext('2d'); TN.forEach((k, i) => { const [bg, fg, t] = TXT[k]; x.fillStyle = bg; x.fillRect(0, i*H, W, H); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'rtl'; x.font = `800 ${H*.66}px Heebo`; x.fillText(t, W/2, (i+.54)*H, W*.92); }); const T = new THREE.CanvasTexture(c); T.colorSpace = THREE.SRGBColorSpace; T.anisotropy = 8; return T; };
/** a board with writing on both sides, centred at x, y, z, facing +z and -z */
const board = (g, k, x, y, z, w, h, d = .012) => { const i = TN.indexOf(k), v1 = 1-i/TN.length, v0 = 1-(i+1)/TN.length, X = w/2, Y = h/2; g.quad([x-X,y-Y,z+d], [x+X,y-Y,z+d], [x+X,y+Y,z+d], [x-X,y+Y,z+d], [1,1,1], 0, [0,v0,1,v1]); g.quad([x+X,y-Y,z-d], [x-X,y-Y,z-d], [x-X,y+Y,z-d], [x+X,y+Y,z-d], [1,1,1], 0, [0,v0,1,v1]); };
const MAKE = {
  /** steel crowd barrier with the board of the police */
  barrier:[(g, q) => { const n = q ? 6 : 3, r = .018; for (const y of [.17, 1.07]) g.bar([-1.12,y,0], [1.12,y,0], r, STEEL, ME, n); for (const s of [-1, 1]) { g.bar([s*1.12,.17,0], [s*1.12,1.07,0], r, STEEL, ME, n); g.bar([s*.82,.02,-.30], [s*.82,.02,.30], r, STEEL, ME, n); g.bar([s*.82,.02,0], [s*.82,.17,0], r, STEEL, ME, n); } const k = q ? 13 : 5; for (let i = 1; i < k; i++) { const x = -1.12+2.24*i/k; g.bar([x,.17,0], [x,1.07,0], .0075, STEEL, ME, 3); } }, b => board(b, 'police', 0, .66, 0, 1.25, .30, .02), [1.15,.55,.07], 'barrier'],
  /** cart with a big steaming pot */
  corn:[(g, q) => { const n = q ? 18 : 8; g.box(0, .42, 0, 1.25, .46, .72, [.80,.12,.09], PL); g.box(0, .88, 0, 1.35, .03, .82, STEEL, ME); for (const s of [-1, 1]) { g.cyl(s*.68, .30, .0, .001, .30, .02, 4, DARK, PL); g.bar([s*.68,.30,-.02], [s*.70,.30,.02], .30, DARK, PL, n); g.bar([s*.55,0,-.30], [s*.55,.42,-.30], .02, STEEL, ME, 5); } g.cyl(-.22, .91, 0, .27, .27, .34, n, STEEL, ME); g.cyl(-.22, 1.245, 0, .25, .25, .004, n, [.78,.62,.20], PL); if (q) for (let i = 0; i < 9; i++) { const a = i*2.4, r = .05+(i%4)*.055; g.bar([-.22+Math.cos(a)*r-.07,1.25+(i%3)*.012,Math.sin(a)*r], [-.22+Math.cos(a)*r+.08,1.27,Math.sin(a)*r+.03], .024, YEL, PL, 6); } g.box(.38, .91, .05, .34, .16, .40, WHITE, PL); for (let i = 0; i < (q ? 5 : 2); i++) g.cyl(.26+i*.07, 1.07, -.1+((i*7)%3)*.07, .022, .022, .10, 6, [.85,.2,.12], PL); for (const s of [-1, 1]) g.bar([s*.60,.88,-.34], [s*.60,2.05,-.34], .016, STEEL, ME, 5); g.box(0, 2.02, -.05, 1.5, .04, 1.05, [.86,.16,.10], PL); }, b => { board(b, 'corn', 0, 1.80, -.34, 1.15, .28); board(b, 'corn', 0, .65, .365, 1.0, .26, .006); }, [.70,.60,.45], 'stand'],
  /** a bin full of flags on poles and a folding table with small ones */
  flags:[(g, q) => { const n = q ? 12 : 6; g.cyl(.55, 0, .05, .20, .25, .58, n, [.12,.12,.13], PL); for (let i = 0; i < (q ? 11 : 6); i++) { const a = i*2.399, l = .16+(i%3)*.05, x = .55+Math.cos(a)*.12, z = .05+Math.sin(a)*.12, X = x+Math.cos(a)*l*1.6, Z = z+Math.sin(a)*l*1.6, h = 1.75+(i%4)*.12; g.bar([x,.35,z], [X,h,Z], .011, [.74,.66,.50], PL, 4); const c = i%5 === 4 ? BLUE : WHITE; g.quad([X,h-.62,Z], [X+Math.cos(a+1.2)*.16,h-.68,Z+Math.sin(a+1.2)*.16], [X+Math.cos(a+1.2)*.10,h-.06,Z+Math.sin(a+1.2)*.10], [X,h-.02,Z], c, PL); g.quad([X+Math.cos(a+1.2)*.16,h-.68,Z+Math.sin(a+1.2)*.16], [X,h-.62,Z], [X,h-.02,Z], [X+Math.cos(a+1.2)*.10,h-.06,Z+Math.sin(a+1.2)*.10], c, PL); if (c === WHITE) for (const y of [.12, .48]) g.quad([X+.003,h-y-.06,Z+.003], [X+Math.cos(a+1.2)*.13+.003,h-y-.09,Z+Math.sin(a+1.2)*.13+.003], [X+Math.cos(a+1.2)*.13+.003,h-y-.03,Z+Math.sin(a+1.2)*.13+.003], [X+.003,h-y,Z+.003], BLUE, PL); } g.box(-.30, .70, 0, 1.05, .03, .60, WHITE, PL); for (const s of [-1, 1]) for (const t of [-1, 1]) g.bar([-.30+s*.46,0,t*.25], [-.30+s*.46,.70,t*.25], .014, STEEL, ME, 4); for (let i = 0; i < 4; i++) g.box(-.68+i*.25, .73, 0, .20, .05+i%2*.03, .34, i%2 ? WHITE : BLUE, PL); }, b => board(b, 'flags', -.30, .52, .31, .95, .26, .006), [.80,.60,.35], 'stand'],
  /** cool boxes with bottles on ice */
  drinks:[(g, q) => { for (const s of [-1, 1]) { g.box(s*.40, 0, 0, .70, .40, .44, s > 0 ? [.10,.28,.62] : [.74,.10,.08], PL); g.box(s*.40, .40, 0, .66, .02, .40, [.90,.94,.97], PL); for (let i = 0; i < (q ? 9 : 4); i++) g.cyl(s*.40-.24+(i%5)*.12, .38, -.10+(i/5|0)*.18, .032, .030, .19, q ? 8 : 5, [[.85,.93,.97],[.16,.09,.05],[.90,.50,.08],[.20,.46,.16]][i%4], PL); } g.bar([-.86,0,-.1], [-.86,1.35,-.1], .014, STEEL, ME, 5); }, b => board(b, 'drinks', -.50, 1.28, -.1, .80, .26), [.80,.35,.30], 'stand'],
};
export class Edge {
  constructor(g) { this.g = g; this.K = {}; this.P = []; this.cars = []; this.t = 0; }
  // ------------------------------------------------------------------ places
  /** where open streets meet the closed one: { x, z, yaw (looking out), w, big } */
  gates(shut) {
    const G = this.g.graph, L = [], In = (x, z) => x > PLACE.x0-3 && x < PLACE.x1+26 && z > PLACE.z0-5 && z < PLACE.z1+5, add = (l, out) => { if (shut.has(l) || l.low || l.cls === 'motorway' || l.len < 7) return; let s = out ? 2 : l.len-2; const d = out ? 1.5 : -1.5; let p = G.at(l, s, l.mid); for (let i = 0; i < 24 && In(p.x, p.z); i++) { s += d; if (s < 2 || s > l.len-2) return; p = G.at(l, s, l.mid); } if (Math.abs(p.y-this.g.city.T(p.x, p.z)) > .5) return; const yaw = Math.atan2(p.dx, p.dz)+(out ? 0 : Math.PI); if (L.some(q => dist2(q.x, q.z, p.x, p.z) < 16)) return; L.push({ x:p.x, z:p.z, yaw, w:l.w || 6, big:/primary|secondary|tertiary/.test(l.cls) }); };
    for (const l of G.links) if (!shut.has(l) && l.next.some(n => shut.has(n))) add(l, false); for (const c of shut) for (const n of c.next) add(n, true); return L;
  }
  /** free pavement for stands and crews; crowd = the raster of the crowd engine */
  spots(crowd) {
    const L = [], S = PLACE.stage, free = (x, z, hx, hz) => { for (let a = -hx; a <= hx; a += .5) for (let b = -hz; b <= hz; b += .5) if (!crowd.free(x+a, z+b)) return false; return true; };
    const put = (kind, x0, hx, hz, zs) => { for (const dx of [0,2,-2,4,-4,6,-6,9,-9,12,-12,16,-16]) for (const z of zs) { const x = x0+dx; if (!free(x, z, hx, hz) || L.some(q => dist2(q.x, q.z, x, z) < 36)) continue; const near = z > (PLACE.z0+PLACE.z1)/2; L.push({ kind, x, z, yaw:near ? Math.PI : 0, n:L.length }); return; } }, N = [-86,-87,-85,-84,-88,-83], So = [-43,-42,-44,-45,-46,-41];
    put('press', S.x-46, 1.6, 1.6, So); put('corn', S.x-88, 1.2, 1.1, So); put('flags', S.x-104, 1.2, 1, N); put('drinks', S.x-140, 1.2, .8, So); put('corn', S.x-196, 1.2, 1.1, N); put('flags', S.x-236, 1.2, 1, So); put('press', S.x-262, 1.6, 1.6, N); put('drinks', S.x-300, 1.2, .8, N); put('corn', S.x-390, 1.2, 1.1, So); put('flags', S.x-520, 1.2, 1, So); put('drinks', S.x-600, 1.2, .8, So); return L;
  }
  // ------------------------------------------------------------------ building up
  field(kind, items) { const g = this.g, [make, sign, h, brk] = MAKE[kind], lv = [[46, 1], [230, 0]].map(([far, q]) => { const a = new Geo(), b = new Geo(); make(a, q); sign(b, q); return { far, parts:[{ geo:a.build(), mat:g.props.mat, cast:q > 0 }, { geo:b.build(), mat:this.sm ||= std({ map:boards(), roughness:.6 }, { key:'evboard' }), cast:false }] }; }), K = g.fields.add('ev_'+kind, items, lv, { rad:2, top:1.4 }), E = items.map((t, i) => g.phys.prop('box', [t.x, t.y+h[1], t.z, ...h], t.yaw, { K, i, brk })); this.K[kind] = { K, E, n:items.length }; }
  build(shut, spots) {
    const g = this.g, T = (x, z) => g.phys.floor(x, z, g.city.T(x, z)+1.2, 2) ?? g.city.T(x, z)+.02; this.G = this.gates(shut); this.S = spots;
    if (!Object.keys(this.K).length) { // the first time: everything is made once and only hidden afterwards
      const B = []; for (const q of this.G) { const n = Math.max(1, Math.round((q.w+.6)/3.35)), c = Math.cos(q.yaw), s = Math.sin(q.yaw); for (let i = 0; i < n; i++) { const o = (i-(n-1)/2)*3.3, x = q.x+c*o, z = q.z-s*o, j = hash(B.length, 7)-.5; B.push({ x, z, y:T(x, z), yaw:q.yaw+j*.16 }); } } if (B.length) this.field('barrier', B); for (const k of ['corn','flags','drinks']) { const L = spots.filter(q => q.kind === k).map(q => ({ x:q.x, z:q.z, y:T(q.x, q.z), yaw:q.yaw })); if (L.length) this.field(k, L); } this.gear();
    } else for (const k in this.K) { const { K, E } = this.K[k]; E.forEach((e, i) => { g.fields.hide(K, i, 0); e.off = false; const c = g.phys.scells.get(Math.floor(e.a[0]/64)*4096+Math.floor(e.a[2]/64)); if (c?.on && !e.col) g.phys.make(e); }); }
    this.vehicles(); this.posts(); this.on = true;
  }
  clear() {
    if (!this.on) return; this.on = false; const g = this.g, C = g.cars; for (const k in this.K) { const { K, E } = this.K[k]; E.forEach((e, i) => { g.fields.hide(K, i); g.phys.drop(e); }); } for (const c of this.cars) { if (c === g.player.car || c.moved) { c.siren = 0; continue; } if (c.v) C.sleep(c); c.gone = true; const i = C.loose.indexOf(c); if (i >= 0) C.loose.splice(i, 1); } this.cars = []; for (const q of this.P) for (const p of q.on || []) if (!p.gone) g.people.remove(p); this.P = [];
  }
  /** patrol cars across the bigger streets, an ambulance, police motorbikes, vans of the news channels */
  vehicles() {
    const g = this.g, C = g.cars, L = this.G.filter(q => q.big).sort((a, b) => b.w-a.w), put = (type, x, z, yaw, o = {}) => { if (!g.look.has(type)) return; const c = new Car(type, { x, z, yaw, c1:[.94,.94,.94], dirt:.06, ...o }); C.ground(c); C.loose.push(c); this.cars.push(c); return c; };
    const at = (q, f, r) => [q.x+Math.sin(q.yaw)*f+Math.cos(q.yaw)*r, q.z+Math.cos(q.yaw)*f-Math.sin(q.yaw)*r]; L.slice(0, 7).forEach((q, i) => { const [x, z] = at(q, 5.2, (i&1 ? .8 : -.8)); put('police', x, z, q.yaw+Math.PI/2+(hash(i, 3)-.5)*.5, { siren:1, siren0:i }); }); if (L[0]) { const [x, z] = at(L[0], 11.5, 2.2); put('ambulance', x, z, L[0].yaw+.12, { siren:1 }); } if (L[1]) for (const k of [0, 1]) { const [x, z] = at(L[1], 9.5, -1.6+k*1.3); put('policebike', x, z, L[1].yaw+.4); } if (L[2]) { const [x, z] = at(L[2], 13.5, -.4); put('watercannon', x, z, L[2].yaw+Math.PI, {}); }
  }
  // ------------------------------------------------------------------ people
  posts() {
    const G = this.G, P = this.P = []; G.forEach((q, i) => { const c = Math.cos(q.yaw), s = Math.sin(q.yaw), r = q.w/2+.2; for (const k of q.big ? [-1, 1] : [1]) P.push({ kind:'cop', x:q.x+c*r*k*.62-s*1.2, z:q.z-s*r*k*.62-c*1.2, yaw:q.yaw+k*.18, i:P.length }); });
    for (const q of this.S) { const c = Math.cos(q.yaw), s = Math.sin(q.yaw), W = (a, b) => [q.x+a*c+b*s, q.z-a*s+b*c]; if (q.kind === 'press') { const ch = CHANNELS[P.length&1], [rx, rz] = W(-.2, .9), [cx, cz] = W(.1, -1.15), yw = Math.atan2(cx-rx, cz-rz); P.push({ kind:'reporter', ch, x:rx, z:rz, yaw:yw, i:P.length }, { kind:'camera', ch, x:cx, z:cz, yaw:yw+Math.PI, i:P.length+1 }); } else { const [x, z] = W(0, q.kind === 'corn' ? -.78 : -.72); P.push({ kind:q.kind, x, z, yaw:q.yaw, i:P.length }); } }
  }
  /** microphone cube and shoulder camera */
  gear() {
    const B = this.g.bodies; if (B.props.mic) return; let p = new PropGeo(); p.tube([0,0,0], [0,.17,0], .014, .017, DARK, 0, 8); p.dome(0, .20, 0, .031, .036, .031, 0, 3.14, [.06,.06,.065], 0, 10, 6); p.box(0, .125, 0, .062, .062, .062, [1,1,1], 1); B.prop('mic', p, false);
    p = new PropGeo(); p.box(0, 0, .02, .13, .19, .44, DARK, 0); p.tube([0,.02,.24], [0,.02,.42], .058, .066, [.03,.03,.034], 0, 12); p.tube([0,.02,.42], [0,.02,.425], .060, .060, [.10,.12,.18], 3, 12); p.box(0, .15, -.02, .05, .05, .24, [.08,.08,.085], 0); p.box(0, .205, .15, .16, .085, .03, [.95,.95,.90], 0); p.tube([.07,.10,.10], [.13,.11,.10], .012, .02, [.06,.06,.065], 0, 6); B.prop('tvcam', p, false);
  }
  spawn(q) {
    const g = this.g, P = g.people, B = g.bodies, A = B.ready, by = f => { const L = A.filter(f); return L.length ? L[q.i%L.length] : null; }; let av, clip = 'idle_neutral_1', wear = [], tint = null; if (q.kind === 'cop') { av = ['police_male_01','police_female_01','police_male_07'].map(i => B.av[i]).filter(a => a?.slots)[q.i%3] || by(a => /police/.test(a.id)); clip = ['idle_neutral_1','arms_crossed','idle_neutral_2','idle_look_around'][q.i%4]; }
    else if (q.kind === 'reporter') { av = by(a => /^business/.test(a.id)); clip = 'megaphone'; wear = [['mic','handR',null,this.rgb(q.ch.colors[0])]]; } else if (q.kind === 'camera') { av = by(a => a.sex === 'm' && a.tintable && !/police|medical|business/.test(a.id)); clip = 'film'; wear = [['tvcam','head',[.17,-.02,.06]]]; tint = [.03,.03,.035,1]; } else { av = by(a => a.tintable && !/police|medical|business/.test(a.id)); clip = 'idle_neutral_1'; }
    if (!av) return false; const p = P.add(av, { state:'sit' }); p.x = q.x; p.z = q.z; p.y = g.phys.floor(q.x, q.z, g.city.T(q.x, q.z)+1.2, 2) ?? g.city.T(q.x, q.z); p.yaw = q.yaw; p.keep = true; p.wear = wear; if (tint) p.k = { ...p.k, tint }; p.act(P.lib.get(clip, av.sex) ? clip : 'idle_neutral_1'); p.job = q.kind; p.next = P.time+1+hash(q.i, 4)*5; p.brain = (p, dt) => this.mind(p, q, dt); q.on = [p]; return true;
  }
  rgb(h) { return [1,3,5].map(i => (parseInt(h.slice(i, i+2), 16)/255)**2.2); }
  mind(p, q, dt) {
    const P = this.g.people, me = this.g.player.pos; p.v = 0; if (p.state !== 'sit') { p.brain = null; p.keep = false; p.wear = p.wear.filter(w => w[1] !== 'handR'); return; } const near = p.d2 < 20 && !this.g.player.car; if (q.kind !== 'camera' && q.kind !== 'reporter') { p.yaw = dampAngle(p.yaw, near ? Math.atan2(me.x-p.x, me.z-p.z) : q.yaw, 2.2, dt); if (near) p.lookAt(me.x, me.y+1.6, me.z, 1); }
    if (P.time > p.next && p.say < P.time) { const L = q.kind === 'cop' ? (near ? COPS : null) : q.kind === 'reporter' ? (p.d2 < 160 ? LIVE : null) : p.d2 < 150 ? SELL[q.kind] : null; p.next = P.time+(q.kind === 'cop' ? 9 : 4.5)+Math.random()*6; if (L) { let i; do i = Math.floor(Math.random()*L.length); while (i === q.li && L.length > 1); q.li = i; p.speak(L[i]); } }
  }
  update(dt) {
    if (!this.on || !(dt > 0)) return; const g = this.g, me = g.started ? g.player.pos : g.R.cam.position; if ((this.t -= dt) < 0) { this.t = .5; for (const q of this.P) { const d = dist2(q.x, q.z, me.x, me.z); if (q.on) { if (q.on[0].gone) q.on = null, q.off = g.time+60; else if (d > 150*150 && q.on[0].state === 'sit') { for (const p of q.on) g.people.remove(p); q.on = null; } } else if (d < 125*125 && !(q.off > g.time) && g.people.ok) this.spawn(q); } }
    // steam over the corn
    if (Math.random() < dt*9) for (const q of this.S) if (q.kind === 'corn' && dist2(q.x, q.z, me.x, me.z) < 40*40) { const c = Math.cos(q.yaw), s = Math.sin(q.yaw); g.particles?.emit('mist', q.x-.22*c, g.city.T(q.x, q.z)+1.45, q.z+.22*s, 1, [0, .7, 0], .25, { o:.5 }); }
  }
}
