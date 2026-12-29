// Heads-up display: minimap, street plate, speed, prompts, messages, objective, money and police attention.
import { t, lang } from '../core/i18n.js';
import { clamp, wrap, lerp } from '../core/util.js';
const el = (cls, parent, tag = 'div') => { const e = document.createElement(tag); if (cls) e.className = cls; parent?.appendChild(e); return e; };
export { el };
export class Hud {
  constructor(g) {
    this.g = g; const h = this.root = document.getElementById('hud'); h.innerHTML = ''; h.hidden = false; h.dir = 'ltr';
    const mb = this.mb = el('mm', h); this.mc = el('', mb, 'canvas'); this.mc.width = 420; this.mc.height = 300; this.cx = this.mc.getContext('2d'); this.plate = el('plate', h); this.pHe = el('he', this.plate); this.pEn = el('en', this.plate); this.pHe.dir = 'rtl';
    const sp = this.sp = el('speed', h); this.sc = el('', sp, 'canvas'); this.sc.width = 300; this.sc.height = 300; this.sx = this.sc.getContext('2d'); this.sv = el('v', sp); this.su = el('u', sp); this.gr = el('g', sp);
    const tr = this.tr = el('top', h); this.clock = el('clock', tr); this.money = el('money', tr); this.heat = el('heat', tr); for (let i = 0; i < 5; i++) el('', this.heat, 'i');
    this.prompt = el('prompt', h); this.prompt.dir = 'auto'; this.toastBox = el('toasts', h); this.goal = el('goal', h); this.goal.dir = 'auto'; this.sub = el('sub', h); this.sub.dir = 'auto'; this.big = el('big', h); this.big.dir = 'auto'; this.cross = el('cross', h); this.last = 0; this.blips = []; this.zoom = 1; this.shown = {};
  }
  show(on) { this.root.classList.toggle('off', !on); }
  set(e, v) { if (this.shown[e] !== v) { this.shown[e] = v; this[e].textContent = v; } }
  toast(text, ms = 3600, cls = '') { const e = el('toast ' + cls, this.toastBox); e.dir = 'auto'; e.textContent = text; while (this.toastBox.children.length > 4) this.toastBox.firstChild.remove(); setTimeout(() => e.classList.add('go'), ms); setTimeout(() => e.remove(), ms + 500); }
  hint(html) { const key = html ? html.join('|') : ''; if (this.ph === key) return; this.ph = key; this.prompt.innerHTML = ''; if (!html) { this.prompt.classList.remove('on'); return; } for (const [k, text] of html) { const s = el('', this.prompt, 'span'); if (/^[0-9A-Z]$/.test(k)) s.dataset.k = k; if (k) el('', s, 'b').textContent = k; el('', s, 'em').textContent = text; } this.prompt.classList.add('on'); }
  objective(text) { this.goal.textContent = text || ''; this.goal.classList.toggle('on', !!text); }
  subtitle(who, text, ms) { this.sub.innerHTML = ''; clearTimeout(this.st); if (!text) { this.sub.classList.remove('on'); return; } if (who) el('', this.sub, 'b').textContent = who + ': '; el('', this.sub, 'span').textContent = text; this.sub.classList.add('on'); if (ms) this.st = setTimeout(() => this.sub.classList.remove('on'), ms); }
  title(text, small, ms = 3200) { this.big.innerHTML = ''; el('a', this.big).textContent = text; if (small) el('b', this.big).textContent = small; this.big.classList.add('on'); clearTimeout(this.bt); this.bt = setTimeout(() => this.big.classList.remove('on'), ms); }
  update(dt) {
    const g = this.g, p = g.player, car = p.car, v = car?.v; this.last += dt; if (this.last < 1/32) return; this.last = 0;
    this.sp.classList.toggle('on', !!v); if (v) this.speed(v, car); const H = Math.floor(g.sky.hours), M = Math.floor(g.sky.hours%1*60); this.set('clock', String(H).padStart(2, '0') + ':' + String(M).padStart(2, '0')); if (p.money !== undefined) this.set('money', '₪' + Math.round(p.money).toLocaleString('en-US')); const heat = Math.ceil(g.heat?.level || 0); if (heat !== this.hl) { this.hl = heat; [...this.heat.children].forEach((c, i) => c.classList.toggle('on', i < heat)); this.heat.classList.toggle('any', heat > 0); }
    this.stT = (this.stT || 0) - 1; if (this.stT <= 0) { this.stT = 12; const n = g.inside?.name() || g.graph.streetAt(p.pos.x, p.pos.z); if (n && n[0] !== this.street) { this.street = n[0]; this.pHe.textContent = n[0]; this.pEn.textContent = n[1] || ''; this.plate.classList.remove('new'); void this.plate.offsetWidth; this.plate.classList.add('new'); } }
    this.map(p, v);
  }
  speed(v, car) {
    const k = Math.round(Math.abs(v.vlong)*3.6); this.set('sv', String(k)); this.set('su', t('kmh')); const gear = v.s.ev ? (v.dirn < 0 ? 'R' : 'D') : v.gear < 0 ? 'R' : k < 1 && v.input.throttle < .05 ? 'N' : String(v.gear); this.set('gr', gear);
    const x = this.sx, R = 128, a0 = Math.PI*.75, a1 = Math.PI*2.25, top = Math.max(120, Math.ceil(v.s.top/20)*20), f = clamp(k/top), r = clamp((v.rpm || 0)/(v.s.red || 6000)); x.clearRect(0, 0, 300, 300); x.lineCap = 'round'; x.lineWidth = 10; x.strokeStyle = 'rgba(20,16,10,.55)'; x.beginPath(); x.arc(150, 150, R, a0, a1); x.stroke(); x.strokeStyle = '#ffb52e'; x.beginPath(); x.arc(150, 150, R, a0, a0+(a1-a0)*Math.max(.001, f)); x.stroke(); if (!v.s.ev) { x.lineWidth = 5; x.strokeStyle = 'rgba(20,16,10,.5)'; x.beginPath(); x.arc(150, 150, R-14, a0, a1); x.stroke(); x.strokeStyle = r > .93 ? '#ff5a3c' : '#e9e2d2'; x.beginPath(); x.arc(150, 150, R-14, a0, a0+(a1-a0)*Math.max(.001, r)); x.stroke(); }
    x.fillStyle = 'rgba(255,255,255,.75)'; for (let s = 0; s <= top; s += 20) { const a = a0+(a1-a0)*s/top, l = s%40 ? 5 : 9; x.save(); x.translate(150+Math.cos(a)*(R+13), 150+Math.sin(a)*(R+13)); x.rotate(a); x.fillRect(-l/2, -1, l, 2); x.restore(); }
  }
  map(p, v) {
    const m = this.g.map, x = this.cx, W = 420, H = 300; if (!m) return; const yaw = this.g.rig.yaw, spd = v ? Math.abs(v.vlong) : 0; this.zoom = lerp(this.zoom, v ? 1.55-Math.min(.75, spd*.022) : 2.5, .06); const z = this.zoom*2/m.s, [cx, cy] = m.px(p.pos.x, p.pos.z), ox = W/2, oy = H*.64;
    x.setTransform(1,0,0,1,0,0); x.fillStyle = '#d8d3c6'; x.fillRect(0, 0, W, H); x.translate(ox, oy); x.rotate(yaw+Math.PI); x.scale(z, z); x.translate(-cx, -cy); const R = 300/z; const sx = Math.max(0, cx-R), sy = Math.max(0, cy-R), sw = Math.min(m.W, cx+R)-sx, sh = Math.min(m.H, cy+R)-sy; if (sw > 0 && sh > 0) x.drawImage(m.cv, sx, sy, sw, sh, sx, sy, sw, sh);
    const rt = this.g.route; if (rt?.pts?.length) { x.lineCap = x.lineJoin = 'round'; x.strokeStyle = rt.col || '#2f86ff'; x.lineWidth = 7/z*1.1; x.beginPath(); rt.pts.forEach((q, i) => { const [a, b] = m.px(q[0], q[2]); i ? x.lineTo(a, b) : x.moveTo(a, b); }); x.stroke(); }
    x.setTransform(1,0,0,1,0,0); const c = Math.cos(yaw+Math.PI), s = Math.sin(yaw+Math.PI), K = this.zoom*2; const at = (X, Z) => { const dx = (X-p.pos.x)*K, dz = (Z-p.pos.z)*K; return [ox+dx*c-dz*s, oy+dx*s+dz*c]; };
    for (const b of this.blipList()) { let [a, d] = at(b.x, b.z); const pad = 16; if (a < pad || a > W-pad || d < pad || d > H-pad) { if (!b.edge) continue; const vx = a-ox, vy = d-oy, k = Math.min(...[[W-pad-ox, vx], [pad-ox, vx], [H-pad-oy, vy], [pad-oy, vy]].map(([q, w]) => w && q/w > 0 ? q/w : 1e9)); a = ox+vx*k; d = oy+vy*k; } this.icon(x, a, d, b); }
    x.save(); x.translate(ox, oy); const hd = v ? Math.atan2(v.fx, v.fz) : p.yaw; x.rotate(-wrap(hd-yaw)); x.fillStyle = '#fff'; x.strokeStyle = '#14110d'; x.lineWidth = 3.5; x.beginPath(); x.moveTo(0, -15); x.lineTo(10.5, 11); x.lineTo(0, 5); x.lineTo(-10.5, 11); x.closePath(); x.stroke(); x.fill(); x.restore(); const nx = ox+Math.sin(yaw+Math.PI)*0, a = at(p.pos.x, p.pos.z-1000), vx = a[0]-ox, vy = a[1]-oy, k = Math.min(...[[W-17-ox, vx], [17-ox, vx], [H-17-oy, vy], [17-oy, vy]].map(([q, w]) => w && q/w > 0 ? q/w : 1e9)); x.fillStyle = 'rgba(20,17,13,.8)'; x.beginPath(); x.arc(ox+vx*k, oy+vy*k, 12, 0, 7); x.fill(); x.fillStyle = '#fff'; x.font = '700 15px Heebo,Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('N', ox+vx*k, oy+vy*k+1);
  }
  blipList() { return this.g.blips ? this.g.blips() : []; }
  icon(x, a, d, b) { x.fillStyle = '#14110d'; x.beginPath(); x.arc(a, d, (b.r || 9)+3, 0, 7); x.fill(); x.fillStyle = b.col || '#ffb52e'; x.beginPath(); x.arc(a, d, b.r || 9, 0, 7); x.fill(); if (b.ch) { x.fillStyle = b.ink || '#14110d'; x.font = '800 13px Heebo,Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(b.ch, a, d+1); } }
}
