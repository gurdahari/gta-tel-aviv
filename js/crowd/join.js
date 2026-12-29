// What the player does as one of the crowd: starts a chant, claps, jumps, holds up a light or a flag, or shouts against everybody. People close by join in or not; when enough of them do, the whole street follows.
import { THREE } from '../render/shared.js';
import { clamp, damp } from '../core/util.js';
import { lang } from '../core/i18n.js';
import { JOIN } from '../../data/rally.js';
import { MV } from './moves.js';
const fr = v => v-Math.floor(v), any = L => L[Math.floor(Math.random()*L.length)], ACTS = ['chant','clap','jump','light','flag','heckle'], CLIP = { chant:'chant_fist', clap:'clap_1', jump:'jump_chant', light:'phone_light', flag:'flag_big' }, SEED = .37, DS = -1;
export class Join {
  constructor(r) { this.r = r; this.g = r.g; this.fame = 0; this.temper = 0; this.k = null; this.t = 0; this.tip = 0; }
  /** the player stands in the crowd and has the hands free */
  get in() { const P = this.g.player, p = P.pos; return this.r.on && this.g.state === 'play' && !P.car && P.alive && !P.seq && !P.up && !P.hero.rag && this.r.crowd.inside(p.x, p.z, 4); }
  hint() { return this.in && (this.tip > 0 || this.g.touch?.on) ? JOIN.keys.map((q, i) => [String(i+1), q[lang() === 'en' ? 1 : 0]]) : null; }
  stop() { const a = this.g.player.hero.an; a.layer('join', null); if (this.k === 'flag') this.r.crowd.mine(false); if (this.lamp) this.lamp.visible = false; this.k = null; this.wave = null; }
  clear() { this.stop(); this.lamp?.removeFromParent(); this.lamp = null; this.tip = 0; this.seen = false; }
  // ------------------------------------------------------------------ the six keys
  do(k) {
    const g = this.g, C = this.r.crowd, hero = g.player.hero; this.tip = Math.max(this.tip, 6); if (this.k === k && (k === 'light' || k === 'flag')) { this.stop(); return; } if (g.time < (this.busy || 0)) return; this.stop(); this.busy = g.time+.5;
    if (k === 'heckle') { this.heckle(); return; } if (k === 'jump' && g.player.speed < .5) hero.an.play(CLIP.jump, { fade:.12, restart:true }); else hero.an.layer('join', CLIP[k], { mask:'upper', once:false, restart:true, fade:.18 }); this.k = k; this.t = 0; this.end = k === 'light' || k === 'flag' ? 1e9 : k === 'chant' ? 5.2 : 3.4; this.name = null; if (k === 'flag') { C.mine(true); g.sound.play('whoosh_1', { vol:.3 }); }
    if (k === 'chant') { const L = this.r.R.chants.filter(n => n !== 'chant_oh' && n !== this.last); this.name = this.last = any(L); this.shout(this.r.R.words[this.name], 2600); }
    // who joins: more people when nobody is speaking, and more for somebody who has started something before
    const busy = this.r.act === 'answer' || this.r.act === 'line'; if (k === 'chant' && busy && this.r.presence > .5) { this.shush(); return; } const p0 = { chant:.42, clap:.55, jump:.40, light:.30, flag:0 }[k]+this.fame*.35; this.wave = { k, got:0, need:7, p:p0, at:g.time+.55, n:0 };
  }
  shout(text, ms) { const P = this.g.player; this.g.bubbles.say(P, text, ms, 'me'); this.g.scape?.say({ d2:0, sex:'m', id:3, r:.3, temper:.6 }, text); }
  /** the full persons around the player, nearest first */
  near() { const p = this.g.player.pos; return this.r.crowd.full.filter(q => !q.gone && q.state === 'crowd').sort((a, b) => a.d2-b.d2 || Math.hypot(a.x-p.x, a.z-p.z)-Math.hypot(b.x-p.x, b.z-p.z)); }
  /** talking while somebody speaks on the stage */
  shush() { const L = this.near(); L.slice(0, 5).forEach((q, i) => { this.look(q, 3); if (i < 2) this.g.after(.5+i*.9, () => { if (!q.gone) q.speak(any(JOIN.shush)); }); }); this.fame = Math.max(0, this.fame-.05); }
  look(q, s) { const T = this.g.people.time, p = this.g.player.pos; q.gz = { x:p.x, z:p.z, y:p.y+1.6, t:T+s }; q.mood = 1; }
  heckle() {
    const g = this.g, T = g.people.time, L = this.near(); this.k = null; this.temper = Math.min(1, this.temper+.24); this.fame = Math.max(0, this.fame-.12); this.shout(any(JOIN.heckle), 3200); g.player.hero.an.play('point', { fade:.12, next:'loco', restart:true }); if (!L.length) return; const M = MV.arms; L.forEach((q, i) => { if (i < 12) { this.look(q, 5); if (q.crole < .5 && i > 2 && Math.random() < .5) q.join = { m:Math.random() < .4 ? MV.film : M, t:T+5 }; } }); L.slice(0, 3).forEach((q, i) => g.after(.9+i*1.3, () => { if (!q.gone && q.state === 'crowd') q.speak(any(this.temper > .6 ? JOIN.angry : JOIN.answer)); }));
    if (this.temper > .7) { const q = L.find(q => q.sex === 'm' && q.crole < .5 && q.temper+q.courage > .8); if (q) { this.temper = .35; g.after(2.2, () => { if (!q.gone && q.state === 'crowd' && this.g.player.alive) g.people.fight(q); }); } }
  }
  // ------------------------------------------------------------------ one frame
  update(dt) {
    const g = this.g, R = this.r, C = R.crowd, P = g.player, I = g.input; this.temper = Math.max(0, this.temper-dt*.02); this.tip = Math.max(0, this.tip-dt); if (!this.in) { if (this.k) this.stop(); this.wave = null; return; } if (!this.seen) { this.seen = true; this.tip = 16; }
    ACTS.forEach((k, i) => { if (I.press('act'+(i+1))) this.do(k); }); const k = this.k; if (!k) return; this.t += dt; const an = P.hero.an, l = an.layers.find(q => q.slot === 'join'); if (this.t > this.end) { this.stop(); if (an.mode === 'clip' && an.clip.name === CLIP.jump) an.loco(.25); return; }
    // on the beat of the crowd, and the flag in the hands that swing it
    const m = MV[k === 'light' ? 'light' : k], c = l || an.mode === 'clip' && an.clip.name === CLIP[k] ? fr(C.cyc(m, SEED, DS)) : 0; if (l && l.to) l.t = c*l.c.dur-dt; else if (k === 'jump' && an.mode === 'clip') { an.t = c*an.clip.dur-dt; if (P.speed > .6) { an.loco(.2); an.layer('join', 'chant_fist', { mask:'upper', once:false }); } }
    if (k === 'flag') C.wield(P.hero.x, P.hero.y, P.hero.z, P.hero.yaw); if (k === 'light') this.shine(P.hero, c); if (this.wave) this.spread(dt);
  }
  /** one after the other the people around do the same; from a certain number on the street takes it over */
  spread() {
    const w = this.wave, g = this.g, T = g.people.time, R = this.r; if (g.time < w.at) return; w.at = g.time+.16+Math.random()*.2; w.n++; const L = this.near().filter(q => !q.join || q.join.t < T); if (w.n < 16 && L.length) { const q = L[Math.min(L.length-1, Math.floor(Math.random()*Math.min(L.length, 4+w.n)))]; if (Math.random() < w.p+w.got*.03) { q.join = { m:MV[w.k], t:T+(w.k === 'light' ? 9 : 4.5) }; w.got++; if (w.k === 'chant' && w.got%3 === 1) q.speak(this.r.R.words[this.name], 1900); } } if (w.k === 'flag') { this.wave = null; return; }
    if (w.got >= w.need && R.raise(w.k, this.name)) { this.wave = null; this.fame = Math.min(1, this.fame+.18); g.hud.toast(any(w.k === 'light' ? JOIN.lights : JOIN.all).replace('{n}', R.crowd.n.toLocaleString('he-IL')), 4200, 'good'); g.emit('leadcrowd', { k:w.k, n:R.crowd.n }); return; } if (w.n >= 16 || !this.k) { this.wave = null; g.hud.toast(w.got < 2 ? any(JOIN.none) : JOIN.some.replace('{n}', w.got), 3400); }
  }
  /** the lamp of the phone */
  shine(h, c) {
    if (!this.lamp) { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), q = x.createRadialGradient(32, 32, 1, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.12, 'rgba(235,242,255,.85)'); q.addColorStop(.35, 'rgba(190,210,255,.18)'); q.addColorStop(1, 'rgba(150,180,255,0)'); x.fillStyle = q; x.fillRect(0, 0, 64, 64); this.lamp = new THREE.Mesh(new THREE.PlaneGeometry(.8, .8), new THREE.MeshBasicMaterial({ map:new THREE.CanvasTexture(cv), transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, color:new THREE.Color(1.6, 1.65, 1.8) })); this.lamp.renderOrder = 6; this.g.R.scene.add(this.lamp); this.hand = this.r.crowd.ban.hand('phone_light'); }
    const H = this.hand, f = c*H.length, i = f|0, a = H[i%H.length], b = H[(i+1)%H.length], s = Math.sin(h.yaw), o = Math.cos(h.yaw), X = a.x+(b.x-a.x)*(f-i), Y = a.y+(b.y-a.y)*(f-i), Z = a.z+(b.z-a.z)*(f-i), L = this.lamp; this.lv = damp(this.lv || 0, 1, 4, .03); L.visible = true; L.position.set(h.x+X*o+Z*s, h.y+Y+.06, h.z+Z*o-X*s); L.quaternion.copy(this.g.R.cam.quaternion); L.scale.setScalar(.6+.4*clamp(this.lv));
  }
}
