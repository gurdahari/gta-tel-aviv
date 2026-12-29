// Every text on the street: letters from one distance-field picture (tools/signs/letters.py), sharp at every distance, one draw call per block of the city.
// A sign is a board (box) plus letters; both are instances. Styles of letters: 0 foil on a light box, 1 painted, 2 raised letters, 3 neon, 4 lit letters, 5 letters with light behind them.
import { THREE, U, std } from '../render/shared.js';
import { hash, loadJSON, loadBitmap, clamp } from '../core/util.js';
import { KINDS, PAL, NEON } from '../../data/shops.js';
let A = null, tex = null; const M = {};
export const signsReady = Promise.all([loadJSON('assets/tex/letters.json'), loadBitmap('assets/tex/letters.webp')]).then(([j, b]) => {
  const cv = document.createElement('canvas'); cv.width = j.w; cv.height = j.h; const x = cv.getContext('2d', { willReadFrequently:true }), d = new Uint8Array(j.w*j.h), S = 512; x.drawImage(b, 0, 0); for (let y = 0; y < j.h; y += S) { const p = x.getImageData(0, y, j.w, Math.min(S, j.h-y)).data, o = y*j.w; for (let i = 0, n = p.length/4; i < n; i++) d[o+i] = p[i*4]; }
  tex = new THREE.DataTexture(d, j.w, j.h, THREE.RedFormat, THREE.UnsignedByteType); tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.anisotropy = 8; tex.needsUpdate = true;
  for (const f in j.fonts) { const g = j.fonts[f], h = c => g[c] ? (g[c][4]-2*j.pad-1)/j.em : .7; M[f] = { g, he:h('ה'), up:h('E') }; } A = j;
}).catch(e => console.warn('letters', e));
const FAT = { bellefair:.10, amatic:.10, gveret:.11, solitreo:.09, assistant:.08, miriam:.05, frank:.03, karantina:.02 };   // thin fonts get thicker letters
const HE = /[\u0590-\u05FF]/, LA = /[A-Za-z0-9\u00C0-\u024F]/, MIR = { '(':')', ')':'(', '/':'\\' };
/** characters in the order they stand from left to right */
export function visual(s) {
  const c = [...s]; if (!HE.test(s)) return c; const n = c.length, L = c.map(k => HE.test(k) ? 1 : LA.test(k) ? 2 : 0); for (let i = 0; i < n; i++) if (!L[i]) { let a = i-1, b = i+1; while (b < n && !L[b]) b++; L[i] = a >= 0 && L[a] === 2 && b < n && L[b] === 2 ? 2 : 1; }
  const o = []; for (let i = n-1; i >= 0;) { if (L[i] === 2) { let j = i; while (j > 0 && L[j-1] === 2) j--; for (let q = j; q <= i; q++) o.push(c[q]); i = j-1; } else { o.push(MIR[c[i]] && c[i] !== '/' ? MIR[c[i]] : c[i]); i--; } } return o;
}
const cache = new Map();
/** letters of one line in em: { w, q:[x, y of the upper edge, w, h, atlas x y w h ...] } */
export function line(font, s) {
  const k = font+s; let r = cache.get(k); if (r) return r; const F = M[font]?.g || {}, B = M.heebo.g, q = []; let x = 0; for (const c of font === 'icon' ? [s] : visual(s)) { const g = F[c] || B[c]; if (!g) continue; if (g.length > 1) q.push(x+g[5]/1000, g[6]/1000, g[3]/A.em, g[4]/A.em, g[1], g[2], g[3], g[4]); x += g[0]/1000; } cache.set(k, r = { w:x, q }); return r;
}
const hx = s => { const v = parseInt(s.slice(1), 16); return [v>>16&255, v>>8&255, v&255].map(c => Math.pow(c/255, 2.2)); };
export class Signs {
  constructor() { this.b = []; this.t = []; }
  static get ok() { return !!A; }
  /** board: x y z = middle of its lower edge on the wall; st 0 light box, 1 panel with lamps above, 2 dark metal, 8 = hangs across the pavement; glow = colour of the letters */
  board(x, y, z, yaw, w, h, d, col, st, glow = [0,0,0]) { this.b.push(x, y, z, yaw, w, h, d, st, ...col, 0, ...glow, 0); }
  /** one line of text in the plane of a board: u v = middle and base line in metres from the middle of the lower edge, H = height of the letters */
  text(P, font, s, u, v, H, max, col, st) {
    const L = line(font, s), m = M[font] || M.heebo, he = HE.test(s); let em = font === 'icon' ? H : H/(he ? m.he : m.up); if (L.w*em > max) em = max/L.w; const [x, y, z, yaw, o] = P, c = Math.cos(yaw), k = Math.sin(yaw), q = L.q, X0 = u-L.w*em/2, sc = em/A.em;
    for (let i = 0; i < q.length; i += 8) { const w = q[i+2]*em, h = q[i+3]*em, X = X0+q[i]*em+w/2, Y = v+q[i+1]*em-h/2; this.t.push(x+X*c+o*k, y+Y, z-X*k+o*c, yaw, w, h, st, FAT[font] || 0, q[i+4]/A.w, q[i+5]/A.h, q[i+6]/A.w, q[i+7]/A.h, ...col, sc); } return L.w*em;
  }
  /** a shop sign above a front. s = { x y z (middle, lower edge, wall) yaw w h z1, u:{ kind, he, en, real, id }, kit, off, blade } */
  shop(s) {
    if (!A) return; const u = s.u, K = KINDS[u.kind] || KINDS.home, r = i => hash(u.id*31+7, i), pick = (a, i) => a[Math.floor(r(i)*a.length)], main = u.he && (!u.en || r(1) < .72) ? u.he : u.en || u.he, sub = main === u.he ? u.en : u.he, font = pick(K.f, 2), night = K.late > .6, late = K.dine || u.kind === 'bar';
    let [bg, fg] = pick(PAL, 3).map(hx), st = r(4); const mode = u.kind === 'rent' ? 'plain' : late && st < .20 ? 'neon' : st < .46 ? 'box' : st < .66 ? 'panel' : st < .84 ? 'raised' : 'halo';
    const P = [s.x, s.y, s.z, s.yaw, s.z1+.012], W = mode === 'plain' ? s.w*.62-.12 : s.w-.16; let lt = 0; if (mode === 'plain') { this.board(s.x, s.y, s.z, s.yaw, s.w*.62, s.h*.9, s.z1, hx('#f6f4ee'), 1); fg = hx('#c0201b'); lt = 1; }
    else if (mode === 'neon') { bg = hx(pick(['#141416','#1d1a18','#10201c','#241318'], 5)); fg = hx(pick(NEON, 6)); this.board(s.x, s.y, s.z, s.yaw, s.w, s.h, s.z1, bg, 2, fg); lt = 3; }
    else if (mode === 'box') { this.board(s.x, s.y, s.z, s.yaw, s.w, s.h, s.z1, bg, s.off ? 1 : 0); lt = s.off ? 1 : 0; }
    else if (mode === 'panel') { this.board(s.x, s.y, s.z, s.yaw, s.w, s.h, s.z1, bg, 1); lt = 1; }
    else { this.board(s.x, s.y, s.z, s.yaw, s.w, s.h, s.z1, mode === 'halo' ? hx(pick(['#26282b','#3a332c','#e9e4d8','#5b5f5e'], 7)) : hx(pick(['#d9d4c8','#2a2c2f','#efece4','#4b3a2c','#8c8f8e'], 7)), 2, mode === 'halo' ? [1,.78,.48] : [0,0,0]); const dark = this.b[this.b.length-8] < .2; fg = mode === 'halo' ? (dark ? hx('#efe9dc') : hx('#2b2420')) : dark ? hx(pick(['#f3efe6','#e9b949','#e8e6e2','#ff8d5c'], 8)) : hx(pick(['#1c1c1e','#8a1f1b','#1c4a3a','#1d3557'], 8)); lt = mode === 'halo' ? 5 : s.off || !night ? 2 : 4; }
    const two = sub && sub !== main && s.h > .3, ic = r(9) < .30 && A.icons[u.kind] && s.w > 2.2, H = s.h*(two ? .47 : .60), wI = ic ? s.h*.95 : 0, side = r(10) < .5 ? -1 : 1, um = -side*wI/2, mx = W-wI-.12; const wt = this.text(P, font, main, um, two ? s.h*.40 : s.h*.21, H, mx, fg, lt, u.id); if (two) this.text(P, HE.test(sub) ? 'assistant' : font === 'karantina' || font === 'amatic' ? 'heebo' : 'assistant', HE.test(sub) ? sub : sub.toUpperCase(), um, s.h*.13, s.h*.165, mx*.86, fg, lt === 3 ? 4 : lt, u.id); if (ic) this.text(P, 'icon', A.icons[u.kind], um+side*(Math.min(wt, mx)/2+wI*.62), s.h*.16, s.h*.70, 9, fg, lt, u.id);
    if (s.blade) { const [x, y, z, yaw] = s.blade, sq = .62, bl = lt === 3 || r(11) < .5 ? hx(pick(['#141416','#1c2b26','#2a1416'], 12)) : bg, li = bl === bg ? (lt === 4 ? 0 : lt) : 3, col = li === 3 ? hx(pick(NEON, 6)) : fg, Y = yaw+Math.PI/2; this.board(x, y, z, Y, sq, sq, .09, bl, li === 3 ? 10 : 8, li === 3 ? col : [0,0,0]); for (const [a, o] of [[Y, .092], [Y+Math.PI, .002]]) { const Q = [x, y, z, a, o]; this.text(Q, 'icon', A.icons[u.kind] || 'storefront', 0, sq*.40, sq*.42, 9, col, li); this.text(Q, font, main.length < 13 ? main : K.w, 0, sq*.14, sq*.17, sq*.86, col, li); } }
  }
  /** words on the shop window: x y z on the glass */
  glass(x, y, z, yaw, s, H, max) { if (A) this.text([x, y, z, yaw, .02], HE.test(s) ? 'heebo' : 'assistant', s, 0, 0, H, max, [.93,.93,.91], 1); }
  /** room = 1: letters under the lamps of a building, day and night the same */
  static mats(room) {
    if (this.m && !room) return this.m; if (this.r && room) return this.r; const vP = 'attribute vec4 iP,iS,iC;', rot = 'float s=sin(iP.w),c=cos(iP.w);';
    const board = std({ roughness:.5 }, { key:'sboard', vs:vP+'attribute vec4 iG; varying vec4 vC; varying vec3 vG; varying float vF; varying vec2 vQ;', vnormal:`{ ${rot} objectNormal=vec3(normal.x*c+normal.z*s,normal.y,normal.z*c-normal.x*s); }`, vmain:`{ ${rot} vec3 p=position*iS.xyz; if(iS.w>7.5) p.z-=0.; transformed=vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s)+iP.xyz; vC=vec4(iC.rgb,mod(iS.w,8.)); vG=iG.rgb; vF=abs(normal.z); vQ=vec2(uv.x*iS.x,uv.y); }`,
      fs:'varying vec4 vC; varying vec3 vG; varying float vF; varying vec2 vQ;', map:`{ float n=vnoise(vec2(vQ.x*9.,vQ.y*5.)); diffuseColor.rgb*=vF>.5?vC.rgb*(.94+.10*n)*(vC.a>1.5?.92+.12*vQ.y:1.):vC.rgb*.55; }`, rough:'roughnessFactor=vC.a<.5?.32:vC.a<1.5?.7:.42;',
      emissive:`if(vF>.5&&uNight>.01){ if(vC.a<.5) totalEmissiveRadiance+=vC.rgb*uNight*.60; else { float l=.35+.65*vnoise(vec2(vQ.x*1.3+3.,1.)); if(vC.a<1.5) totalEmissiveRadiance+=vC.rgb*vec3(1.,.82,.6)*uNight*.42*l*(.25+.75*vQ.y*vQ.y); totalEmissiveRadiance+=vG*(.10+.9*vC.rgb)*uNight*.30*exp(-4.*(vQ.y-.5)*(vQ.y-.5)); } }` });
    const text = std({ roughness:.45, transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2 }, { key:'stext'+(room ? 'R' : ''), indoor:room ? 1.7 : 0, uniforms:{ tL:{value:tex} }, vs:vP+'attribute vec4 iU; varying vec2 vU; flat varying vec4 vC; flat varying vec2 vS2; flat varying vec4 vR;', vnormal:`{ ${rot} objectNormal=vec3(s,0.,c); }`, vmain:`{ ${rot} vec2 p=position.xy*iS.xy; transformed=vec3(p.x*c,p.y,-p.x*s)+iP.xyz; vU=iU.xy+vec2(uv.x,1.-uv.y)*iU.zw; vC=iC; vS2=iS.zw; vR=vec4(iU.xy,iU.xy+iU.zw); }`,
      fs:'uniform sampler2D tL; varying vec2 vU; flat varying vec4 vC; flat varying vec2 vS2; flat varying vec4 vR; float gA,gH;\n#define vS vS2.x\n float sd(vec2 q){ vec2 h=.6/vec2(2048.,1536.); return texture2D(tL,clamp(q,vR.xy+h,vR.zw-h)).r+vS2.y; }',
      map:`{ float d=sd(vU),w=clamp(fwidth(d)*.8,.012,.45); gA=smoothstep(.5-w,.5+w,d+.16*smoothstep(.08,.40,w)); gH=0.; vec3 col=vC.rgb; float al=gA; 
       if(vS>1.5&&vS<2.5||vS>3.5){ vec2 o=vec2(2.2,3.4)/vec2(2048.,1536.); float s=smoothstep(.36,.62,sd(vU-o))*.5*(1.-uNight*.6); col*=mix(.70,1.,smoothstep(.5,.66,d)); al=max(gA,s); col*=gA/max(al,.001); } if(vS>4.5){ gH=smoothstep(.02,.5,d)*(1.-gA)*uNight; al=max(al,gH*.75); }
       if(vS>2.5&&vS<3.5){ float t=smoothstep(.34,.5,d)*(1.-smoothstep(.60,.80,d)*.55); gH=smoothstep(.0,.46,d); gH*=gH*.55*uNight; al=clamp(max(t,gH),0.,1.); gA=t; col=mix(vec3(.85),col,.55); }
       if(al<.012) discard; diffuseColor=vec4(col,al); }`,
      emissive:room ? 'totalEmissiveRadiance+=vC.rgb*(vS>3.5?1.5:.42);' : `{ vec3 c=vC.rgb; if(vS<.5) totalEmissiveRadiance+=c*uNight*.62; else if(vS<1.5) totalEmissiveRadiance+=c*vec3(1.,.86,.66)*uNight*.30; else if(vS<2.5) totalEmissiveRadiance+=c*uNight*.10*gA; else if(vS<3.5) totalEmissiveRadiance+=(mix(c,vec3(1.),.35*gA)*(uNight*2.1+.22)*gA+c*gH*1.3); else if(vS<4.5) totalEmissiveRadiance+=c*uNight*1.35*gA; else totalEmissiveRadiance+=vec3(1.,.74,.42)*gH*1.7+c*uNight*.12*gA; }` });
    return room ? this.r = { board, text } : this.m = { board, text };
  }
  /** the two meshes of this collection */
  build(room) {
    const mk = (arr, geo, mat, names) => { const n = arr.length/16; if (!n) return null; const g = new THREE.InstancedBufferGeometry(); g.setIndex(geo.index); for (const k of ['position','normal','uv']) g.setAttribute(k, geo.attributes[k]); const b = new THREE.InstancedInterleavedBuffer(new Float32Array(arr), 16, 1); names.forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, 4, i*4))); g.instanceCount = n; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < arr.length; i += 16) { x0 = Math.min(x0, arr[i]); x1 = Math.max(x1, arr[i]); y0 = Math.min(y0, arr[i+1]); y1 = Math.max(y1, arr[i+1]); z0 = Math.min(z0, arr[i+2]); z1 = Math.max(z1, arr[i+2]); } const c = new THREE.Vector3((x0+x1)/2, (y0+y1)/2, (z0+z1)/2); g.boundingSphere = new THREE.Sphere(c, Math.hypot(x1-x0, y1-y0, z1-z0)/2+6); const o = new THREE.Mesh(g, mat); o.matrixAutoUpdate = false; o.receiveShadow = true; o.userData.x = c.x; o.userData.z = c.z; o.userData.r = Math.hypot(x1-x0, z1-z0)/2; return o; };
    const m = Signs.mats(room); if (!Signs.geo) { const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, .5, .5); Signs.geo = [g, new THREE.PlaneGeometry(1, 1)]; }
    const a = mk(this.b, Signs.geo[0], m.board, ['iP','iS','iC','iG']), t = A ? mk(this.t, Signs.geo[1], m.text, ['iP','iS','iU','iC']) : null; if (a) { a.name = 'boards'; a.castShadow = false; } if (t) { t.name = 'letters'; t.renderOrder = 1002; } return [a, t].filter(Boolean);
  }
}
