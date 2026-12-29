// Facades up close: when the camera comes near a building this module hangs the real three-dimensional parts of the kit
// (assets/landmarks/facade_kit.pack.json) on it: balconies, sills, awnings, bars, coolers, pipes, cables, laundry, plants, entrances,
// shop fronts, roof plant. Every part follows the layout that buildings.js composed, so it sits exactly on the painted window or door.
// The parts of one building are baked into one mesh per level (far: LOD 1, near: LOD 0) = one draw call per building in view; faces
// that look away are left out by the draw range, the shadow pass draws its own short list. Baking is spread over frames (budget in ms).
import { THREE, Q, std } from '../render/shared.js';
import { hash, rng, clamp, loadPack, loadJSON } from '../core/util.js';
import { Buildings, LAMP, LAMPS } from './buildings.js';
const on = Buildings.on, S9 = 10, NONE = { empty:true };
const SHADE = /^(bal_|awning|ac_|laundry|door_|heater|scaffold|pergola|water|roof_|plants|shop_|bins|gas_|electric|bougain|fin_|stair|satdish|pv_|chimney|brise|garage|shutter_wood_open|flowerbox|cornice|ledge|antenna|pipe_drain|louver)/;   // parts that cast shadows
const SMALL = /^(intercom|number_plate|camera_dome|wall_lamp|cable_box|mailboxes|meter_box|cable_run|win_sill|bike_hung|balcony_set|letterbox|pipe_gas)/;   // left out of the far level
export class Facades {
  static async load() { const [kit, open] = await Promise.all([loadPack('assets/landmarks/facade_kit.pack.json').catch(() => null), loadJSON('assets/tex/facade_open.json').catch(() => null), Buildings.load()]); return { dna:open, kit }; }
  constructor(game, dna, kit) {
    this.game = game; this.b = game.buildings; this.q = game.R.q; this.group = new THREE.Group(); this.group.name = 'facades'; game.R.scene.add(this.group); this.open = []; for (const t of dna?.tiles || []) this.open[t.i] = t; this.E = new Map(); this.near = []; this.jobs = []; this.last = null; this.stats = { near:0, tris:0, calls:0, jobs:0 }; if (!kit || !dna) return;
    const k = this.q.detail, o = this.q.facades || {}; this.R1 = o.far ?? 26+84*k; this.R0 = o.near ?? (k < .7 ? 11 : 7+23*k); this.cap = o.max ?? 24+Math.round(56*k); this.budget = o.ms ?? 1.6;   // metres of the far and the near level, buildings at once, milliseconds per frame
    this.prepare(kit); this.material(); this.plates();
  }
  prepare(kit) { const M = this.M = kit.meta.modules, b = kit.buf; this.K = { p:b.p, n:b.n, c:b.c, l:b.l, t:b.t, a:b.a, ix:b.ix }; this.names = Object.keys(M); this.id = new Map(this.names.map((s, i) => [s, i])); this.lv = []; for (const n of this.names) { const e = M[n], cast = SHADE.test(n), small = SMALL.test(n); for (const j of [0, 1]) { const L = e.lods[Math.min(j, e.lods.length-1)], g = /^win_frame/.test(n) ? L.g ?? L.i : L.i; this.lv.push({ v0:L.v0, v:L.v, i0:L.i0, i:g, g:Math.min(g, L.g ?? L.i), clear:!!e.clear && (L.g ?? L.i) < L.i, cast, small }); } } }
  material() {
    const T = this.b.tex, m = new Float32Array(32); T.info.forEach(k => m[k.i] = 1/k.metres); this.b.share();
    // one material for solid parts and glass: colours are premultiplied, solid = alpha 1. Drawn after everything opaque and the sky (renderOrder), so one can look through the panes
    this.mat = std({ vertexColors:true, blending:THREE.CustomBlending, blendSrc:THREE.OneFactor, blendDst:THREE.OneMinusSrcAlphaFactor }, { key:'kit3' + (Q.normals ? 1 : 0), tint:false, ao:'vColor.a', uniforms:{ mC:{value:T.c}, mN:{value:T.n}, mS:{value:m}, uNs:{value:this.b.ns}, uEve:this.b.uEve },
      vs:`attribute vec4 aK; flat varying int vL; flat varying vec3 vM; varying vec3 vWn,vW;`, vmain:`vWn=normal; vW=transformed; vL=int(aK.x+.5); vM=aK.yzw*vec3(1./255.,1./255.,1.);`,
      fs:LAMP + LAMPS + `uniform mediump sampler2DArray mC,mN; uniform float mS[32]; uniform sampler2D uNs; flat varying int vL; flat varying vec3 vM; varying vec3 vWn,vW; vec4 gNm; vec3 gT,gB,kL; int kF,kN; float kB;`,
      map:`kF=int(vM.z+.5); kN=kF>>4; kB=0.; kL=vec3(1.); if(uNight>.01&&kN>0&&(vL==204||vL==206||(kF&2)!=0)){ float a=floor(vM.y*255.+.5); kB=lampOf(kN,a,a,fract(a*.171),fract(a*.313),fract(a*.217),kL)*uNight; }
       { vec3 N0=normalize(vWn); float up=abs(N0.y); if(up>.97){ gT=vec3(1.,0.,0.); gB=vec3(0.,0.,-1.); } else { gT=normalize(vec3(N0.z,0.,-N0.x)); gB=cross(N0,gT); } vec2 q=vec2(dot(vW,gT),dot(vW,gB)); vec3 col=vColor.rgb*1.301; gNm=vec4(.5,.5,.75,0.); float we=vM.x; 
        if(vL<32){ vec3 tc=vec3(q*mS[vL],float(vL)); vec4 c=texture(mC,tc); gNm=texture(mN,tc); vec4 n1=texture(uNs,q*.057+vM.y),n2=texture(uNs,vec2(q.x*.21+vM.y,q.y*.07)); if(vL==9||vL==10){ float lu=dot(c.rgb,vec3(.3334)); c.rgb=vec3(.81,.80,.78)*(1.+(lu-.75)*.3); c.rgb*=1.+(n1.r-.5)*(.06+.24*we); if(up<.6) c.rgb=mix(c.rgb,c.rgb*vec3(.60,.575,.54),smoothstep(.46,.86,n2.b)*we*.5); else if(N0.y>.6) c.rgb*=1.-.34*we*smoothstep(.35,.8,n1.g); } else c.rgb*=.88+.24*n1.r; col*=c.rgb; }
        else { gNm.b=vL==201?.42:vL==202?.38:vL==203?.16:vL==204?.05:vL==205?.45:.82; if(vL!=204){ vec4 n=texture(uNs,q*.9+vM.y); col*=1.-(.08+.22*we)*smoothstep(.4,.85,n.g)*(vL==203?.5:1.); } }
        diffuseColor=vec4(col,1.); }`,
      rough:`roughnessFactor=clamp(gNm.b,.05,1.); metalnessFactor=vL==203?.8:0.;`, normal:Q.normals ? `{ vec3 tn=vec3(gNm.rg*2.-1.,1.); tn.xy*=1.1*(1.-smoothstep(12.,45.,length(vViewPosition))); vec3 wn=normalize(vWn)*(gl_FrontFacing?1.:-1.); normal=normalize((viewMatrix*vec4(normalize(gT*tn.x+gB*tn.y+wn),0.)).xyz); }` : '',
      // aK.w = 1 clear pane | 2 lit from below (lamp of the balcony underneath) | light state << 4, see buildings.js; aK.z then holds the seed of the flat
      emissive:`if(vL==206) totalEmissiveRadiance+=vColor.rgb*1.301*(uNight*(kN>12&&kN<15?(kB>.3?.42:.045):.42)+.03); if(uNight>.01){ if(vL==205){ if(kN!=14) totalEmissiveRadiance+=vec3(1.,.80,.55)*uNight*1.7; } else if(vL==204&&(kF&1)==0) totalEmissiveRadiance+=kL*kB*.46; else if((kF&2)!=0&&normalize(vWn).y<-.6) totalEmissiveRadiance+=diffuseColor.rgb*vColor.a*kL*kB*.62; }`,
      final:`if(vL==204){ vec3 V=normalize(vViewPosition),rv=reflect(-V,normal)*mat3(viewMatrix); float fr=pow(1.-clamp(abs(dot(normal,V)),0.,1.),5.),sk=smoothstep(.06,.40,rv.y+.16*vnoise(vec2(atan(rv.z,rv.x)*7.,2.))); vec3 env=uFogCol*mix(.30,1.05,sk); vec3 sun=reflectedLight.directSpecular; if((kF&1)!=0){ float R=min(1.,1.6*(.05+.95*fr)); outgoingLight=env*R+sun+diffuseColor.rgb*uFogCol*.02; diffuseColor.a=max(R,.10); } else outgoingLight=diffuseColor.rgb*uFogCol*.10+env*(.06+.85*fr)+sun+kL*kB*.46; }` });
    this.dep = new THREE.MeshDepthMaterial(); this.dep.side = THREE.DoubleSide;
  }
  /** blue enamel plates with street name and house number: one texture, painted when a house comes near */
  plates() {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 768; this.cx = cv.getContext('2d'); this.pTex = new THREE.CanvasTexture(cv); this.pTex.colorSpace = THREE.SRGBColorSpace; this.pTex.anisotropy = 4; this.slots = new Map(); this.pN = 0; const N = this.pMax = 64, a = this.pArr = new Float32Array(N*8), g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.setIndex(q.index); g.setAttribute('position', q.attributes.position); g.setAttribute('normal', q.attributes.normal); g.setAttribute('uv', q.attributes.uv); const b = this.pBuf = new THREE.InstancedInterleavedBuffer(a, 8, 1); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.instanceCount = 0;
    const m = std({ roughness:.28 }, { key:'plates', uniforms:{ tP:{value:this.pTex} }, vs:'attribute vec4 iA,iB; varying vec2 vP;', vnormal:'{ float s=sin(iA.w),c=cos(iA.w); objectNormal=vec3(s,0.,c); }', vmain:'{ float s=sin(iA.w),c=cos(iA.w); vec3 p=vec3(position.xy*iB.xy,0.); transformed=vec3(p.x*c,p.y,-p.x*s)+iA.xyz; vP=vec2((mod(iB.z,8.)+uv.x)/8.,1.-(floor(iB.z/8.)+1.-uv.y)/8.); }', fs:'uniform sampler2D tP; varying vec2 vP;', map:'diffuseColor.rgb*=texture2D(tP,vP).rgb;', emissive:'totalEmissiveRadiance+=diffuseColor.rgb*uNight*.10;' });
    const o = this.pMesh = new THREE.Mesh(g, m); o.frustumCulled = false; o.receiveShadow = true; o.name = 'plates'; o.visible = false; this.group.add(o);
  }
  plate(B) {
    const a = B.adr[0]; if (!a) return -1; const k = a.s*1000+a.no; if (this.slots.has(k)) return this.slots.get(k); const i = this.pN++%this.pMax; for (const [q, v] of this.slots) if (v === i) this.slots.delete(q); this.slots.set(k, i); const c = this.cx, X = (i%8)*128, Y = Math.floor(i/8)*96, he = (this.b.streets[a.s]?.[0] || '').replace(/^(שדרות|שד'|רחוב)\s+/, ''), en = this.b.streets[a.s]?.[1] || '';
    c.fillStyle = '#14397c'; c.fillRect(X, Y, 128, 96); c.strokeStyle = '#e9edf2'; c.lineWidth = 2.5; c.strokeRect(X+4, Y+4, 120, 88); c.fillStyle = '#f4f6f8'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 44px Arial, Heebo'; c.fillText(String(a.no), X+64, Y+31); c.font = '600 17px Arial, Heebo'; c.fillText(he, X+64, Y+64, 112); c.font = '500 11px Arial, Heebo'; c.fillText(en.toUpperCase(), X+64, Y+81, 112); this.pTex.needsUpdate = true; return i;
  }
  // -------------------------------------------------------------------------------------------- one building
  /** decides which part hangs where: { B, G:[{ nx, nz, x, z, bent, roof?, a:[id,x,y,z,yaw,sx,sy,sz,colour,light ...], n }], plate }. G follows the outline, so the visible sides are neighbours in the list */
  *dress(B) {
    const b = this.b, P = b.design(B), X = this.open, G = [], Y0 = B.y0, old = B.wear > .4, clean = B.reno || B.wear < .2, era = P.era, tall = B.f >= 14, pack = c => { const f = v => clamp(Math.round(v*196), 0, 255); return f(c[0])+f(c[1])*256+f(c[2])*65536; }, D = { B, G, plate:null };
    const main = pack(B.col), white = pack([1.04,1.03,1]), wc = P.white ? white : main, front = P.pal2 && B.fam !== 'S' ? pack(B.col2) : wc, lob = b.lobbyOf(B, P), door = P.door; let g = null, gasDone = false;
    const group = f => { g = G.find(q => q.f === f); if (!g) { const m = on(f, f.L/2); G.push(g = { f, nx:f.nx, nz:f.nz, x:m[0], z:m[1], bent:f.bent, a:[] }); } return g; };
    const put = (name, x, y, z, yaw, sx, sy, sz, c = 0, st = 0) => { const id = this.id.get(name); if (id !== undefined) g.a.push(id, x, y+Y0, z, yaw, sx, sy, sz, c, st); };
    /** light state of a bay for its parts: state | seed << 4 | 4096 when the light comes from below */
    const lamp = (f, k, c) => { const o = (k*f.cols+c)*4; return f.cells[o+3]>>4 | f.cells[o+2] << 4; };
    /** part on the wall of face f at t metres from its left end, y above the door, `out` in front of the wall */
    const wall = (f, name, t, y, sx = 1, sy = 1, sz = 1, c = 0, out = 0, st = 0) => { const p = on(f, t, out); put(name, p[0], y, p[1], Math.atan2(p[2], p[3]), sx, sy, sz, c, st); };
    for (const f of P.F) {
      if (f.ri > 0 && (f.L < 6 || !f.cols)) continue; group(f); const n = f.cols, W = f.W, us = W/3.2, q = rng(B.id*911+f.k*131+3), C = f.cells, street = f.role === 2, yard = !street, busy = B.shops && street, pil = !!lob && f.ri === 0;
      if (n) for (let k = 0; k < P.R; k++) for (let c = 0; c < n; c++) {
        if (!k && pil) continue; const o = (k*n+c)*4, tile = C[o]&63, mir = C[o]&64, bal = C[o]&128, y = k ? B.gf+(k-1)*B.fh : 0, vs = (k ? B.fh : Math.min(B.gf, 3.2))/3.2, h = hash(B.id*31+k*97+c*7, f.k*13+1), h2 = hash(B.id*17+k*61+c*11, f.k*7+5), h3 = hash(B.id*23+k*41+c*5, f.k*3+2), mid = (c+.5)*W, w = X[tile]?.open[0]?.r;
        if (w && !bal && B.house && (tile && tile < 4 || tile > 8 && tile < 13)) {
          const x0 = (mir ? 3.2-w[2] : w[0])*us, x1 = (mir ? 3.2-w[0] : w[2])*us, wy = y+w[1]*vs, ww = x1-x0, wh = (w[3]-w[1])*vs, cx = c*W+(x0+x1)/2, s = ww < .95 ? 'n' : ww < 1.45 ? 's' : 'm', ow = { n:.6, s:1.2, m:1.6 }[s], sx = ww/ow, sy = wh/1.2;
          wall(f, 'win_sill_'+s, cx, wy-.01, sx, 1, 1.25);
          const barred = k === 0 ? h < (clean ? .45 : .8) : k === 1 && yard ? h < .22 : false; if (barred) wall(f, (B.seed%2 ? 'bars_a_' : 'bars_b_')+s, cx, wy, sx, sy, 1);
          else if (k && !clean && !B.pres && h < (street ? .07 : .10)) wall(f, (h2 < .55 ? 'awning_fold_' : 'awning_plastic_')+s, cx, wy, sx, sy, 1, pack([[.93,.92,.88],[.90,.86,.74],[.34,.42,.36],[.62,.30,.24],[.42,.50,.60]][Math.floor(h3*5)]));
          else if (k && h2 < (street ? .06 : .03) && s !== 'n' && tile !== 11) wall(f, 'flowerbox_'+s, cx, wy, sx, 1, 1);
          // coolers beside or below the window, never on the front of a preserved house
          const pAC = B.army ? .10 : B.pres && street ? 0 : clean ? (street ? 0 : .10) : street ? .10 : f.role === 3 ? .20 : .30; if (tile === 2 || tile === 10) { const a = X[tile].out.find(v => v.k === 'box' && v.d > .3)?.r; if (a) wall(f, 'ac_split_'+(h2 < .5 ? 'a' : 'b'), (c+(mir ? 3.2-(a[0]+a[2])/2 : (a[0]+a[2])/2)/3.2)*W, y+a[1]*vs-.02, 1.16, 1.12, .98); }
          else if (k && h3 < pAC) { const free = mir ? x0 : W-x1, side = mir ? c*W+x0-.52 : c*W+x1+.52; if (free > .98 && h2 < .55) wall(f, 'ac_split_'+(h < .5 ? 'a' : 'b'), side, wy+.1); else if (w[1] > .9) wall(f, h2 > .9 ? 'ac_window' : 'ac_split_'+(h < .5 ? 'a' : 'b'), cx+(h-.5)*.4, wy-.88); }
          if (k && yard && !clean && !B.army && tile !== 10 && h > .80 && h < .80+.16*B.wear) wall(f, h2 < .5 ? 'laundry_a' : 'laundry_b', cx, wy-1.0, Math.min(1.25, ww/1.7), 1, 1);
        } else if (w && !bal && (tile === 36 || tile === 37)) { const x0 = w[0]*us, x1 = w[2]*us; wall(f, (tile === 36 ? 'shutter_wood_open_' : 'shutter_wood_closed_')+'s', mir ? (c+1)*W-(x0+x1)/2 : c*W+(x0+x1)/2, y+w[1]*vs, (x1-x0)/1.2, (w[3]-w[1])*vs/1.2, 1, pack(B.seed%3 === 0 ? [.42,.50,.40] : B.seed%3 === 1 ? [.10,.26,.17] : [.30,.42,.50])); }
        else if (tile === 6 && k && B.fam === 'A') wall(f, 'stair_glass', mid, y, Math.min(1.15, us), B.fh/3.2, 1, main, 0, 7 | B.seed << 4);
        else if (tile === 14 && k) wall(f, 'brise_soleil', mid, y, us*1.06, B.fh/3.2, 1, wc, 0, 7 | B.seed << 4);
        else if (tile === 7 || tile === 15) { if (k && yard && h < .12 && !clean) wall(f, 'ac_split_b', c*W+(mir ? W-.62*us : .62*us), y+.5); }
        else if (tile === 22 && k && !tall) wall(f, 'ledge_window', mid, y+.86*vs, us, 1, .8); else if (tile === 23 && k && !tall) wall(f, 'fin_vertical', c*W, y, 1, B.fh/3.2, 1);
        else if (tile === 26 && k) for (const v of X[26].out.filter(v => v.k === 'box')) wall(f, 'ac_split_a', (c+(mir ? 3.2-(v.r[0]+v.r[2])/2 : (v.r[0]+v.r[2])/2)/3.2)*W, y+v.r[1]*vs-.02, .98, 1, .95);
        if (!k && tile === 52) wall(f, 'electric_cabinet', c*W+.62*us, 0);
      }
      if (n && (B.house || B.era === 'office')) { // runs over the full height
        const lift = pil ? B.gf : 0, run = (name, t, from = lift, to = B.h-B.par) => { const z = to-from, m = Math.max(1, Math.round(z/3.2)), s = z/m/3.2; for (let i = 0; i < m; i++) wall(f, name, t, from+i*z/m, 1, s, 1); }, edge = f.L > 4.5, covered = t => { const c = f.T[clamp(Math.floor(t/W), 0, n-1)]; return c === 'b' || c === 's'; };
        if (edge && (yard || !clean && q() < .55)) { const t = q() < .5 ? .28 : f.L-.38; if (!covered(t)) run('pipe_drain', t); if (yard && f.L > 9 && q() < .6) { const u = Math.round(f.L/2/W)*W+.12; if (!covered(u-.3) && !covered(u+.3)) run('pipe_drain', u); } }
        if (yard && !gasDone && edge && !B.army && q() < .8) { const t = f.L > 8 ? W*Math.round(n*.5)-.25 : f.L*.7; if (!covered(t)) { run('pipe_gas', t); gasDone = true; if (old && !pil && door?.f !== f) wall(f, 'gas_tanks', t+(t > f.L/2 ? -1 : 1), 0); } }
        if (!clean && edge && q() < (yard ? .7 : .35)) { const t = (1+Math.floor(q()*Math.max(1, n-1)))*W+.1; if (t < f.L-.2 && !covered(t-.25) && !covered(t+.25)) run('pipe_bundle', t); }
        if (!B.pres && old && edge && q() < .7) { const t = clamp(q()*f.L, .2, f.L-.2); if (!covered(t)) { run('cable_run', t, Math.max(lift, 2.4)); wall(f, 'cable_box', t, Math.max(lift, 2.4)+.2); } }
        if (street && f.ri === 0 && !pil && !busy && q() < .22) wall(f, 'meter_box', .55, 1.0);
        if (!clean && !B.pres && B.f > 2 && q() < .22) wall(f, 'satdish', clamp(W*(1+Math.floor(q()*n))-.2, .5, f.L-.5), B.gf+B.fh*(P.R-2)+.4);
        if (yard && !B.army && q() < .07 && f.L > 5 && !pil) wall(f, 'bougainvillea_wall', f.L*.5, 0, 1.2, 1.1, 1);
        if (yard && (era === 'b70' || B.era === 'office') && !clean && q() < .3) { const t = (1+Math.floor(q()*Math.max(1, n-1)))*W; if (!covered(t-.4) && !covered(t+.4) && t < f.L-1) wall(f, 'ac_rack3', t, B.gf+B.fh*Math.floor(q()*Math.max(1, P.R-1))); }
      }
      if (B.f > 1 && !B.tiles && B.house && f.ri === 0) { const pc = clean || hash(B.id, 44) < .5 ? white : main; for (const s of f.S) put('parapet_cap', s.a[0]+s.ux*s.L/2, B.h-.012, s.a[1]+s.uz*s.L/2, Math.atan2(s.nx, s.nz), s.L+(f.bent ? .02 : .06), 1, 1, pc); }
      if (n && (era === 'eclectic' || B.stone) && f.ri === 0 && !f.bent) { const st = era === 'eclectic' ? 'stringcourse' : 'stringcourse'; for (let k = 1; k < P.R; k++) if (street || k === 1) { const m = Math.max(1, Math.round(f.L)); for (let i = 0; i < m; i++) wall(f, st, (i+.5)*f.L/m, B.gf+(k-1)*B.fh-.1, f.L/m, 1, 1, white); } const rows = Math.floor((B.tiles ? B.h : B.h-B.par)/.5); if (f.L > 3) for (let i = 0; i < rows; i++) { const p = f.S[f.S.length-1], e = [p.a[0]+p.ux*p.L, p.a[1]+p.uz*p.L]; put('corner_quoin', e[0], i*.5, e[1], Math.atan2(f.nx, f.nz), 1, 1, 1, white); } }
      if ((B.scaf || B.site) && f.L > 3 && f.role !== 1 && f.ri === 0) for (let k = 0; k*3.2 < B.h; k++) for (let c = 0; c < n; c++) wall(f, 'scaffold', (c+.5)*W, k*3.2, us, 1, 1);
      yield;
    }
    // balconies: continuous runs, one piece per bay
    for (const { f, k, c0, c1 } of P.runs) {
      if (f.bent) continue; group(f); const y = B.gf+(k-1)*B.fh, W = f.W, added = B.add && k >= P.R-B.add, kind = added ? 'glass' : P.kind === 'none' ? 'bars' : P.kind, d = P.deep;
      for (let c = c0; c < c1; c++) {
        const st = f.closedB.get(k*256+c) || '', L0 = c === c0, R0 = c === c1-1, name = 'bal_'+(st || kind)+(L0 && R0 ? '_1' : L0 ? '_l' : R0 ? '_r' : '_m'), m = this.M[name]; if (!m) continue; const sp = m.span || [-1.6,1.6], a = c*W+(L0 ? .08 : 0), e = (c+1)*W-(R0 ? .08 : 0), sx = (e-a)/(sp[1]-sp[0]); wall(f, name, a-sp[0]*sx, y, sx, st ? (B.fh-.05)/3.2 : 1, kind === 'french' || kind === 'stone' ? 1 : d/1.2, st ? main : front, 0, st ? lamp(f, k, c) : (f.cells[((k-1)*f.cols+c)*4+3]>>4) === 15 && k > 1 ? lamp(f, k-1, c) | 4096 : 0); if (st) continue; if ((lamp(f, k, c)&15) === 15) wall(f, 'wall_lamp', a+(h0 => h0 < .5 ? .30 : W-.45)(hash(B.id*3+k, c+f.k)), y+1.95);
        const h = hash(B.id*61+k*29+c*3, f.k+50), h2 = hash(B.id*43+k*19+c*5, f.k+60), p = clean ? .30 : .42; if (h < p && d > 1.05) { const it = h2 < .30 ? 'plants_a' : h2 < .46 ? 'plants_b' : h2 < .60 ? 'plants_c' : h2 < .72 ? 'plants_d' : h2 < .86 ? 'balcony_set' : 'laundry_rack', u = on(f, (c+.5)*W+(h/p-.5)*W*.35, it === 'balcony_set' ? .05 : d-.68); put(it, u[0], y, u[1], Math.atan2(u[2], u[3]), 1, 1, 1); } else if (h > .965 && (kind === 'solid' || kind === 'curve' || kind === 'block')) { const u = on(f, (c+.5)*W, d); put('laundry_a', u[0], y+.05, u[1], Math.atan2(u[2], u[3]), 1, 1, 1); }
        if (!B.pres && !clean && h2 > .90) wall(f, 'ac_split_b', a+.55, y+1.55);
      }
    }
    yield;
    // entrance and shop fronts: real rooms behind real openings
    const S = this.plate(B); for (const o of b.fronts(B, P)) { group(o.f); const n = o.name, col = o.shop ? pack([[.20,.21,.22],[.86,.86,.84],[.30,.19,.12],[.12,.26,.22],[.42,.13,.10]][Math.floor(hash(o.f.unit ? o.f.units[Math.max(0, o.f.unit[o.c])]?.id ?? B.id : B.id*3+o.c, 88)*5)]) : n === 'door_wood' ? pack([.34,.21,.12]) : wc; wall(o.f, n, o.t, 0, o.sx, o.sy, 1, col, 0, lamp(o.f, 0, o.c)); if (!o.shop) { if (n !== 'door_office') wall(o.f, 'wall_lamp', clamp(o.t-(n === 'door_wood' ? 1.25 : 1.55*o.sx), .2, o.f.L-.2), 2.15); const p = on(o.f, clamp(o.t+(n === 'door_wood' ? 1.25 : n === 'door_bauhaus' ? 1.32 : 1.45*o.sx), .3, o.f.L-.3), n === 'door_block' ? .10 : .02); if (S >= 0) D.plate = [p[0], 2.05+Y0, p[1], Math.atan2(p[2], p[3]), .34, .25, S]; if (B.f > 3 && hash(B.id, 99) < .4) wall(o.f, 'camera_dome', o.t-1.2, 2.72); } }
    const at = lob?.lobby; if (at && door) { group(door.f); const yaw = Math.atan2(at.nx, at.nz), p = at.at; put('door_pilotis', p[0], 0, p[1], yaw, at.sx, at.sy, Math.min(1, (at.d-.06)/3), wc, 12); if (S >= 0) D.plate = [p[0]+at.nz*1.35+at.nx*.09, 1.95+Y0, p[1]-at.nx*1.35+at.nz*.09, yaw, .34, .25, S]; }
    yield;
    // roof
    const items = B.tower ? [] : b.roofItems(B, P); if (items.length) { const y = B.h-B.par+.05; G.push(g = { nx:0, nz:0, x:B.x, z:B.z, roof:true, top:Y0+B.h, a:[] }); for (const i of items) { const h = hash(Math.round(i.x*10), Math.round(i.z*10)), C = Math.cos(i.yaw), S = Math.sin(i.yaw);
      if (i.k === 2) put(i.w > 1.5 ? 'heater_double' : h < (clean ? .5 : .06) ? 'heater_modern' : 'heater', i.x, y, i.z, i.yaw, 1, 1, 1); else if (i.k === 3) { if (i.w > 1.7) put('roof_ac_big', i.x, y, i.z, i.yaw, i.w/2.3, 1, 1); else put(h < .3 ? 'vent_mushroom' : 'roof_ac_row', i.x, y, i.z, i.yaw, h < .3 ? 1 : i.w/3, 1, 1); } else if (i.k === 4) put('pergola', i.x, y, i.z, i.yaw, i.w/3.2, 1, i.d/3.3);
      else if (i.k === 5) { const m = Math.max(1, Math.round(i.d/2)), u = Math.max(1, Math.round(i.w/3.2)); for (let a = 0; a < m; a++) for (let b = 0; b < u; b++) { const A = (b+.5-u/2)*i.w/u, Z = (a+.5-m/2)*i.d/m; put('pv_row', i.x+A*C+Z*S, y, i.z-A*S+Z*C, i.yaw, i.w/u/3.2, 1, 1); } }
      else if (i.k === 1) { put('stairhouse_door', i.x+S*(i.d/2+.02), y, i.z+C*(i.d/2+.02), i.yaw, 1, 1, 1); if (h < .6) put('antenna_mast', i.x-S*i.d*.3, y+i.h+.1, i.z-C*i.d*.3, i.yaw, 1, 1, 1); if (h > .55) put('water_tank', i.x+C*(i.w/2+1.3), y, i.z-S*(i.w/2+1.3), i.yaw, 1, 1, 1); } } }
    D.G = G.filter(g => (g.n = g.a.length/S9) > 0); for (const g of D.G) g.a = new Float32Array(g.a); D.wear = Math.round(clamp(B.wear)*255); return D;
  }
  /** all parts of one building in one geometry. index = sides 1..m, once more sides 1..m (so any run of neighbouring sides is one draw range), shadow list */
  *bake(D, lod) {
    const { p, n, c, l, t, a, ix } = this.K, lv = this.lv, G = D.G, m = G.length; let nv = 0, ni = 0, ns = 0;
    for (const g of G) for (let i = 0; i < g.n; i++) { const id = g.a[i*S9]*2, L = lv[id+lod]; if (lod && L.small) continue; nv += L.v; ni += L.i; if (L.cast) { if (lod) ns += L.g; else { nv += lv[id+1].v; ns += lv[id+1].g; } } }
    if (!ni) return NONE; const P = new Float32Array(nv*3), N = new Int8Array(nv*4), C = new Uint8Array(nv*4), A = new Uint8Array(nv*4), I = nv > 65535 ? new Uint32Array(ni*2+ns) : new Uint16Array(ni*2+ns), off = new Uint32Array(m+1); let v = 0, k = 0, s = ni*2, work = 0;
    const put = (L, q, o) => {
      const X = q[o+1], Y = q[o+2], Z = q[o+3], cy = Math.cos(q[o+4]), sy = Math.sin(q[o+4]), ax = q[o+5]*.001, ay = q[o+6]*.001, az = q[o+7]*.001, w = q[o+8], r = (w%256)/255, g = (Math.floor(w/256)%256)/255, b = Math.floor(w/65536)/255, K = 196/255, bx = .001/ax, by = .001/ay, bz = .001/az, st = q[o+9], rn = st ? st>>4&255 : Math.floor(hash(X*7, Z*7+Y)*255), cl = (L.clear ? 1 : 0) | (st&4096 ? 2 : 0) | (st&15) << 4, wr = D.wear, v0 = v;
      for (let i = L.v0, e = L.v0+L.v; i < e; i++, v++) {
        const j = i*3, v3 = v*3, v4 = v*4, x = p[j]*ax, z = p[j+2]*az; P[v3] = x*cy+z*sy+X; P[v3+1] = p[j+1]*ay+Y; P[v3+2] = z*cy-x*sy+Z;
        const nx = n[j]*bx, ny = n[j+1]*by, nz = n[j+2]*bz, q = 127/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1); N[v4] = (nx*cy+nz*sy)*q; N[v4+1] = ny*q; N[v4+2] = (nz*cy-nx*sy)*q;
        if (t[i] === 1) { C[v4] = c[j]*r; C[v4+1] = c[j+1]*g; C[v4+2] = c[j+2]*b; } else { C[v4] = c[j]*K; C[v4+1] = c[j+1]*K; C[v4+2] = c[j+2]*K; } C[v4+3] = a[i]; A[v4] = l[i]; A[v4+1] = wr; A[v4+2] = rn; A[v4+3] = cl;
      } return v0; };
    for (let j = 0; j < m; j++) { const g = G[j], q = g.a, base = new Uint32Array(g.n); off[j] = k;
      for (let i = 0; i < g.n; i++) { const o = i*S9, id = q[o]*2, L = lv[id+lod]; if (lod && L.small) continue; const u = base[i] = put(L, q, o), e = L.i0+(L.clear ? L.g : L.i); for (let x = L.i0; x < e; x++) I[k++] = ix[x]+u; if (L.cast) { const R = lv[id+1], w = lod ? u : put(R, q, o); for (let x = R.i0, y = R.i0+R.g; x < y; x++) I[s++] = ix[x]+w; } if ((work += L.v) > 2500) { work = 0; yield; } }
      for (let i = 0; i < g.n; i++) { const L = lv[q[i*S9]*2+lod]; if (L.clear && !(lod && L.small)) for (let x = L.i0+L.g, e = L.i0+L.i; x < e; x++) I[k++] = ix[x]+base[i]; } }
    off[m] = k; I.copyWithin(ni, 0, ni); yield;
    const geo = new THREE.BufferGeometry(), at = (name, arr, size, nm) => { const b = new THREE.BufferAttribute(arr, size, nm); b.onUpload(function() { this.array = null; }); return name ? geo.setAttribute(name, b) : geo.setIndex(b); }; at('position', P, 3, false); at('normal', N, 4, true); at('color', C, 4, true); at('aK', A, 4, false); at('', I, 1, false);
    const B = D.B, r = Math.hypot(B.bb[2]-B.bb[0], B.bb[3]-B.bb[1], B.h+4)/2+2.5; geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(B.x, B.y0+B.h/2+1, B.z), r); const o = new THREE.Mesh(geo, this.mat), M = { o, geo, off, m, ni, ns, start:0, count:ni, bytes:nv*24+I.byteLength };
    o.matrixAutoUpdate = false; o.renderOrder = 1001; o.receiveShadow = true; o.castShadow = ns > 0; o.customDepthMaterial = this.dep; o.onBeforeShadow = () => geo.setDrawRange(ni*2, ns); o.onBeforeRender = () => geo.setDrawRange(M.start, M.count); o.visible = false; o.name = 'fac'+B.id; this.group.add(o); return M;
  }
  *work(e, near) { e.D ||= yield* this.dress(e.B); if (near) e.near = yield* this.bake(e.D, 0); else e.far = yield* this.bake(e.D, 1); }
  drop(M) { if (M?.o) { this.group.remove(M.o); M.geo.dispose(); } }
  // -------------------------------------------------------------------------------------------- every frame
  update(cam, dt = 0, force = false) {
    if (this.game.sky) this.b.evening(this.game.sky.hours); if (!this.K) return; const c = cam.position || cam, x = c.x, y = c.y, z = c.z, l = this.last, go = force || !l || Math.hypot(x-l[0], y-l[1], z-l[2]) > 1.2; if (go) { this.last = [x, y, z]; this.scan(x, y, z); }
    const t0 = performance.now(), lim = force ? 1e9 : this.budget; let fresh = go; while (this.jobs.length && performance.now()-t0 < lim) { const j = this.jobs[0], e = j.e, k = j.near ? 'g0' : 'g1'; e[k] ||= this.work(e, j.near); if (e[k].next().done) { e[k] = null; this.jobs.shift(); fresh = true; } } if (fresh) this.show(x, y, z);
  }
  /** which buildings are near enough, what still has to be made, what can go */
  scan(x, y, z) {
    const R = this.R1, near = [], seen = new Set(); for (let i = Math.floor((x-R)/64); i <= Math.floor((x+R)/64); i++) for (let j = Math.floor((z-R)/64); j <= Math.floor((z+R)/64); j++) for (const B of this.b.cells.get(i*4096+j) || []) { if (seen.has(B.id) || B.skip || B.lm || !B.play) continue; seen.add(B.id); const d = Math.hypot(Math.max(B.bb[0]-x, 0, x-B.bb[2]), Math.max(B.bb[1]-z, 0, z-B.bb[3]), Math.max(0, y-B.y0-B.h)); if (d < R) near.push([d, B]); }
    near.sort((a, b) => a[0]-b[0]); if (near.length > this.cap) near.length = this.cap; const ids = new Set(); this.near = near.map(([d, B]) => { let e = this.E.get(B.id); if (!e) this.E.set(B.id, e = { B }); e.d = d; ids.add(B.id); return e; });
    for (const e of this.E.values()) if (!ids.has(e.B.id)) { const B = e.B, d = Math.hypot(Math.max(B.bb[0]-x, 0, x-B.bb[2]), Math.max(B.bb[1]-z, 0, z-B.bb[3])); e.d = d; if (e.on) { e.on = false; if (e.far?.o) e.far.o.visible = false; if (e.near?.o) e.near.o.visible = false; this.b.setDressed(B, false); } if (d > R*1.35 || this.E.size > this.cap*2.2) { this.drop(e.near); this.drop(e.far); this.E.delete(B.id); } }
    for (const e of this.near) if (e.near && e.d > this.R0*1.6) { this.drop(e.near); e.near = null; }
    this.jobs = []; for (const e of this.near) { if (!e.far) this.jobs.push({ e, near:false, p:e.d }); if (!e.near && e.d < this.R0*1.12) this.jobs.push({ e, near:true, p:e.d+12 }); } this.jobs.sort((a, b) => a.p-b.p);
  }
  /** picks level and draw range of every building, hides the light version underneath, collects the number plates */
  show(x, y, z) {
    let plates = 0, tris = 0, calls = 0; for (const e of this.near) { const M = e.near?.o && e.d < this.R0*1.05 ? e.near : e.far?.o ? e.far : e.near?.o ? e.near : null; for (const q of [e.near, e.far]) if (q?.o) q.o.visible = q === M; if (!M) continue; if (!e.on) { e.on = true; this.b.setDressed(e.B, true); }
      const G = e.D.G, m = M.m, vis = i => { const g = G[i%m]; return g.roof ? y > g.top-3 || e.d > (g.top-y)*2 : g.bent || (x-g.x)*g.nx+(z-g.z)*g.nz > -1.7; }; let best = 0, bi = 0, len = 0; for (let i = 0; i < 2*m; i++) { if (vis(i)) len = 0; else if (++len > best && len <= m) { best = len; bi = i+1; } } const s = bi%m, n = m-best, O = M.off; M.start = O[s]; M.count = n <= 0 ? 0 : s+n <= m ? O[s+n]-O[s] : O[m]-O[s]+O[s+n-m]; tris += M.count/3; calls++;
      if (M === e.near && e.D.plate && plates < this.pMax) this.pArr.set(e.D.plate, plates++*8); }
    this.pMesh.geometry.instanceCount = plates; this.pMesh.visible = plates > 0; if (plates) this.pBuf.needsUpdate = true; let bytes = 0; for (const e of this.E.values()) bytes += (e.near?.bytes || 0)+(e.far?.bytes || 0); this.stats = { near:this.near.length, tris:Math.round(tris), calls, jobs:this.jobs.length, MB:+(bytes/1e6).toFixed(1) };
  }
}
