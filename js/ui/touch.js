// Controls on the glass for phones and tablets: a stick under the left thumb, looking around under the right one, buttons that press the same keys as the keyboard.
import { t } from '../core/i18n.js';
import { clamp } from '../core/util.js';
const el = (cls, p, tag = 'div') => { const e = document.createElement(tag); if (cls) e.className = cls; p?.appendChild(e); return e; };
export const coarse = () => matchMedia('(hover:none) and (pointer:coarse)').matches;
// name, key it presses ('hit' = left mouse button, 'gas'/'brake'/'hand' = pedals), when it shows
const PADS = [['hit','hit','foot'], ['jump','Space','foot'], ['gas','gas','car'], ['brake','brake','car'], ['hand','hand','car'], ['exit','KeyF','car'], ['horn','KeyH','car'], ['radio','KeyR','car'], ['cam','KeyC','both'], ['pause','Escape','both']];
const R = 58; // px from the middle of the stick to full deflection
export class Touch {
  constructor(g) {
    this.g = g; this.I = g.input; this.I.tb = {}; this.on = false; this.mode = ''; const r = this.root = el(''), hud = document.getElementById('hud'); r.id = 'touch'; hud.before(r); this.base = el('tbase', r); this.knob = el('tknob', this.base); this.turn = el('', document.body); this.turn.id = 'turn'; this.turn.onclick = () => this.turn.classList.add('no'); this.pads = PADS.map(([n, k, when]) => { const b = el('tpad '+n+' for-'+when, r); this.pad(b, k); b.name = n; return b; });
    r.addEventListener('pointerdown', e => this.start(e)); r.addEventListener('pointermove', e => this.move(e)); for (const n of ['pointerup','pointercancel','lostpointercapture']) r.addEventListener(n, e => this.stop(e)); for (const n of ['touchstart','contextmenu']) r.addEventListener(n, e => e.preventDefault(), { passive:false });
    // whoever touches gets these controls, whoever clicks with a mouse gets the mouse back
    addEventListener('pointerdown', e => this.set(e.pointerType === 'touch'), true); hud.addEventListener('pointerdown', e => { const k = this.on && e.target.closest?.('[data-k]')?.dataset.k; if (k) this.I.tap(/^\d$/.test(k) ? 'Digit'+k : 'Key'+k); });
    document.getElementById('screen').addEventListener('click', () => { if (this.on && !document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI:'hide' })?.then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); }); if (coarse()) this.set(true);
  }
  set(on) { if (on === this.on) return; this.on = on; this.I.glass = on; this.I.drag = on; document.body.classList.toggle('touch', on); this.words(); if (!on) this.free(); }
  words() { for (const b of this.pads) b.textContent = t('tc_'+b.name); this.turn.textContent = t('turn'); el('', this.turn, 'small').textContent = t('turn2'); }
  pad(b, k) {
    const I = this.I, T = I.touch, go = v => { b.classList.toggle('on', !!v); if (k === 'hit') { I.mb[0] = v; if (v) I.mbHit[0] = 1; } else if (k === 'gas' || k === 'brake' || k === 'hand') T[k] = v; else if (v) { I.hit.add(k); I.down.add(k); } else { I.down.delete(k); I.up.add(k); } };
    b.addEventListener('pointerdown', e => { e.stopPropagation(); try { b.setPointerCapture(e.pointerId); } catch {} go(1); }); for (const n of ['pointerup','pointercancel','lostpointercapture']) b.addEventListener(n, e => { e.stopPropagation(); if (b.classList.contains('on')) go(0); }); b.addEventListener('pointermove', e => e.stopPropagation()); b.go = go;
  }
  start(e) { try { this.root.setPointerCapture(e.pointerId); } catch {} if (!this.stick && e.clientX < innerWidth*.44) { this.stick = { id:e.pointerId, x:clamp(e.clientX, R+8, innerWidth), y:clamp(e.clientY, R+8, innerHeight-R-8) }; this.base.style.transform = `translate(${this.stick.x}px,${this.stick.y}px)`; this.base.classList.add('on'); this.move(e); } else this.eye = { id:e.pointerId, x:e.clientX, y:e.clientY }; }
  move(e) {
    const s = this.stick, y = this.eye, I = this.I; if (s?.id === e.pointerId) { let dx = (e.clientX-s.x)/R, dy = (e.clientY-s.y)/R; const l = Math.hypot(dx, dy), k = l > 1 ? 1/l : 1; dx *= k; dy *= k; this.knob.style.transform = `translate(${dx*R}px,${dy*R}px)`; const d = Math.min(1, l), dead = d < .12 ? 0 : (d-.12)/.88/(d || 1); I.touch.x = dx*dead; I.touch.y = -dy*dead; I.tb.run = l > .97 ? 1 : 0; }
    else if (y?.id === e.pointerId) { I.mx += (e.clientX-y.x)*2.3; I.my += (e.clientY-y.y)*1.9; y.x = e.clientX; y.y = e.clientY; I.lastMove = performance.now(); }
  }
  stop(e) { if (this.stick?.id === e.pointerId) { this.stick = null; this.I.touch.x = this.I.touch.y = 0; this.I.tb.run = 0; this.base.classList.remove('on'); this.knob.style.transform = ''; } else if (this.eye?.id === e.pointerId) this.eye = null; }
  free() { if (this.stick) this.stop({ pointerId:this.stick.id }); this.eye = null; for (const b of this.pads) if (b.classList.contains('on')) b.go(0); }
  update() { if (!this.on) return; const g = this.g, m = g.state !== 'play' ? '' : g.player.car ? 'car' : 'foot'; if (m === this.mode) return; this.mode = m; this.free(); this.words(); this.root.className = m; }
}
