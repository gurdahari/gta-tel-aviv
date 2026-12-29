// WebGL renderer, sun shadow cascades and the post-processing chain (AO, bloom, motion blur, tone mapping, grading, FXAA/sharpen).
import { THREE, U, Q } from './shared.js';
import { clamp } from '../core/util.js';
export const PRESETS = {
  low:    { scale:.72, msaa:0, shadow:[1024,1024,0], cascades:2, ao:0, bloom:1, mblur:0, aniso:2, tex:256, crowd:260, traffic:16, view:1300, detail:.55, grass:0, interiors:false, relief:0, sharpen:.35, near:34 },
  medium: { scale:.9,  msaa:0, shadow:[1536,1536,1024], cascades:3, ao:1, bloom:1, mblur:0, aniso:4, tex:512, crowd:600, traffic:26, view:1900, detail:.8, grass:.5, interiors:true, relief:10, sharpen:.3, near:42 },
  high:   { scale:1,   msaa:4, shadow:[2048,2048,2048], cascades:3, ao:1, bloom:1, mblur:1, aniso:8, tex:512, crowd:1200, traffic:36, view:2600, detail:1, grass:1, interiors:true, relief:14, sharpen:.2, near:48 },
  ultra:  { scale:1.25,msaa:4, shadow:[4096,3072,2048], cascades:3, ao:2, bloom:1, mblur:1, aniso:16, tex:512, crowd:2400, traffic:48, view:3200, detail:1.3, grass:1.4, interiors:true, relief:22, sharpen:.15, near:56 },
};
const VS = `out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const pass = (fs, uniforms, defines) => new THREE.RawShaderMaterial({ glslVersion:THREE.GLSL3, vertexShader:`precision highp float; in vec3 position; in vec2 uv; ${VS}`, fragmentShader:`precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o; ${fs}`, uniforms, defines, depthTest:false, depthWrite:false });
const DEPTH = `uniform sampler2D tDepth; uniform vec4 uProj; uniform vec2 uNF; float lin(vec2 u){ float z=texture(tDepth,u).r; return uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x)); } vec3 vpos(vec2 u){ float z=lin(u); return vec3((u*2.-1.)*uProj.xy*z,-z); }`;
export class Renderer {
  constructor(canvas, preset, over = {}) {
    this.canvas = canvas; this.q = { ...PRESETS[preset], ...over }; this.preset = preset; Q.cascades = this.q.cascades; Q.interiors = this.q.interiors; Q.relief = this.q.relief;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias:false, powerPreference:'high-performance', stencil:false, alpha:false }); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.BasicShadowMap; r.shadowMap.autoUpdate = true; r.info.autoReset = false; r.setPixelRatio(1);
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(60, 1, .12, 5200); this.scene.add(this.cam); this.scene.fog = new THREE.FogExp2(0xaabbcc, .0004);
    this.dyn = 1; this.fsCam = new THREE.OrthographicCamera(-1,1,1,-1,0,1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2,2)); this.quad.frustumCulled = false; this.fsScene = new THREE.Scene(); this.fsScene.add(this.quad);
    // sun: one light per cascade, only the first one shines
    this.sun = []; const res = this.q.shadow; for (let i = 0; i < this.q.cascades; i++) { const l = new THREE.DirectionalLight(0xffffff, i ? 0 : 3); l.castShadow = true; const s = l.shadow, n = res[i]; s.mapSize.set(n, n); s.autoUpdate = false; s.bias = 0; const tex = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); tex.compareFunction = THREE.LessEqualCompare; tex.minFilter = tex.magFilter = THREE.LinearFilter; s.map = new THREE.WebGLRenderTarget(n, n, { minFilter:THREE.NearestFilter, magFilter:THREE.NearestFilter, depthTexture:tex, generateMipmaps:false }); s.map.texture.name = 'sun' + i; U['csm'+i].value = tex; U.csmT.value.setComponent(i, 1/n); this.scene.add(l, l.target); this.sun.push(l); }
    this.half = [this.q.near, 210, 1500]; this.last = [null, null, null]; this.frame = 0;
    U.csmB.value.set(this.half[0]*2/res[0]*1.6, this.half[1]*2/res[1]*1.5, res[2] ? this.half[2]*2/res[2]*1.6 : 1);
    this.spot = new THREE.SpotLight(0xfff2dd, 0, 62, .62, .55, 1.4); this.scene.add(this.spot, this.spot.target); this.points = [0,1].map(() => { const p = new THREE.PointLight(0xffffff, 0, 26, 1.8); this.scene.add(p); return p; });
    this.exposure = 1; this.fade = 0; this.blurAmt = 0; this.grade = { sat:1.06, con:1.04, warm:0, vig:.22, hurt:0, drunk:0, mono:0 }; this.prevVP = new THREE.Matrix4(); this.curVP = new THREE.Matrix4(); this.first = true;
    this.build(); this.resize();
  }
  build() {
    const D = { tDepth:{value:null}, uProj:{value:new THREE.Vector4()}, uNF:{value:new THREE.Vector2()} }; this.D = D;
    this.mAO = pass(`${DEPTH} uniform vec2 uPx; uniform float uT; 
      float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
      void main(){ float z0=lin(vUv); if(z0>260.){o=vec4(1.,z0,0.,1.);return;} vec3 p=vpos(vUv); vec3 dx=dFdx(p),dy=dFdy(p); vec3 a=vpos(vUv+vec2(uPx.x,0.))-p,b=p-vpos(vUv-vec2(uPx.x,0.)),c=vpos(vUv+vec2(0.,uPx.y))-p,d=p-vpos(vUv-vec2(0.,uPx.y)); vec3 ex=abs(a.z)<abs(b.z)?a:b,ey=abs(c.z)<abs(d.z)?c:d; vec3 n=normalize(cross(ex,ey)); 
       float R=.85+z0*.012; float rs=R/(z0*uProj.y)*.5; rs=min(rs,.16); float ph=ign(gl_FragCoord.xy)*6.283; float occ=0.; 
       for(int i=0;i<N;i++){ float t=(float(i)+.5)/float(N); float an=ph+float(i)*2.39996; vec2 u=vUv+vec2(cos(an)*uProj.y/uProj.x,sin(an))*rs*sqrt(t); vec3 q=vpos(u)-p; float l2=dot(q,q); float v=dot(q,n)/sqrt(l2+1e-5); occ+=max(0.,v-.06-.0006*z0)*clamp(1.-l2/(R*R*1.6),0.,1.); }
       occ=1.-clamp(occ*STR/float(N),0.,1.); o=vec4(mix(occ,1.,smoothstep(140.,260.,z0)),z0,0.,1.); }`, { ...D, uPx:{value:new THREE.Vector2()}, uT:{value:0} }, { N: this.q.ao > 1 ? 16 : 9, STR:'2.6' });
    this.mAOb = pass(`uniform sampler2D t; uniform vec2 d; void main(){ vec2 c=texture(t,vUv).rg; float s=c.r,w=1.; for(int i=1;i<4;i++){ for(int k=-1;k<2;k+=2){ vec2 q=texture(t,vUv+d*float(i*k)).rg; float g=exp(-abs(q.g-c.g)*3./(1.+c.g*.12))*(1.-float(i)*.2); s+=q.r*g; w+=g; } } o=vec4(s/w,c.g,0.,1.); }`, { t:{value:null}, d:{value:new THREE.Vector2()} });
    this.mDown = pass(`uniform sampler2D t; uniform vec2 px; uniform float th; void main(){ vec3 a=texture(t,vUv+px*vec2(-1.,-1.)).rgb,b=texture(t,vUv+px*vec2(1.,-1.)).rgb,c=texture(t,vUv+px*vec2(-1.,1.)).rgb,d=texture(t,vUv+px*vec2(1.,1.)).rgb,e=texture(t,vUv).rgb; vec3 s=(e*4.+a+b+c+d)/8.; if(th>0.){ float m=max(s.r,max(s.g,s.b)); s=min(s,vec3(24.)); s*=smoothstep(th*.7,th*1.8,m); } o=vec4(s,1.); }`, { t:{value:null}, px:{value:new THREE.Vector2()}, th:{value:0} });
    this.mUp = pass(`uniform sampler2D t,hi; uniform vec2 px; uniform float k; void main(){ vec3 s=texture(t,vUv+vec2(-2.,0.)*px).rgb+texture(t,vUv+vec2(2.,0.)*px).rgb+texture(t,vUv+vec2(0.,2.)*px).rgb+texture(t,vUv+vec2(0.,-2.)*px).rgb; s+=2.*(texture(t,vUv+px).rgb+texture(t,vUv-px).rgb+texture(t,vUv+vec2(px.x,-px.y)).rgb+texture(t,vUv+vec2(-px.x,px.y)).rgb); o=vec4(texture(hi,vUv).rgb+s/12.*k,1.); }`, { t:{value:null}, hi:{value:null}, px:{value:new THREE.Vector2()}, k:{value:1} });
    // the eye gets used to the light: average brightness of the picture (the sky counts less), kept in one pixel
    this.mLum = pass(`uniform sampler2D t,old; uniform float k,sd; void main(){ float s=0.,w=0.; for(int i=0;i<72;i++){ vec2 q=fract(vec2(.7548777,.5698403)*(float(i)+sd)); float g=mix(1.,.16,smoothstep(.55,.95,q.y))*mix(1.,.55,smoothstep(.2,.5,abs(q.x-.5))); vec3 c=min(texture(t,q).rgb,vec3(6.)); s+=log(max(dot(c,vec3(.2126,.7152,.0722)),1e-4))*g; w+=g; } float n=s/w; o=vec4(mix(texture(old,vec2(.5)).r,n,k),0.,0.,1.); }`, { t:{value:null}, old:{value:null}, k:{value:1}, sd:{value:0} });
    const L1 = () => new THREE.WebGLRenderTarget(1, 1, { type:THREE.HalfFloatType, minFilter:THREE.NearestFilter, magFilter:THREE.NearestFilter, depthBuffer:false, generateMipmaps:false }); this.lum = [L1(), L1()]; this.eye = new THREE.Vector4(.30, .85, 2.1, .8); // key, lowest, highest, strength
    this.mFinal = pass(`uniform sampler2D tLu; uniform vec4 uEye; uniform sampler2D tC,tAO,tB; ${DEPTH} uniform float uExp,uAOk,uBloom,uFade,uTm,uMB,uIn; uniform vec4 uG; uniform vec4 uG2; uniform mat4 uRe; uniform vec2 uPx;
      vec3 agx(vec3 v){ const mat3 m=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104); v=m*v; v=clamp(log2(max(v,1e-8)),-12.47393,4.026069); v=(v+12.47393)/16.5; vec3 x2=v*v,x4=x2*x2; v=15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232; return v; }
      vec3 agxE(vec3 v){ float l0=dot(v,vec3(.2126,.7152,.0722)); v=pow(max(v,0.),vec3(1.28)); l0=dot(v,vec3(.2126,.7152,.0722)); v=l0+1.22*(v-l0); const mat3 m=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116); v=m*v; return v; }
      vec3 aces(vec3 x){ x*=.62; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){ vec2 u=vUv; if(uG2.y>0.){ u+=vec2(sin(u.y*9.+uTm*1.7),cos(u.x*8.+uTm*1.3))*.006*uG2.y; }
       vec3 c=texture(tC,u).rgb; 
       #ifdef MB
       if(uMB>.001){ float z=texture(tDepth,u).r; vec4 q=uRe*vec4(vec3(u,z)*2.-1.,1.); vec2 pu=q.xy/q.w*.5+.5; vec2 vel=(u-pu)*uMB; float vl=length(vel); vel*=min(1.,.045/max(vl,1e-5)); float zz=lin(u); vel*=smoothstep(4.,11.,zz); if(vl>.0008){ float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5; for(int i=1;i<7;i++){ vec2 w=u-vel*(float(i)+j)/6.; c+=texture(tC,w).rgb; } c/=7.; } }
       #endif
       #ifdef AO
       c*=mix(1.,texture(tAO,u).r,uAOk);
       #endif
       c+=texture(tB,u).rgb*uBloom; c*=uExp*mix(1.,clamp(uEye.x*exp(-texture(tLu,vec2(.5)).r),uEye.y,uEye.z),uEye.w); 
       float r=length((vUv-.5)*vec2(1.15,1.)); c*=1.-uG.w*smoothstep(.35,1.,r);
       c=agxE(agx(c)); c=clamp(c,0.,1.); c=pow(c,vec3(2.2));
       float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,uG.x); c=max(c,0.); c=pow(c,vec3(1./2.2)); c=(c-.5)*uG.y+.5+vec3(.018,.004,-.02)*uG.z; c=mix(c,vec3(dot(c,vec3(.33))),uG2.z); c=mix(c,vec3(.55,.02,.02),uG2.x*smoothstep(.25,.85,r)); 
       c+=(fract(sin(dot(gl_FragCoord.xy+uTm*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.012; c*=1.-uFade; o=vec4(c,1.); }`,
      { tLu:{value:null}, uEye:{value:this.eye}, tC:{value:null}, tAO:{value:null}, tB:{value:null}, ...D, uExp:{value:1}, uAOk:{value:.9}, uBloom:{value:.06}, uFade:{value:0}, uTm:{value:0}, uMB:{value:0}, uIn:{value:0}, uG:{value:new THREE.Vector4(1,1,0,.2)}, uG2:{value:new THREE.Vector4()}, uRe:{value:new THREE.Matrix4()}, uPx:{value:new THREE.Vector2()} }, { ...(this.q.ao ? { AO:1 } : {}), ...(this.q.mblur ? { MB:1 } : {}) });
    this.mOut = pass(`uniform sampler2D t; uniform vec2 px; uniform float sh; float L(vec3 c){return dot(c,vec3(.299,.587,.114));}
      void main(){ vec3 m=texture(t,vUv).rgb; 
      #ifdef FX
       vec3 nw=texture(t,vUv+vec2(-1.,-1.)*px).rgb,ne=texture(t,vUv+vec2(1.,-1.)*px).rgb,sw=texture(t,vUv+vec2(-1.,1.)*px).rgb,se=texture(t,vUv+vec2(1.,1.)*px).rgb; float a=L(nw),b=L(ne),c=L(sw),d=L(se),e=L(m),mn=min(e,min(min(a,b),min(c,d))),mx=max(e,max(max(a,b),max(c,d)));
       vec2 dir=vec2(-((a+b)-(c+d)),((a+c)-(b+d))); float rd=max((a+b+c+d)*.03125,.0078125),rc=1./(min(abs(dir.x),abs(dir.y))+rd); dir=clamp(dir*rc,-8.,8.)*px; vec3 A=.5*(texture(t,vUv+dir*(1./3.-.5)).rgb+texture(t,vUv+dir*(2./3.-.5)).rgb),B=A*.5+.25*(texture(t,vUv+dir*-.5).rgb+texture(t,vUv+dir*.5).rgb); float lb=L(B); m=(lb<mn||lb>mx)?A:B;
      #endif
       vec3 n=texture(t,vUv+vec2(0.,-px.y)).rgb,s=texture(t,vUv+vec2(0.,px.y)).rgb,w=texture(t,vUv+vec2(-px.x,0.)).rgb,ee=texture(t,vUv+vec2(px.x,0.)).rgb; vec3 lo=min(m,min(min(n,s),min(w,ee))),hi=max(m,max(max(n,s),max(w,ee))); vec3 r=m+(m*4.-n-s-w-ee)*sh; m=clamp(r,lo-.02,hi+.02); o=vec4(m,1.); }`, { t:{value:null}, px:{value:new THREE.Vector2()}, sh:{value:.2} }, this.q.msaa ? {} : { FX:1 });
  }
  resize() {
    const w = Math.max(2, this.canvas.clientWidth || innerWidth), h = Math.max(2, this.canvas.clientHeight || innerHeight), dpr = Math.min(window.devicePixelRatio || 1, 2), cap = Math.min(1, 1440 / (h * dpr)); this.cw = w; this.ch = h;
    const ow = Math.round(w * dpr * cap), oh = Math.round(h * dpr * cap); this.r.setSize(ow, oh, false); this.ow = ow; this.oh = oh; const k = Math.min(1.5, this.q.scale) * this.dyn, W = Math.max(64, Math.round(ow * k)), H = Math.max(64, Math.round(oh * k)); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); if (this.W === W && this.H === H) return; this.W = W; this.H = H; U.uRes.value.set(W, H);
    for (const k2 of ['rt','ao1','ao2','ldr']) this[k2]?.dispose(); this.bl?.forEach(b => b.dispose());
    const HF = THREE.HalfFloatType, o = { type:HF, minFilter:THREE.LinearFilter, magFilter:THREE.LinearFilter, depthBuffer:false, generateMipmaps:false };
    const d = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); d.minFilter = d.magFilter = THREE.NearestFilter; this.rt = new THREE.WebGLRenderTarget(W, H, { ...o, depthBuffer:true, depthTexture:d, samples:this.q.msaa });
    if (this.q.ao) { const a = { ...o, format:THREE.RGFormat, minFilter:THREE.NearestFilter, magFilter:THREE.LinearFilter }; this.ao1 = new THREE.WebGLRenderTarget(W>>1, H>>1, a); this.ao2 = new THREE.WebGLRenderTarget(W>>1, H>>1, a); }
    this.bl = []; let bw = W >> 1, bh = H >> 1; for (let i = 0; i < 6 && bh > 8; i++) { this.bl.push(new THREE.WebGLRenderTarget(bw, bh, o), new THREE.WebGLRenderTarget(bw, bh, o)); bw >>= 1; bh >>= 1; }
    this.ldr = new THREE.WebGLRenderTarget(W, H, { ...o, type:THREE.UnsignedByteType });
  }
  setSun(dir, col, k) { this.sunDir = dir.clone().normalize(); U.uSun.value.copy(this.sunDir); this.sun[0].color.copy(col); this.sun[0].intensity = k; U.uSunCol.value.set(col.r*k, col.g*k, col.b*k); }
  updateShadows(focus, force) {
    this.frame++; const dir = this.sunDir, up = Math.abs(dir.y) > .99 ? new THREE.Vector3(1,0,0) : new THREE.Vector3(0,1,0), m = new THREE.Matrix4().lookAt(new THREE.Vector3(), dir.clone().negate(), up), inv = m.clone().invert(), f = this.fwd || (this.fwd = new THREE.Vector3());
    this.cam.getWorldDirection(f);
    for (let i = 0; i < this.sun.length; i++) {
      const l = this.sun[i], s = l.shadow, h = this.half[i], L = this.last[i], c = i === 2 ? new THREE.Vector3(-90, 0, -170) : new THREE.Vector3(focus.x + f.x*h*(i ? .55 : .62), Math.max(focus.y, i ? 0 : -8), focus.z + f.z*h*(i ? .55 : .62));
      const turned = L && L.d.dot(dir) < (i === 2 ? .99995 : .99999), moved = L ? L.c.distanceTo(c) : 1e9;
      const every = i === 0 ? 1 : i === 1 ? 12 : 1e9; if (this.deep && L && !force) continue; if (!(force || !L || i === 0 || (i === 1 && (moved > h*.18 || this.frame % every === 0)) || (i === 2 && turned && this.frame % 90 === 7))) continue;
      const t = h*2/s.mapSize.x, q = c.clone().applyMatrix4(inv); q.x = Math.round(q.x/t)*t; q.y = Math.round(q.y/t)*t; q.applyMatrix4(m); const far = i === 0 ? 420 : 1500; l.target.position.copy(q); l.position.copy(q).addScaledVector(dir, far); l.updateMatrixWorld(); l.target.updateMatrixWorld();
      const sc = s.camera; sc.left = sc.bottom = -h; sc.right = sc.top = h; sc.near = 1; sc.far = far + h * 1.6 + 60; sc.updateProjectionMatrix(); s.updateMatrices(l); U.csmM.value[i].copy(s.matrix); s.needsUpdate = true; this.last[i] = { c, d:dir.clone() };
    }
  }
  /** average brightness the eye sees now, for tests */
  get seen() { const b = new Uint16Array(4); this.r.readRenderTargetPixels(this.lum[0], 0, 0, 1, 1, b); return Math.exp(THREE.DataUtils.fromHalfFloat(b[0])); }
  fs(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.fsScene, this.fsCam); }
  render(dt, time, focus) {
    const r = this.r, cam = this.cam; r.info.reset(); cam.updateMatrixWorld(); this.updateShadows(focus || cam.position, this.first); U.uCam.value.copy(cam.position); this.scene.fog.color.setRGB(...U.uFogCol.value.toArray()); this.scene.fog.density = U.uFogD.value;
    r.shadowMap.enabled = true; r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, cam); r.shadowMap.enabled = false; this.calls = r.info.render.calls; this.tris = r.info.render.triangles;
    const D = this.D, t = Math.tan(cam.fov*Math.PI/360); D.tDepth.value = this.rt.depthTexture; D.uProj.value.set(t*cam.aspect, t, 0, 0); D.uNF.value.set(cam.near, cam.far);
    if (this.q.ao) { this.mAO.uniforms.uPx.value.set(1/this.W, 1/this.H); this.fs(this.mAO, this.ao1); this.mAOb.uniforms.t.value = this.ao1.texture; this.mAOb.uniforms.d.value.set(2/this.W, 0); this.fs(this.mAOb, this.ao2); this.mAOb.uniforms.t.value = this.ao2.texture; this.mAOb.uniforms.d.value.set(0, 2/this.H); this.fs(this.mAOb, this.ao1); }
    let src = this.rt.texture, sw = this.W, sh = this.H; const n = this.bl.length / 2; for (let i = 0; i < n; i++) { const d = this.bl[i*2], u = this.mDown.uniforms; u.t.value = src; u.px.value.set(1/sw, 1/sh); u.th.value = i ? 0 : 1.15 / this.exposure; this.fs(this.mDown, d); src = d.texture; sw = d.width; sh = d.height; }
    let up = this.bl[(n-1)*2]; for (let i = n - 2; i >= 0; i--) { const d = this.bl[i*2+1], u = this.mUp.uniforms; u.t.value = up.texture; u.hi.value = this.bl[i*2].texture; u.px.value.set(.5/up.width, .5/up.height); u.k.value = .85; this.fs(this.mUp, d); up = d; }
    { const q = this.mLum.uniforms; this.lum.reverse(); q.t.value = this.rt.texture; q.old.value = this.lum[1].texture; q.k.value = this.first ? 1 : 1-Math.exp(-Math.min(dt, .1)*1.5); q.sd.value = this.first ? 0 : (this.frame*72)%4096; this.fs(this.mLum, this.lum[0]); }
    const u = this.mFinal.uniforms, g = this.grade; u.tLu.value = this.lum[0].texture; this.curVP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); u.tC.value = this.rt.texture; u.tAO.value = this.ao1?.texture; u.tB.value = up.texture; u.uExp.value = this.exposure; u.uTm.value = time % 100; u.uFade.value = this.fade; u.uG.value.set(g.sat, g.con, g.warm, g.vig); u.uG2.value.set(g.hurt, g.drunk, g.mono, 0); u.uRe.value.copy(this.curVP).invert().premultiply(this.first ? this.curVP : this.prevVP); u.uMB.value = this.first || this.noBlur ? 0 : clamp(.022 / Math.max(dt, .004), 0, 1.6) * this.q.mblur * (this.blurK ?? 1); this.prevVP.copy(this.curVP);
    this.fs(this.mFinal, this.ldr); this.mOut.uniforms.t.value = this.ldr.texture; this.mOut.uniforms.px.value.set(1/this.W, 1/this.H); this.mOut.uniforms.sh.value = this.q.sharpen; this.fs(this.mOut, null); this.first = false;
  }
  /** keep the frame rate: draw at a slightly lower resolution when the graphics card cannot follow, go back up when there is room.
   *  A step up that turned out too heavy is not tried again for a while. */
  adapt(ms, target) {
    if (ms > 95) return; this.avg = (this.avg || ms)*.94+ms*.06; this.hold = (this.hold || 60)-1; if (this.hold > 0) return; const min = .5;
    if (this.avg > target*1.12 && this.dyn > min) { if (this.rose) { this.cap = Math.max(min, this.dyn-.04); this.capT = 2400; } this.rose = false; this.dyn = Math.max(min, this.dyn*clamp(target/this.avg, .78, .95)); this.hold = 40; this.resize(); }
    else if (this.avg < target*.93 && this.dyn < Math.min(1, this.capT > 0 ? this.cap : 1)) { this.dyn = Math.min(1, this.dyn+.05); this.rose = true; this.hold = 150; this.resize(); } if (this.capT > 0) this.capT -= 1;
  }
  get gpu() { if (this._gpu) return this._gpu; let n = ''; try { const c = this.r.getContext(), e = c.getExtension('WEBGL_debug_renderer_info'); n = String(e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''); } catch {} return this._gpu = n.replace(/^ANGLE \((.*)\)$/, '$1').split(',').slice(0, 2).pop().replace(/\s*(Direct3D|OpenGL|\(0x).*$/, '').trim().slice(0, 44); }
}
