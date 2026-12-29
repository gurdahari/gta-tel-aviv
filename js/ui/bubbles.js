// Speech bubbles that hang above heads. Text always goes in as plain text.
import { el } from './hud.js';
import { THREE } from '../render/shared.js';
const V = new THREE.Vector3();
export class Bubbles {
  constructor(g) { this.g = g; this.root = el('bubs', document.getElementById('hud')); this.l = []; }
  /** p needs x, y, z and height; the same speaker replaces the previous line */
  say(p, text, ms = 3000, cls = '') { let b = this.l.find(q => q.p === p); if (!b) { if (this.l.length > 6) this.drop(this.l[0]); b = { p, e:el('bub', this.root) }; b.e.dir = 'auto'; this.l.push(b); } b.e.className = 'bub ' + cls; b.e.textContent = text; b.w = b.e.offsetWidth/2+8; b.h = b.e.offsetHeight+14; b.end = this.g.time+ms/1000; return b; }
  drop(b) { b.e.remove(); this.l.splice(this.l.indexOf(b), 1); }
  clear(p) { for (const b of [...this.l]) if (!p || b.p === p) this.drop(b); }
  update() { const c = this.g.R.cam, w = innerWidth, h = innerHeight; for (const b of [...this.l]) { const p = b.p; if (this.g.time > b.end || p.gone) { this.drop(b); continue; } V.set(p.x, (p.y ?? 0)+(p.state === 'down' ? .5 : p.state === 'sit' ? 1.45 : (p.height || 1.78))+.16, p.z); const d = V.distanceTo(c.position); V.project(c); const on = V.z < 1 && d < 30 && Math.abs(V.x) < 1.1 && Math.abs(V.y) < 1.15; b.e.style.visibility = on ? 'visible' : 'hidden'; if (!on) continue; const s = Math.max(.72, Math.min(1.1, 7/(d+2))); const x = Math.max(b.w*s, Math.min(w-b.w*s, (V.x*.5+.5)*w)), y = Math.max(b.h*s, (.5-V.y*.5)*h); b.e.style.transform = `translate(-50%,-100%) translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${s.toFixed(3)})`; b.e.style.zIndex = String(1000-Math.round(d*10)); } }
}
