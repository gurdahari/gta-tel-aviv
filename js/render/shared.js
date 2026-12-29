// Shared uniforms and shader patches: every lit material in the game goes through `lit()`.
// Adds to three.js: 3 sun-shadow cascades with hardware filtering, sky-visibility map, street-light map, height fog.
import * as THREE from '../lib/three.module.min.js';
export { THREE };
const v3 = (x, y, z) => new THREE.Vector3(x, y, z), one = new THREE.DataTexture(new Uint8Array([255,255,255,255]), 1, 1), zero = new THREE.DataTexture(new Uint8Array([0,0,0,255]), 1, 1); one.needsUpdate = zero.needsUpdate = true;
const dt = new THREE.DepthTexture(1, 1); dt.compareFunction = THREE.LessEqualCompare;
export const U = {
  uTime:{value:0}, uNight:{value:0}, uWet:{value:0}, uSun:{value:v3(.4,.8,.3)}, uSunCol:{value:v3(1,1,1)}, uAmb:{value:1}, uIndoorCol:{value:v3(1,.93,.82)},
  uFogCol:{value:v3(.7,.8,.9)}, uFogSun:{value:v3(1,.9,.7)}, uFogD:{value:.00042}, uFogH:{value:.012}, uGround:{value:v3(.32,.29,.25)},
  uAO:{value:one}, uLight:{value:zero}, uMapR:{value:new THREE.Vector4(-1440,-1310,1/2700,1/2270)}, uLampK:{value:0}, uTer:{value:zero}, uTerM:{value:new THREE.Vector4(0,0,0,0)},
  csm0:{value:dt}, csm1:{value:dt}, csm2:{value:dt}, csmM:{value:[new THREE.Matrix4(),new THREE.Matrix4(),new THREE.Matrix4()]}, csmT:{value:v3(1/2048,1/2048,1/2048)}, csmB:{value:v3(.02,.08,.4)}, uCam:{value:v3(0,0,0)}, uRes:{value:new THREE.Vector2(1,1)},
};
export const Q = { shadowTaps:5, cascades:3, interiors:true, normals:true };   // set by the quality preset before materials compile
const C = THREE.ShaderChunk;
const PARS = /* glsl */`
uniform float uTime,uNight,uWet,uAmb,uFogD,uFogH,uLampK; uniform vec3 uSun,uSunCol,uFogCol,uFogSun,uGround,uIndoorCol; uniform sampler2D uAO,uLight; uniform highp sampler2D uTer; uniform vec4 uMapR,uTerM;
float terH(vec2 xz){return texture2D(uTer,vec2(xz.x-uTerM.x,-xz.y-uTerM.y)*uTerM.zw).r;}
uniform highp sampler2DShadow csm0,csm1,csm2; uniform mat4 csmM[3]; uniform vec3 csmT,csmB;
#ifndef HASHES
#define HASHES
float hash11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float hash12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 hash32(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vnoise(p);p=p*2.03+17.1;a*=.5;}return s;}
#endif
vec3 toWorldDir(vec3 v){return v*mat3(viewMatrix);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
#define TAP(S,c,o) texture(S,vec3((c).xy+(o),(c).z))
float csmShadow(vec3 wp,vec3 n){
  float nl=clamp(dot(n,uSun),0.,1.),sl=sqrt(1.-nl*nl)+.25; float a=ign(gl_FragCoord.xy)*6.2831853; vec2 r=vec2(cos(a),sin(a)),p=vec2(-r.y,r.x);
  vec3 c=(csmM[0]*vec4(wp+n*csmB.x*sl,1.)).xyz; vec3 q=abs(c-.5);
  if(max(q.x,q.y)<.485&&c.z<1.){float t=csmT.x*1.7; return (TAP(csm0,c,r*t)+TAP(csm0,c,-r*t)+TAP(csm0,c,p*t*.55)+TAP(csm0,c,-p*t*.55))*.25;}
  #if CASCADES>1
  c=(csmM[1]*vec4(wp+n*csmB.y*sl,1.)).xyz; q=abs(c-.5);
  if(max(q.x,q.y)<.49&&c.z<1.){float t=csmT.y*1.3; return (TAP(csm1,c,r*t)+TAP(csm1,c,-r*t)+TAP(csm1,c,p*t*.6)+TAP(csm1,c,-p*t*.6))*.25;}
  #endif
  #if CASCADES>2
  c=(csmM[2]*vec4(wp+n*csmB.z*sl,1.)).xyz; q=abs(c-.5);
  if(max(q.x,q.y)<.495&&c.z<1.){float t=csmT.z*.9; return (TAP(csm2,c,r*t)+TAP(csm2,c,-r*t))*.5;}
  #endif
  return 1.;
}
vec3 fogApply(vec3 col,vec3 wp){
  vec3 d=wp-cameraPosition; float l=length(d); vec3 v=d/max(l,.01); float hh=max(cameraPosition.y,0.);
  float k=uFogH*v.y; float f=uFogD*l*exp(-uFogH*hh)*(abs(k*l)>1e-3?(1.-exp(-k*l))/(k*l):1.); f=1.-exp(-f-pow(l*uFogD*.55,2.));
  float s=pow(clamp(dot(v,uSun),0.,1.),6.); return mix(col,mix(uFogCol,uFogSun,s),clamp(f,0.,1.));
}
`;
export const GLSL_PARS = PARS;
// one sun light with cascaded shadows instead of three.js' per-light loop
let lb = C.lights_fragment_begin; const a = lb.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), b = lb.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
C.lights_fragment_begin = lb.slice(0, a) + /* glsl */`
#ifdef GAME_LIT
 vec3 gWP=cameraPosition-vViewPosition*mat3(viewMatrix); vec3 gWN=normalize(geometryNormal*mat3(viewMatrix));
 float gSh=1.;
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
 { DirectionalLight directionalLight=directionalLights[0]; getDirectionalLightInfo(directionalLight,directLight);
  #if defined( GAME_LIT ) && !defined( INDOOR )
   if(dot(gWN,uSun)>-.35||GAME_THIN>0) gSh=csmShadow(gWP,GAME_THIN>0?uSun:gWN);
   #ifdef SUN_MUL
    gSh*=SUN_MUL;
   #endif
   directLight.color*=gSh;
  #endif
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
#endif
` + lb.slice(b);
C.shadowmap_vertex = ''; C.shadowmap_pars_vertex = ''; C.shadowmap_pars_fragment = '';
C.aomap_fragment = C.aomap_fragment + /* glsl */`
#ifdef GAME_LIT
 { vec2 muv=(gWP.xz-uMapR.xy)*uMapR.zw; float up=gWN.y*.5+.5; float gH=gWP.y-terH(gWP.xz);
  #ifdef INDOOR
   float vis=1.; vec3 amb=uIndoorCol*INDOOR; reflectedLight.indirectDiffuse=material.diffuseColor*amb*(.62+.38*up)*RECIPROCAL_PI*3.; 
   reflectedLight.indirectSpecular*=.22*INDOOR;
  #else
   #ifdef ROOMY
   if(ROOMY){ vec3 amb=uIndoorCol*1.7; reflectedLight.indirectDiffuse=material.diffuseColor*amb*(.62+.38*up)*RECIPROCAL_PI*3.; reflectedLight.indirectSpecular*=.37; } else {
   #endif
   float v0=texture2D(uAO,muv).r; float hk=clamp(gH/34.,0.,1.); float vis=mix(v0,1.,hk*(2.-hk)*.9); vis=mix(vis*.85+.02,1.,vis*vis);
   vis*=gH<-.6?mix(1.,.35,smoothstep(.6,5.,-gH)*UNDER):1.;
   #ifdef GAME_AO
    vis*=GAME_AO;
   #endif
   vec3 bounce=uGround*uSunCol*(1.-up)*(.25+.75*vis)*.42; 
   { vec3 sk=reflectedLight.indirectDiffuse; sk=mix(vec3(dot(sk,vec3(.3,.55,.15))/max(dot(material.diffuseColor,vec3(.3,.55,.15)),.004))*material.diffuseColor,sk,.42)*uAmb; reflectedLight.indirectDiffuse=sk*vis+material.diffuseColor*bounce*RECIPROCAL_PI*3.; } 
   reflectedLight.indirectSpecular*=mix(vis*vis,1.,smoothstep(.25,.0,material.roughness)*.55)*mix(.35,1.,vis);
   if(uLampK>.001){ vec3 L=texture2D(uLight,muv).rgb; L*=L; float fall=exp(-max(gH-1.,0.)*.16)*(gH<-.8?.25:1.); reflectedLight.indirectDiffuse+=material.diffuseColor*L*uLampK*fall*(.45+.55*up)*RECIPROCAL_PI*3.;
    vec3 rv=reflect(-geometryViewDir,geometryNormal); float gl=pow(max(dot(rv*mat3(viewMatrix),vec3(0.,1.,0.)),0.),mix(28.,3.,material.roughness))*(1.-material.roughness); reflectedLight.indirectSpecular+=L*uLampK*gl*fall*.8*material.specularColor*4.; }
   #ifdef ROOMY
   }
   #endif
  #endif
 }
#endif
`;
C.fog_fragment = /* glsl */`
#ifdef USE_FOG
 #ifdef GAME_LIT
  #ifndef INDOOR
   gl_FragColor.rgb=fogApply(gl_FragColor.rgb,gWP);
  #endif
 #else
  gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,1.-exp(-fogDensity*vFogDepth-pow(vFogDepth*fogDensity*.55,2.)));
 #endif
#endif
`;
/** turn a MeshStandard/Physical material into a game material.
 *  opt: { vs, fs: extra declarations, vmain: after begin_vertex, map/rough/normal/emissive: code injected after those chunks, tint:false = vertex colour is not multiplied in, defs, uniforms, indoor, thin, under, ao } */
export function lit(mat, opt = {}) {
  mat.defines = { ...(mat.defines || {}), GAME_LIT:1, GAME_THIN: opt.thin ? 1 : 0, UNDER: (opt.under ?? 1).toFixed(2), CASCADES: Q.cascades, ...(opt.defs || {}) };
  if (opt.indoor) mat.defines.INDOOR = (+opt.indoor).toFixed(3); if (opt.ao) mat.defines.GAME_AO = opt.ao; if (opt.sunMul) mat.defines.SUN_MUL = opt.sunMul;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, opt.uniforms || {});
    let v = sh.vertexShader, f = sh.fragmentShader;
    if (opt.vs) v = v.replace('#include <common>', '#include <common>\n' + opt.vs);
    if (opt.vnormal) v = v.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + opt.vnormal);
    if (opt.vmain) v = v.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + opt.vmain);
    if (opt.vend) v = v.replace('#include <fog_vertex>', '#include <fog_vertex>\n' + opt.vend);
    f = f.replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + PARS + (opt.fs || ''));
    if (opt.map) f = f.replace('#include <map_fragment>', '#include <map_fragment>\n' + opt.map);
    if (opt.tint === false) f = f.replace('#include <color_fragment>', '');   // the material uses vColor itself
    if (opt.rough) f = f.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + opt.rough);
    if (opt.normal) f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + opt.normal);
    if (opt.emissive) f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + opt.emissive);
    if (opt.final) f = f.replace('#include <opaque_fragment>', opt.final + '\n#include <opaque_fragment>');
    sh.vertexShader = v; sh.fragmentShader = f; if (opt.patch) opt.patch(sh);
  };
  const key = opt.key || [opt.vs, opt.vmain, opt.vnormal, opt.vend, opt.fs, opt.map, opt.rough, opt.normal, opt.emissive, opt.final].join('|').length + ':' + (opt.map || '').slice(0, 60) + (opt.vmain || '').slice(0, 60); mat.customProgramCacheKey = () => key;
  return mat;
}
export const std = (p, opt) => lit(new THREE.MeshStandardMaterial({ roughness:.8, metalness:0, ...p }), opt);
// simple geometry builder: collects quads/boxes with position, normal, uv, colour, layer
export class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.l = []; this.i = []; }
  get count() { return this.p.length / 3; }
  v(x, y, z, nx, ny, nz, u, v, c, l) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(c[0], c[1], c[2]); this.l.push(l); return this.p.length / 3 - 1; }
  quad(a, b, c, d, col = [1,1,1], l = 0, uv = [0,0,1,1], nrm) { // a,b,c,d counter-clockwise
    const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2], vx = d[0]-a[0], vy = d[1]-a[1], vz = d[2]-a[2]; let nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx; const m = Math.hypot(nx, ny, nz) || 1; nx /= m; ny /= m; nz /= m; if (nrm) [nx, ny, nz] = nrm;
    const o = this.count; this.v(...a, nx, ny, nz, uv[0], uv[1], col, l); this.v(...b, nx, ny, nz, uv[2], uv[1], col, l); this.v(...c, nx, ny, nz, uv[2], uv[3], col, l); this.v(...d, nx, ny, nz, uv[0], uv[3], col, l); this.i.push(o, o+1, o+2, o, o+2, o+3);
  }
  tri(a, b, c, col = [1,1,1], l = 0) { const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2], vx = c[0]-a[0], vy = c[1]-a[1], vz = c[2]-a[2]; let nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx; const m = Math.hypot(nx, ny, nz) || 1; const o = this.count; for (const p of [a,b,c]) this.v(...p, nx/m, ny/m, nz/m, p[0], p[2], col, l); this.i.push(o, o+1, o+2); }
  // box centred at x,z standing on y (or centred when cy), rotated by yaw around its centre
  box(x, y, z, w, h, d, col = [1,1,1], l = 0, yaw = 0, faces = 63) {
    const c = Math.cos(yaw), s = Math.sin(yaw), W = w/2, D = d/2, P = (a, b, e) => [x + a*c + e*s, y + b, z - a*s + e*c], q = (A, B2, C2, D2, uw, uh) => this.quad(A, B2, C2, D2, col, l, [0,0,uw,uh]);
    if (faces & 1) q(P(-W,0,D), P(W,0,D), P(W,h,D), P(-W,h,D), w, h); if (faces & 2) q(P(W,0,-D), P(-W,0,-D), P(-W,h,-D), P(W,h,-D), w, h);
    if (faces & 4) q(P(W,0,D), P(W,0,-D), P(W,h,-D), P(W,h,D), d, h); if (faces & 8) q(P(-W,0,-D), P(-W,0,D), P(-W,h,D), P(-W,h,-D), d, h);
    if (faces & 16) q(P(-W,h,D), P(W,h,D), P(W,h,-D), P(-W,h,-D), w, d); if (faces & 32) q(P(-W,0,-D), P(W,0,-D), P(W,0,D), P(-W,0,D), w, d);
  }
  cyl(x, y, z, r0, r1, h, seg = 10, col = [1,1,1], l = 0, cap = true) { for (let i = 0; i < seg; i++) { const a = i/seg*6.28318, b = (i+1)/seg*6.28318, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), o = this.count; this.v(x+ca*r0, y, z+sa*r0, ca, 0, sa, i/seg, 0, col, l); this.v(x+cb*r0, y, z+sb*r0, cb, 0, sb, (i+1)/seg, 0, col, l); this.v(x+cb*r1, y+h, z+sb*r1, cb, 0, sb, (i+1)/seg, 1, col, l); this.v(x+ca*r1, y+h, z+sa*r1, ca, 0, sa, i/seg, 1, col, l); this.i.push(o, o+2, o+1, o, o+3, o+2); if (cap && r1 > .01) this.tri([x,y+h,z], [x+cb*r1,y+h,z+sb*r1], [x+ca*r1,y+h,z+sa*r1], col, l); } }
  // tube between two points
  bar(a, b, r, col = [1,1,1], l = 0, seg = 5) { const d = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], L = Math.hypot(...d) || 1, t = d.map(x => x/L), up = Math.abs(t[1]) > .9 ? [1,0,0] : [0,1,0], s = [t[1]*up[2]-t[2]*up[1], t[2]*up[0]-t[0]*up[2], t[0]*up[1]-t[1]*up[0]], m = Math.hypot(...s); s[0]/=m; s[1]/=m; s[2]/=m; const q = [s[1]*t[2]-s[2]*t[1], s[2]*t[0]-s[0]*t[2], s[0]*t[1]-s[1]*t[0]];
    for (let i = 0; i < seg; i++) { const A = i/seg*6.28318, B2 = (i+1)/seg*6.28318, n0 = [0,1,2].map(k => s[k]*Math.cos(A)+q[k]*Math.sin(A)), n1 = [0,1,2].map(k => s[k]*Math.cos(B2)+q[k]*Math.sin(B2)), o = this.count; this.v(a[0]+n0[0]*r, a[1]+n0[1]*r, a[2]+n0[2]*r, ...n0, 0, 0, col, l); this.v(a[0]+n1[0]*r, a[1]+n1[1]*r, a[2]+n1[2]*r, ...n1, 1, 0, col, l); this.v(b[0]+n1[0]*r, b[1]+n1[1]*r, b[2]+n1[2]*r, ...n1, 1, L, col, l); this.v(b[0]+n0[0]*r, b[1]+n0[1]*r, b[2]+n0[2]*r, ...n0, 0, L, col, l); this.i.push(o, o+1, o+2, o, o+2, o+3); } }
  build(extra) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); const n = new Int8Array(this.n.length); for (let i = 0; i < n.length; i++) n[i] = Math.round(this.n[i] * 127); g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.u), 2)); const c = new Uint8Array(this.c.length); for (let i = 0; i < c.length; i++) c[i] = Math.max(0, Math.min(255, Math.round(this.c[i] * 255))); g.setAttribute('color', new THREE.BufferAttribute(c, 3, true)); g.setAttribute('aL', new THREE.BufferAttribute(new Uint8Array(this.l), 1)); g.setIndex(this.count > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1)); return g; }
}
/** atlas image -> texture array (one layer per tile, clean mip-maps, real repeat) */
export function atlasArray(bmp, cols, rows, size, srgb, aniso = 8) {
  const n = cols * rows, data = new Uint8Array(n * size * size * 4), cv = document.createElement('canvas'); cv.width = cv.height = size; const cx = cv.getContext('2d', { willReadFrequently:true }), tw = bmp.width / cols, th = bmp.height / rows; cx.imageSmoothingQuality = 'high';
  for (let i = 0; i < n; i++) { cx.clearRect(0, 0, size, size); cx.drawImage(bmp, (i % cols) * tw, Math.floor(i / cols) * th, tw, th, 0, 0, size, size); data.set(cx.getImageData(0, 0, size, size).data, i * size * size * 4); }
  const t = new THREE.DataArrayTexture(data, size, size, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; t.source.data.data = null; t.onUpdate = null; }; return t;
}
