// Streets, pavements, squares, boulevards, trench, bridges, kerbs and painted markings.
import { THREE, U, Q, std, lit, Geo, GLSL_PARS } from '../render/shared.js';
import { hash } from '../core/util.js';
const CH = 256;                                                              // render chunk size in metres
export const ORIGIN = 0;
/** the "world" material: picks one of 32 surface materials per vertex, mapped in world space */
export function worldMaterial(tex, opt = {}) {
  const metres = new Float32Array(32); tex.info.forEach(m => metres[m.i] = 1 / m.metres);
  return std({ color:0xffffff, vertexColors:true, side: opt.double ? THREE.DoubleSide : THREE.FrontSide, ...(opt.mat || {}) }, {
    uniforms:{ mC:{value:tex.c}, mN:{value:tex.n}, mS:{value:metres} }, under: opt.under ?? 1, indoor: opt.indoor, key:'world' + (opt.indoor || '') + (opt.key || '') + (opt.uvLocal ? 'L' : '') + (opt.inst ? 'I' : ''), defs: { ...(opt.uvLocal ? { UVL:1 } : {}), ...(opt.defs || {}) },
    vs:`${opt.inst ? 'attribute vec4 aI;' : ''} attribute float aL; flat varying int vL; varying vec3 vW; varying vec3 vWn; ${opt.uvLocal ? 'varying vec2 vUvL;' : ''}`,
    vmain:`${opt.inst ? 'vColor.rgb*=aI.rgb;' : ''} vL=int(aL+.5); { vec4 w4=vec4(transformed,1.); vec3 wn=normal;
     #ifdef USE_INSTANCING
      w4=instanceMatrix*w4; wn=mat3(instanceMatrix)*wn;
     #endif
     vW=(modelMatrix*w4).xyz; vWn=normalize(mat3(modelMatrix)*wn); } ${opt.uvLocal ? 'vUvL=uv;' : ''}`,
    fs:`uniform mediump sampler2DArray mC,mN; uniform float mS[32]; flat varying int vL; varying vec3 vW; varying vec3 vWn; vec4 gNm; vec3 gT,gB; ${opt.uvLocal ? 'varying vec2 vUvL;' : ''}
     vec2 wuv(out vec3 T,out vec3 B){ vec3 a=abs(vWn); 
      #ifdef UVL
       vec3 dp1=dFdx(vW),dp2=dFdy(vW); vec2 d1=dFdx(vUvL),d2=dFdy(vUvL); vec3 q2=cross(dp2,vWn),q1=cross(vWn,dp1); T=normalize(q2*d1.x+q1*d2.x+vec3(1e-6,0.,0.)); B=normalize(q2*d1.y+q1*d2.y+vec3(0.,1e-6,0.)); return vUvL;
      #endif
      if(a.y>.55){T=vec3(1.,0.,0.);B=vec3(0.,0.,-1.);return vec2(vW.x,-vW.z);} vec3 h=normalize(vec3(-vWn.z,0.,vWn.x)); T=-h; B=vec3(0.,1.,0.); return vec2(dot(vW,T),vW.y); }`,
    map:`{ vec2 uvw=wuv(gT,gB); int L=vL; float s=mS[L]; vec2 u1=vec2(uvw.x,-uvw.y)*s; /* row 0 of the pictures is their top */ vec4 c=texture(mC,vec3(u1,float(L))); vec4 n=texture(mN,vec3(u1,float(L)));
      float far=smoothstep(14.,60.,length(vViewPosition)); float ma=fbm(uvw*.043),mb=vnoise(uvw*.31);
      if(L<8||L==19||L==32){ vec2 u2=mat2(.788,-.616,.616,.788)*uvw*s*.37+.37; vec3 c2=texture(mC,vec3(u2,float(L))).rgb; if(L<2||L>4) c.rgb=mix(c.rgb,c2,.42+.2*far); }
      if(L==0||L==1){ c.rgb*=vec3(1.42,1.38,1.32); float w=smoothstep(.52,.75,fbm(uvw*.11+7.)); c.rgb*=mix(1.,.80,w)*(.90+.26*ma); c.rgb=mix(c.rgb,c.rgb*vec3(1.05,1.02,.97),mb); }
      else if(L==6){ float g=dot(c.rgb,vec3(.3,.59,.11)); float dry=smoothstep(.38,.72,fbm(uvw*.075+11.)); c.rgb=mix(c.rgb,g*mix(vec3(1.02,1.16,.52),vec3(1.42,1.20,.66),dry),.62)*(1.12+.30*ma); }
      else if(vWn.y>.5&&L<8) c.rgb*=.86+.28*ma-.06*smoothstep(.6,.85,mb);
      else if(L==8) c.rgb*=.80+.34*fbm(vec2(uvw.x*.25,uvw.y*.07))-.10*smoothstep(.55,.8,vnoise(vec2(uvw.x*2.1,uvw.y*.12)));
      diffuseColor.rgb*=c.rgb; gNm=n; 
      #ifndef INDOOR
       if(uWet>.01&&vWn.y>.7){ float pud=smoothstep(.56,.70,fbm(uvw*.16+3.)+uWet*.17-.12*float(L>5&&L<8)); float wt=uWet*(L==6?.35:1.); diffuseColor.rgb*=mix(1.,.56,wt); gNm.b=mix(gNm.b,.34,wt*.75); gNm.b=mix(gNm.b,.045,pud*uWet); gNm.rg=mix(gNm.rg,vec2(.5),pud*uWet); }
      #endif
    }`,
    rough:`roughnessFactor=clamp(gNm.b,.04,1.);`,
    normal: Q.normals ? `{ vec3 tn=vec3(gNm.rg*2.-1.,1.); tn.xy*=1.25*(1.-smoothstep(25.,90.,length(vViewPosition))); vec3 wn=normalize(vWn*(gl_FrontFacing?1.:-1.)); vec3 nn=normalize(gT*tn.x+gB*tn.y+wn); normal=normalize((viewMatrix*vec4(nn,0.)).xyz); }` : '',
  });
}
export class Ground {
  constructor(city, tex, R) { this.city = city; this.group = new THREE.Group(); this.group.name = 'ground'; R.scene.add(this.group); this.mat = worldMaterial(tex); this.matD = worldMaterial(tex, { double:true, key:'D' }); this.tex = tex; this.tiles = this.decode(); this.raster(); this.meshes(); this.walls(); this.kerbs(); this.marks(); this.fences(); this.arrows(); }
  decode() {
    const b = this.city.buf, out = [], gt = b.gt; for (let k = 0; k < gt.length; k += 6) { const [i, j, v0, nv, i0, ni] = gt.subarray(k, k + 6), P = new Float32Array(nv*3), Hr = new Float32Array(nv), L = new Uint8Array(nv), ix = new Uint32Array(ni); for (let v = 0; v < nv; v++) { const x = P[v*3] = i*128 + (b.gv[(v0+v)*2] - 400) / 200, z = P[v*3+2] = -(j*128 + (b.gv[(v0+v)*2+1] - 400) / 200); Hr[v] = b.gh[v0+v] / 1000; P[v*3+1] = Hr[v] + this.city.T(x, z); L[v] = b.gl[v0+v]; } for (let t = 0; t < ni; t++) ix[t] = b.gi[i0+t]; out.push({ i, j, P, H:Hr, L, ix }); }
    return out;
  }
  // 1 m grid of surface kinds: 255 = nothing (building). bit 7 marks places that also have a lower level
  raster() {
    const [x0, y0, x1, y1] = this.city.meta.play, W = this.gw = Math.ceil(x1-x0) + 40, H = this.gh = Math.ceil(y1-y0) + 40; this.gx = x0 - 20; this.gz = -y1 - 20; const g = this.grid = new Uint8Array(W*H).fill(255);
    for (const pass of [0, 1]) for (const t of this.tiles) for (let k = 0; k < t.ix.length; k += 3) { if (t.L[t.ix[k]] === 37) continue; const a = t.ix[k]*3, b = t.ix[k+1]*3, c = t.ix[k+2]*3, P = t.P, low = (t.H[a/3]+t.H[b/3]+t.H[c/3])/3 < -.3; if (low !== !!pass) continue;
      const ax = P[a]-this.gx, az = P[a+2]-this.gz, bx = P[b]-this.gx, bz = P[b+2]-this.gz, cx = P[c]-this.gx, cz = P[c+2]-this.gz, mz = Math.max(0, Math.ceil(Math.min(az,bz,cz)-.5)), Mz = Math.min(H-1, Math.floor(Math.max(az,bz,cz)-.5)), d = (bz-cz)*(ax-cx)+(cx-bx)*(az-cz); if (Math.abs(d) < 1e-6) continue;
      for (let z = mz; z <= Mz; z++) { const pz = z+.5; let lo = 1e9, hi = -1e9; for (const [px,pz0,qx,qz] of [[ax,az,bx,bz],[bx,bz,cx,cz],[cx,cz,ax,az]]) if ((pz0<=pz&&qz>pz)||(qz<=pz&&pz0>pz)) { const x = px+(pz-pz0)/(qz-pz0)*(qx-px); lo = Math.min(lo,x); hi = Math.max(hi,x); } for (let x = Math.max(0, Math.ceil(lo-.5)); x < Math.min(W, hi-.5); x++) { const o = z*W+x; if (pass === 0 && low) continue; if (pass === 1 && !low) continue; g[o] = pass ? (g[o] === 255 ? t.L[t.ix[k]] : g[o]) : t.L[t.ix[k]]; } } }
  }
  /** surface type under a wheel or foot (index of SURFACE in data/vehicles.js) */
  surfaceAt(x, y, z) { const c = this.surface(x, z); return c === 255 ? 0 : c; }
  surface(x, z) { const i = Math.floor(x-this.gx), j = Math.floor(z-this.gz); return i < 0 || j < 0 || i >= this.gw || j >= this.gh ? 255 : this.grid[j*this.gw+i]; }
  meshes() {
    const map = new Map(); for (const t of this.tiles) { const k = Math.floor(t.i/2) + ',' + Math.floor(t.j/2); (map.get(k) || map.set(k, []).get(k)).push(t); }
    this.chunks = [];
    for (const [k, ts] of map) {
      let nv = 0, ni = 0; for (const t of ts) { nv += t.L.length; ni += t.ix.length; } const P = new Float32Array(nv*3), N = new Float32Array(nv*3), L = new Uint8Array(nv), C = new Uint8Array(nv*3), I = new Uint32Array(ni); let v0 = 0, i0 = 0;
      for (const t of ts) { P.set(t.P, v0*3); L.set(t.L, v0); for (let a = 0; a < t.ix.length; a++) I[i0+a] = t.ix[a]+v0; v0 += t.L.length; i0 += t.ix.length; }
      const HH = new Float32Array(nv); { let o = 0; for (const t of ts) { HH.set(t.H, o); o += t.L.length; } }
      for (let a = 0; a < ni; a += 3) { const i0 = I[a], i1 = I[a+1], i2 = I[a+2], q = i0*3, r = i1*3, s = i2*3; if (Math.abs(HH[i0]-HH[i1]) + Math.abs(HH[i0]-HH[i2]) < .004) { if (P[q+2]*0 === 0) { const f = (P[r+2]-P[q+2])*(P[s]-P[q])-(P[r]-P[q])*(P[s+2]-P[q+2]) > 0 ? 1 : -1; for (const e of [q,r,s]) { const n = this.city.normal(P[e], P[e+2]); N[e] += n[0]*f; N[e+1] += n[1]*f; N[e+2] += n[2]*f; } } continue; }
        const ux = P[r]-P[q], uy = P[r+1]-P[q+1], uz = P[r+2]-P[q+2], vx = P[s]-P[q], vy = P[s+1]-P[q+1], vz = P[s+2]-P[q+2]; let x = uy*vz-uz*vy, y = uz*vx-ux*vz, z = ux*vy-uy*vx; const m = Math.hypot(x,y,z)||1; x /= m; y /= m; z /= m; for (const e of [q,r,s]) { N[e] += x; N[e+1] += y; N[e+2] += z; } }
      for (let v = 0; v < nv; v++) { const m = Math.hypot(N[v*3], N[v*3+1], N[v*3+2]) || 1; N[v*3] /= m; N[v*3+1] /= m; N[v*3+2] /= m; const l = L[v]; let c = [255,255,255]; if (l === 32) { L[v] = 0; c = [214,108,78]; } else if (l === 33) { L[v] = 25; c = [255,255,255]; } else if (l === 34) { L[v] = 8; c = [208,202,190]; } else if (l === 7) c = [235,214,186]; else if (l === 35) { L[v] = 1; c = [232,228,222]; } else if (l === 36) { L[v] = 13; c = [60,110,120]; } else if (l === 37) { L[v] = 8; c = [96,92,84]; } C.set(c, v*3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3, true)); g.setAttribute('aL', new THREE.BufferAttribute(L, 1)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; m.matrixAutoUpdate = false; this.group.add(m); this.chunks.push(m);
    }
  }
  chunked(add) { // helper: distribute geometry builders over chunks
    const m = new Map(); return { at:(x, z) => { const k = Math.floor(x/CH)*4096 + Math.floor(z/CH); let g = m.get(k); if (!g) m.set(k, g = new Geo()); return g; }, all:() => [...m.values()] };
  }
  walls() {
    const b = this.city.buf, w = b.walls, B = this.chunked(), col = [new Geo()]; this.wallTris = [];
    for (let k = 0; k < b.wallk.length; k++) { let [x0,y0,x1,y1,b0,t0,b1,t1] = w.subarray(k*8, k*8+8); const kind = b.wallk[k], z0 = -y0, z1 = -y1, L = Math.hypot(x1-x0, z1-z0); if (L < .05) continue; { const p = this.city.T(x0, z0), q = this.city.T(x1, z1); b0 += p; t0 += p; b1 += q; t1 += q; } const g = B.at(x0, z0), nx = -(z1-z0)/L, nz = (x1-x0)/L;
      if (kind === 2) { const t = .11, c = [.93,.92,.90], X = (x, z, s, y) => [x+nx*t*s, y, z+nz*t*s]; g.quad(X(x0,z0,1,b0),X(x1,z1,1,b1),X(x1,z1,1,t1),X(x0,z0,1,t0),c,8); g.quad(X(x1,z1,-1,b1),X(x0,z0,-1,b0),X(x0,z0,-1,t0),X(x1,z1,-1,t1),c,8); g.quad(X(x0,z0,1,t0),X(x1,z1,1,t1),X(x1,z1,-1,t1),X(x0,z0,-1,t0),c,8);
        this.wallTris.push([X(x0,z0,1,b0),X(x1,z1,1,b1),X(x1,z1,1,t1),X(x0,z0,1,t0)],[X(x1,z1,-1,b1),X(x0,z0,-1,b0),X(x0,z0,-1,t0),X(x1,z1,-1,t1)],[X(x0,z0,1,t0),X(x1,z1,1,t1),X(x1,z1,-1,t1),X(x0,z0,-1,t0)]); }
      else { const c = kind === 3 ? [.86,.86,.84] : [.80,.79,.76], q = [[x0,b0,z0],[x1,b1,z1],[x1,t1,z1],[x0,t0,z0]]; g.quad(...q, c, 8); this.wallTris.push(q); } }
    for (const g of B.all()) { const m = new THREE.Mesh(g.build(), this.matD); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; this.group.add(m); }
  }
  kerbs() { // painted Israeli kerbs: red-white no stopping, blue-white paid parking, grey elsewhere
    const b = this.city.buf, B = new Map(); let o = 0; const H = .145, Wd = .16;
    const mat = std({ vertexColors:true, roughness:.85 }, { key:'kerb', uniforms:{ mC:{value:this.tex.c}, mN:{value:this.tex.n} }, vs:`varying vec2 vK; varying vec3 vWp;`, vmain:`vK=uv; vWp=transformed;`, fs:`uniform mediump sampler2DArray mC; varying vec2 vK; varying vec3 vWp;`,
      map:`{ vec3 k=texture(mC,vec3(vWp.xz*.33+vWp.y,8.)).rgb; float st=step(.5,fract(vK.x*.5)); float wear=smoothstep(.62,.36,vnoise(vWp.xz*7.)*.6+vnoise(vWp.xz*1.3)*.5+.10); vec3 paint=vK.y<.5?vec3(1.):vK.y<1.5?mix(vec3(.93),vec3(.10,.27,.62),st):vK.y<2.5?mix(vec3(.93),vec3(.70,.10,.09),st):vec3(1.); float j=smoothstep(.0,.03,abs(fract(vK.x)-.5)-.47); float on=step(.5,vK.y); vec3 cc=mix(k*1.05,paint*(.72+.3*k),on*wear); diffuseColor.rgb*=cc*(1.-.45*j); }` });
    const rr = this.city.graph;
    for (let k = 0; k < b.cn.length; k++) { const n = b.cn[k]; let s = 0; for (let i = 0; i < n-1; i++) { const x0 = b.cv[(o+i)*2]/20, z0 = -b.cv[(o+i)*2+1]/20, x1 = b.cv[(o+i+1)*2]/20, z1 = -b.cv[(o+i+1)*2+1]/20, L = Math.hypot(x1-x0, z1-z0); if (L < .02) continue; const key = Math.floor(x0/CH)*4096+Math.floor(z0/CH); let g = B.get(key); if (!g) B.set(key, g = new Geo());
        // which side is the pavement?
        const mx = (x0+x1)/2, mz = (z0+z1)/2; let nx = -(z1-z0)/L, nz = (x1-x0)/L; const S = (a) => { const q = this.surface(mx+nx*a, mz+nz*a); return q === 0 || q === 1 ? 0 : 1; }; if (S(.9) < S(-.9)) { nx = -nx; nz = -nz; }
        const kind = L < 4 ? 0 : rr ? rr.kerbPaint(mx, mz) : 0; const e = Wd, Ya = this.city.T(x0, z0), Yb = this.city.T(x1, z1), A = [x0-nx*.02, Ya-.03, z0-nz*.02], D = [x1-nx*.02, Yb-.03, z1-nz*.02], A2 = [x0, Ya+H, z0], D2 = [x1, Yb+H, z1], A3 = [x0+nx*e, Ya+H, z0+nz*e], D3 = [x1+nx*e, Yb+H, z1+nz*e], uv = [s, kind, s+L, kind], flip = (z1-z0)*nx-(x1-x0)*nz > 0;
        if (flip) { g.quad(D, A, A2, D2, [1,1,1], 0, [s+L,kind,s,kind]); g.quad(D2, A2, A3, D3, [1,1,1], 0, [s+L,kind,s,kind]); } else { g.quad(A, D, D2, A2, [1,1,1], 0, uv); g.quad(A2, D2, D3, A3, [1,1,1], 0, uv); } s += L; } o += n; }
    for (const g of B.values()) { const m = new THREE.Mesh(g.build(), mat); m.receiveShadow = true; m.matrixAutoUpdate = false; this.group.add(m); }
  }
  marks() {
    const b = this.city.buf, M = b.marks, B = new Map();
    const mat = std({ color:0xffffff, roughness:.62, transparent:true, polygonOffset:true, polygonOffsetFactor:-3, polygonOffsetUnits:-6, depthWrite:false }, { key:'marks', vs:`varying vec2 vK; varying vec3 vWp; varying float vD2; flat varying float vKk; flat varying float vLl; attribute vec3 aK;`, vmain:`vK=uv; vWp=transformed; vKk=aK.x; vLl=aK.y; vD2=aK.z;`, fs:`varying vec2 vK; varying vec3 vWp; varying float vD2; flat varying float vKk; flat varying float vLl;`,
      map:`{ float a=1.; vec3 col=vec3(.80,.80,.78); if(vKk>.5&&vKk<1.5) a=step(fract((vK.x+vD2)/9.),.34); else if(vKk>1.5&&vKk<2.5) a=step(.30,abs(vK.y-.5)); else if(vKk>3.5&&vKk<4.5) a=step(fract(vK.x/1.05+.25),.5); else if(vKk>4.5) col=vec3(.82,.62,.12);
        float w=vnoise(vWp.xz*9.)*.45+vnoise(vWp.xz*2.1)*.40+vnoise(vWp.xz*.35)*.32; a*=1.-smoothstep(.62,.86,w)*(vKk>3.5&&vKk<4.5?1.:.8); a*=.90; if(a<.03) discard; diffuseColor=vec4(col*(.78+.25*vnoise(vWp.xz*23.)),a); }` });
    for (let k = 0; k < M.length; k += 7) { const [x0,y0,x1,y1,w,kind,d] = M.subarray(k, k+7), z0 = -y0, z1 = -y1, L = Math.hypot(x1-x0, z1-z0); if (L < .05) continue; const W = kind === 2 ? .34 : w, nx = -(z1-z0)/L*W/2, nz = (x1-x0)/L*W/2; const key = Math.floor(x0/CH)*4096+Math.floor(z0/CH); let g = B.get(key); if (!g) B.set(key, g = { p:[], u:[], k:[], i:[] });
      const la = this.markY(x0, z0), lb = Math.abs(la) < .05 && L < 14 ? la : this.markY(x1, z1);
      for (const q of W > .3 ? this.city.split([[x0+nx,z0+nz,0,0],[x1+nx,z1+nz,L,0],[x1-nx,z1-nz,L,1],[x0-nx,z0-nz,0,1]]) : [[[x0+nx,z0+nz,0,0],[x1+nx,z1+nz,L,0],[x1-nx,z1-nz,L,1],[x0-nx,z0-nz,0,1]]]) { const o = g.p.length/3; for (const p of q) { g.p.push(p[0], this.city.T(p[0], p[1]) + la + (lb-la)*p[2]/L + .012, p[1]); g.u.push(p[2], p[3]); g.k.push(kind, L, d); } for (let i = 1; i < q.length-1; i++) g.i.push(o, o+i, o+i+1); } }
    for (const g of B.values()) { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(g.p), 3)); const n = new Float32Array(g.p.length); for (let i = 1; i < n.length; i += 3) n[i] = 1; q.setAttribute('normal', new THREE.BufferAttribute(n, 3)); q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.u), 2)); q.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(g.k), 3)); q.setIndex(g.i); const m = new THREE.Mesh(q, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = 1; this.group.add(m); }
  }
  /** front garden walls, railings and hedges along the plots, and hoardings round building sites; collected per chunk */
  fences() {
    const F = this.city.buf.fn, B = new Map(), at = (x, z) => { const k = Math.floor(x/CH)*4096+Math.floor(z/CH); let g = B.get(k); if (!g) B.set(k, g = [new Geo(), new Geo()]); return g; }, T = (x, z) => this.city.T(x, z); this.fenceTris = [];
    const seg = (x0, z0, x1, z1, fn) => { const c = this.city.crease(x0, z0, x1, z1); for (let i = 1; i < c.length; i++) { const a = [x0+(x1-x0)*c[i-1], z0+(z1-z0)*c[i-1]], b = [x0+(x1-x0)*c[i], z0+(z1-z0)*c[i]]; fn(a, b, T(...a), T(...b)); } };
    // sloping box between two points: lo/hi above ground, half width w, offset o to the side
    const slab = (g, a, b, ya, yb, lo, hi, w, col, l, nx, nz, ends) => { const P = (p, y, s) => [p[0]+nx*w*s, y, p[1]+nz*w*s]; g.quad(P(a,ya+lo,1),P(b,yb+lo,1),P(b,yb+hi,1),P(a,ya+hi,1),col,l); g.quad(P(b,yb+lo,-1),P(a,ya+lo,-1),P(a,ya+hi,-1),P(b,yb+hi,-1),col,l); g.quad(P(a,ya+hi,1),P(b,yb+hi,1),P(b,yb+hi,-1),P(a,ya+hi,-1),col,l); if (ends) { g.quad(P(a,ya+lo,-1),P(a,ya+lo,1),P(a,ya+hi,1),P(a,ya+hi,-1),col,l); g.quad(P(b,yb+lo,1),P(b,yb+lo,-1),P(b,yb+hi,-1),P(b,yb+hi,1),col,l); } };
    for (let k = 0; k < F.length; k += 6) {
      const x0 = F[k], z0 = -F[k+1], x1 = F[k+2], z1 = -F[k+3], h = F[k+4], kind = F[k+5], L = Math.hypot(x1-x0, z1-z0); if (L < .15) continue; const nx = -(z1-z0)/L, nz = (x1-x0)/L, [g, m] = at(x0, z0), j = hash(k, 3)*.16, wall = [[.98,.94,.86],[.94,.92,.88],[.90,.84,.74],[1,.98,.95]][k/6%4].map(v => v-j), hd = [.62+j*1.6,.80+j,.50+j];
      seg(x0, z0, x1, z1, (a, b, ya, yb) => { if (kind < 2) { slab(g, a, b, ya, yb, -.15, h, .09, wall, 9, nx, nz, 1); slab(g, a, b, ya, yb, h, h+.05, .125, [.88,.86,.82], 8, nx, nz, 1); } if (kind === 1) slab(g, a, b, ya, yb, h-.1, h+.55+j, .27, hd, 21, nx, nz, 1); if (kind === 3) slab(g, a, b, ya, yb, .05, h, .34, hd, 21, nx, nz, 1);
        if (kind === 2) { slab(g, a, b, ya, yb, -.15, .32, .08, wall, 9, nx, nz, 1); for (const y of [.42, h-.04]) m.bar([a[0],ya+y,a[1]],[b[0],yb+y,b[1]],.02,[.16,.18,.17],26,4); const n = Math.max(1, Math.round(Math.hypot(b[0]-a[0], b[1]-a[1])/.16)); for (let i = 0; i < n; i++) { const t = (i+.5)/n, x = a[0]+(b[0]-a[0])*t, z = a[1]+(b[1]-a[1])*t, y = ya+(yb-ya)*t; m.bar([x,y+.34,z],[x,y+h+.05,z],.009,[.16,.18,.17],26,3); } }
        this.fenceTris.push([[a[0],ya-.2,a[1]],[b[0],yb-.2,b[1]],[b[0],yb+Math.max(h,.5),b[1]],[a[0],ya+Math.max(h,.5),a[1]]]); });
    }
    // building sites: corrugated hoarding with a coloured band
    for (const ring of this.city.meta.constr || []) { const c = [[.80,.84,.86],[.30,.48,.66],[.86,.87,.85],[.35,.55,.42]][ring.length%4]; for (let i = 0; i < ring.length-1; i++) { const x0 = ring[i][0], z0 = -ring[i][1], x1 = ring[i+1][0], z1 = -ring[i+1][1], L = Math.hypot(x1-x0, z1-z0); if (L < .5) continue; const nx = -(z1-z0)/L, nz = (x1-x0)/L, [g] = at(x0, z0); seg(x0, z0, x1, z1, (a, b, ya, yb) => { slab(g, a, b, ya, yb, -.1, 2.35, .03, c, 20, nx, nz, 0); slab(g, a, b, ya, yb, 2.35, 2.42, .05, [.5,.5,.5], 26, nx, nz, 0); this.fenceTris.push([[a[0],ya-.2,a[1]],[b[0],yb-.2,b[1]],[b[0],yb+2.4,b[1]],[a[0],ya+2.4,a[1]]]); }); } }
    for (const [g, m] of B.values()) for (const [q, near] of [[g, 0], [m, 1]]) if (q.count) { const o = new THREE.Mesh(q.build(), this.mat); o.castShadow = o.receiveShadow = true; o.geometry.computeBoundingSphere(); o.userData.far = near ? 190 : 900; this.group.add(o); (this.lod ||= []).push(o); }
  }
  /** lane arrows from the aerial photo: 0 ahead 1 left 2 right 3 ahead+left 4 ahead+right 5 left+right */
  arrows() {
    const A = this.city.buf.ar; if (!A || !A.length) return; const P = [], I = [], T = (x, z) => this.city.T(x, z)+this.markY(x, z)+.013;
    const shaft = [[-.075,0],[.075,0],[.075,3.0],[-.075,3.0]], head = [[-.30,3.0],[.30,3.0],[0,4.4]], side = s => [[[s*.07,1.35],[s*.75,2.15],[s*.75,2.35],[s*.0,1.62]],[[s*.62,1.80],[s*1.25,2.55],[s*.62,2.75]]];
    for (let k = 0; k < A.length; k += 4) { const x = A[k], z = -A[k+1], d = A[k+2], t = A[k+3], fx = Math.cos(d), fz = -Math.sin(d), parts = [shaft]; if (t === 0 || t === 3 || t === 4) parts.push(head); if (t === 1 || t === 3 || t === 5) parts.push(...side(1)); if (t === 2 || t === 4 || t === 5) parts.push(...side(-1)); for (const p of parts) { const o = P.length/3; for (const [u, v] of p) { const X = x+fx*(v-2.2)+fz*u, Z = z+fz*(v-2.2)-fx*u; P.push(X, T(X, Z), Z); } for (let i = 1; i < p.length-1; i++) I.push(o, o+i, o+i+1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setIndex(I); g.computeVertexNormals(); const m = new THREE.Mesh(g, std({ color:0xe9e7df, roughness:.7, side:THREE.DoubleSide, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2 }, { key:'arrow', map:`{ vec3 w=cameraPosition-vViewPosition*mat3(viewMatrix); float q=vnoise(w.xz*11.)*.6+vnoise(w.xz*31.)*.4; if(q<.20) discard; diffuseColor.rgb*=.80+.2*q; }` })); m.receiveShadow = true; this.group.add(m);
  }
  update(p) { for (const o of this.lod || []) { const s = o.geometry.boundingSphere, d = Math.hypot(s.center.x-p.x, s.center.z-p.z)-s.radius; o.visible = d < o.userData.far; } }
  /** height of the driving surface relative to the terrain (0 on streets, down to -7 on the motorway) */
  markY(x, z) { return this.city.graph ? this.city.graph.levelAt(x, z) : 0; }
}
