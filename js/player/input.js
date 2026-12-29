// Keyboard, mouse, gamepad and touch mapped to game actions.
import { clamp } from '../core/util.js';
export const DEFAULT_KEYS = { fwd:['KeyW','ArrowUp'], back:['KeyS','ArrowDown'], left:['KeyA','ArrowLeft'], right:['KeyD','ArrowRight'], run:['ShiftLeft','ShiftRight'], jump:['Space'], use:['KeyE'], enter:['KeyF','Enter'], cam:['KeyC'], lookBack:['KeyB'], horn:['KeyH'], lights:['KeyL'], radio:['KeyR'], phone:['KeyT','ArrowUp_'], map:['KeyM'], crouch:['ControlLeft'], cover:['KeyQ'], weapon:['Tab'], talk:['KeyG'], pause:['Escape','KeyP'], reset:['Backspace'], photo:['KeyV'], next:['KeyN'], hand:['Space'], act1:['Digit1'], act2:['Digit2'], act3:['Digit3'], act4:['Digit4'], act5:['Digit5'], act6:['Digit6'] };
export class Input {
  constructor(el) {
    this.el = el; this.keys = {}; this.map = structuredClone(DEFAULT_KEYS); this.down = new Set(); this.hit = new Set(); this.up = new Set(); this.mx = this.my = 0; this.wheel = 0; this.mb = [0,0,0]; this.mbHit = [0,0,0]; this.locked = false; this.enabled = true; this.pad = null; this.sens = 1; this.touch = { x:0, y:0, on:false }; this.text = false; this.device = 'kb'; this.padPrev = []; this.lastMove = 0;
    addEventListener('keydown', e => { if (this.text || e.ctrlKey && e.code !== 'ControlLeft' || e.metaKey) return; if (['Space','Tab','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Backspace'].includes(e.code)) e.preventDefault(); if (!this.down.has(e.code)) this.hit.add(e.code); this.down.add(e.code); this.device = 'kb'; });
    addEventListener('keyup', e => { this.down.delete(e.code); this.up.add(e.code); }); addEventListener('blur', () => this.down.clear());
    el.addEventListener('mousedown', e => { this.mb[e.button] = 1; this.mbHit[e.button] = 1; if (this.wantLock && !this.locked) this.lock(); }); addEventListener('mouseup', e => { this.mb[e.button] = 0; }); el.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => { if (this.locked || this.drag && (e.buttons & 3)) { this.mx += clamp(e.movementX, -180, 180); this.my += clamp(e.movementY, -180, 180); this.lastMove = performance.now(); } }); el.addEventListener('wheel', e => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive:false });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; this.onLock?.(this.locked); }); document.addEventListener('pointerlockerror', () => { this.drag = true; });
  }
  lock() { if (this.glass) return; try { const p = this.el.requestPointerLock({ unadjustedMovement:false }); p?.catch?.(() => { this.drag = true; }); } catch { this.drag = true; } }
  unlock() { try { document.exitPointerLock(); } catch {} }
  is(a) { return this.enabled && (this.map[a] || []).some(k => this.down.has(k)) || !!this.pb?.[a] || !!this.tb?.[a]; }
  /** a short press from code: a button on the glass, a hint that was tapped */
  tap(c) { this.hit.add(c); this.down.add(c); setTimeout(() => { this.down.delete(c); this.up.add(c); }, 110); }
  press(a) { return this.enabled && (this.map[a] || []).some(k => this.hit.has(k)) || !!this.ph?.[a]; }
  key(c) { return this.hit.has(c); }
  poll() { // gamepad: standard mapping
    const g = (navigator.getGamepads?.() || []).find(p => p && p.connected && p.axes.length >= 4); this.pb = {}; this.ph = {}; this.ax = [0,0,0,0]; this.trig = [0,0]; if (!g) return; const dz = v => Math.abs(v) < .14 ? 0 : (v - Math.sign(v)*.14)/.86, B = i => g.buttons[i]?.value || 0; this.ax = [dz(g.axes[0]), dz(g.axes[1]), dz(g.axes[2]), dz(g.axes[3])]; this.trig = [B(6), B(7)]; if (this.ax.some(v => v) || g.buttons.some(b => b.pressed)) this.device = 'pad';
    const M = { jump:0, enter:3, use:2, run:0, crouch:10, phone:12, map:8, pause:9, weapon:4, horn:10, hand:5, cam:13, radio:14, lights:15, talk:1, lookBack:11 }; for (const a in M) { const p = g.buttons[M[a]]?.pressed; if (p) this.pb[a] = 1; if (p && !this.padPrev[M[a]]) this.ph[a] = 1; } this.padPrev = g.buttons.map(b => b.pressed);
  }
  // movement vector (right, forward) and driving axes
  move() { let x = (this.is('right') ? 1 : 0) - (this.is('left') ? 1 : 0) + (this.ax?.[0] || 0) + this.touch.x, y = (this.is('fwd') ? 1 : 0) - (this.is('back') ? 1 : 0) - (this.ax?.[1] || 0) + this.touch.y; const l = Math.hypot(x, y); return l > 1 ? [x/l, y/l] : [x, y]; }
  drive() { const m = this.touch; return { fwd:clamp((this.is('fwd') ? 1 : 0) + (this.trig?.[1] || 0) + (m.gas || 0)), back:clamp((this.is('back') ? 1 : 0) + (this.trig?.[0] || 0) + (m.brake || 0)), steer:clamp((this.is('left') ? 1 : 0) - (this.is('right') ? 1 : 0) - (this.ax?.[0] || 0)*Math.abs(this.ax?.[0] || 0) - m.x, -1, 1), hand:this.is('hand') || m.hand ? 1 : 0, analog:!!(this.ax?.[0]) }; }
  look(dt) { let x = this.mx * .0022 * this.sens, y = this.my * .0020 * this.sens; if (this.ax) { x += this.ax[2]*Math.abs(this.ax[2])*3.4*dt; y += this.ax[3]*Math.abs(this.ax[3])*2.3*dt; if (this.ax[2] || this.ax[3]) this.lastMove = performance.now(); } this.mx = this.my = 0; return [x, y]; }
  end() { this.hit.clear(); this.up.clear(); this.mbHit = [0,0,0]; this.wheel = 0; }
}
