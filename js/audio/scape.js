// What the city sounds like around the player: the street by day and by night, full terraces, engines and horns of the traffic, the car radio, and passers-by who speak with the computer's own voice.
import { clamp, damp, dist2, smooth } from '../core/util.js';
import { lang, store, t } from '../core/i18n.js';
import { STATIONS } from '../../data/radio.js';
import { KIND } from './audio.js';
class Radio {
  constructor(g) { this.g = g; this.A = g.sound; this.k = store.get('radio', 0); this.id = 0; this.s = null; }
  get now() { return this.A.ctx.currentTime; }
  name(n) { return n.startsWith('dj_') ? 'dj_'+(lang() === 'en' ? 'en_' : 'he_')+n.slice(3) : n; }
  /** the next channel; after the last one the radio is off */
  turn() { this.stop(); this.k = this.k >= STATIONS.length-1 ? -1 : this.k+1; store.set('radio', this.k); if (this.k < 0) this.g.hud?.toast(t('radio_off'), 1600); else this.start(); }
  start(show = true) { if (this.k < 0 || this.s || !this.A.ready) return; const q = STATIONS[this.k]; q.i ??= 0; q.at ??= 6+Math.random()*40; q.left ??= this.now; this.play(q, q.at+this.now-q.left, show); }
  async play(q, at, show) {
    const id = ++this.id, A = this.A, n = this.name(q.list[q.i]), b = await A.get(n); if (id !== this.id) return; const go = f => { if (q.list.length) { q.i = (q.i+1)%q.list.length; this.play(q, f, true); } }; if (!b) { this.tries = (this.tries || 0)+1; if (this.tries < 4) go(0); return; } this.tries = 0; if (at > b.duration-2) { go(Math.max(0, Math.min(30, at-b.duration))); return; }
    const s = this.s = A.node(n, b, { bus:'music', loop:false }); s.start(this.now, at); q.t0 = this.now-at; s.onended = () => { s.disconnect(); s.g.disconnect(); if (id !== this.id) return; this.s = null; if (!n.startsWith('dj_')) A.buf[n] = null; go(0); }; if (show) { const e = A.idx[n], song = n.startsWith('dj_') ? '' : lang() === 'en' ? e.title : e.titleHe; this.g.hud?.toast('♪ '+(lang() === 'en' ? q.en : q.he)+(song ? ' – '+song : ''), 3200); }
  }
  stop() { const q = STATIONS[this.k]; this.id++; if (!this.s) return; q.at = this.now-q.t0; q.left = this.now; this.s.g.gain.setTargetAtTime(0, this.now, .05); this.s.stop(this.now+.3); this.s = null; }
}
export class Scape {
  constructor(g) { this.g = g; this.A = g.sound; this.radio = new Radio(g); this.v = []; this.t = 0; this.am = {}; g.on('enter', () => { this.wantRadio = g.time+1.1; }); g.on('exit', () => { this.wantRadio = 0; this.radio.stop(); }); }
  /** a passer-by says a line aloud, when the computer has a voice for the language; the bubble shows the text in any case */
  say(p, text) {
    const S = window.speechSynthesis; if (!S || !store.get('voices', true) || !(p.d2 < 15*15) || S.speaking || S.pending) return; const L = lang() === 'en' ? 'en' : 'he', V = S.getVoices().filter(v => v.lang.toLowerCase().replace('iw', 'he').startsWith(L)); if (!V.length) return; const f = V.filter(v => /female|carmit|hila|zira|samantha|jenny|aria/i.test(v.name)), m = V.filter(v => /asaf|avri|david|mark|guy|daniel/i.test(v.name)), W = p.sex === 'f' ? f : m;
    const u = new SpeechSynthesisUtterance(text), own = W.length > 0; u.voice = own ? W[p.id%W.length] : V[0]; u.lang = u.voice.lang; u.pitch = p.sex === 'f' ? (own ? 1 : 1.35)+p.r*.3 : (own ? .85 : .6)+p.r*.3; u.rate = 1.02+p.temper*.3; u.volume = clamp(this.A.vol.master*(1.05-Math.sqrt(p.d2)/16)); try { S.speak(u); } catch {}
  }
  /** the voice from the loudspeakers of a stage */
  announce(text, sex, near) { this.say({ d2:(1-near)**2*160, sex, id:sex === 'f' ? 4 : 7, r:.4, temper:.3 }, text); }
  hush() { try { window.speechSynthesis?.cancel(); } catch {} }
  update(dt) {
    const g = this.g, A = this.A; if (!A.ready || !(dt > 0)) return; const c = g.R.cam.position, car = g.player.car, h = g.sky.hours;
    if (this.wantRadio && g.time > this.wantRadio) { this.wantRadio = 0; if (car && !/bicycle|scooter|motorbike|policebike/.test(car.type)) this.radio.start(); }
    // street, night, terraces
    const day = smooth(5.2, 7.5, h)*(1-smooth(19.5, 22.5, h)), out = (car ? (/scooter|bike|bicycle/.test(car.type) ? .8 : .42) : 1)*(1-.86*(g.inside?.k || 0)); let caf = 0; if ((this.ct = (this.ct || 0)-dt) <= 0) { this.ct = .3; for (const p of g.people.near) if (p.state === 'sit') { const d = dist2(p.x, p.z, c.x, c.z); if (d < 900) caf += 1/(1+d*.05); } this.caf = clamp(caf*.24); }
    for (const [n, v] of [['amb_street_day', .5+1.3*day], ['amb_night', 1.5*(1-day)], ['amb_cafe', (this.caf || 0)*3.4], ['crowd_murmur_loop', (this.caf || 0)*1.1]]) { const q = this.am[n] ||= { h:A.loop(n, { vol:0, bus:'amb' }), v:0 }; q.v = damp(q.v, v*out, 1.6, dt); if (Math.abs(q.v-(q.set ?? -1)) > .008) { q.set = q.v; q.h.vol(q.v, .12); } }
    // the nearest running vehicles
    if ((this.t -= dt) <= 0) {
      this.t = .22; const L = []; for (const q of g.cars.active) if (q !== car && q.ai && q.v) { const d = dist2(q.x, q.z, c.x, c.z); if (d < 48*48) L.push([d, q]); } L.sort((a, b) => a[0]-b[0]); const near = new Set(L.slice(0, g.R.preset === 'low' ? 3 : 6).map(q => q[1]));
      this.v = this.v.filter(q => { if (near.has(q.c)) { near.delete(q.c); return true; } q.e?.stop(.3); q.r.stop(.3); return false; });
      for (const q of near) { const k = KIND(q.type), n = k === 'none' ? null : 'engine_'+(k === 'car' ? 'car_low' : k), o = { vol:0, x:q.x, y:q.y+.6, z:q.z, ref:3.5, roll:1.5 }; this.v.push({ c:q, k, e:n && A.loop(n, o), r:A.loop('road_loop', { ...o, ref:4.5 }), rpm:A.idx[n]?.rpm || 1500, a:0 }); }
      for (const [d, q] of L) if (q.blocked > 1.4+q.mood && d < 900 && (q.hornT || 0) < g.time && (!q.link || g.graph.light(q.link) === 0) && Math.random() < .3) { q.hornT = g.time+4+Math.random()*8; A.play(/bus|truck/.test(q.type) ? 'horn_4' : /scooter|motor/.test(q.type) ? 'horn_3' : q.id&1 ? 'horn_1' : 'horn_2', { x:q.x, y:q.y+.8, z:q.z, vol:.75, ref:9, rate:.94+q.id%7*.02 }); }
    }
    for (const q of this.v) { const s = Math.abs(q.c.v?.speed ?? q.c.speed ?? 0), a = clamp(((s-(q.s ?? s))/dt)*.22); q.s = s; q.a = damp(q.a, a, 4, dt); const x = q.c.x, y = q.c.y+.6, z = q.c.z; q.r.at(x, y, z); q.r.vol(clamp(s/17)*1.2*out); q.r.rate(.7+s/32); if (!q.e) continue; q.e.at(x, y, z); const el = q.k === 'electric', gear = s < 4.5 ? s/4.5 : s < 9 ? .45+(s-4.5)/4.5*.55 : .5+(s-9)/14*.5; q.e.vol((el ? .25+.4*clamp(s/8) : .75+.85*q.a)*out); q.e.rate(el ? .5+s/24 : (780+gear*2300*(.75+.25*q.a))/q.rpm*(q.k === 'diesel' ? .62 : 1)); }
  }
}
