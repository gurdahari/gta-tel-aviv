// Time of day, sun and moon, sky dome with clouds, reflections of the sky, weather.
import { THREE, U, GLSL_PARS } from '../render/shared.js';
import { clamp, lerp, smooth, damp } from '../core/util.js';
const c3 = (r, g, b) => new THREE.Vector3(r, g, b);
// key colours by sun height (sine): [height, zenith, horizon, sun colour, sun power, ambient, fog-sun]
const K = [
  [-.30, c3(.011,.016,.036), c3(.050,.046,.058), c3(.45,.55,.85), .10, .10, c3(.03,.035,.06)],
  [-.10, c3(.016,.028,.075), c3(.105,.075,.085), c3(.45,.55,.85), .10, .16, c3(.22,.12,.09)],
  [ .00, c3(.075,.125,.27),  c3(.62,.36,.21),   c3(1.,.42,.16),  .55, .38, c3(1.05,.48,.20)],
  [ .10, c3(.13,.24,.49),    c3(.78,.60,.43),   c3(1.,.66,.36),  2.1, .68, c3(1.2,.80,.46)],
  [ .28, c3(.145,.315,.64),  c3(.68,.74,.79),   c3(1.,.87,.68),  3.5, .92, c3(1.05,.92,.74)],
  [ .60, c3(.13,.32,.70),    c3(.62,.74,.86),   c3(1.,.945,.85), 4.3, 1.05, c3(.94,.92,.86)],
  [1.00, c3(.115,.30,.70),   c3(.58,.72,.86),   c3(1.,.96,.89),  4.6, 1.08, c3(.90,.91,.88)],
];
export class Sky {
  constructor(R) {
    this.R = R; this.hours = 16.6; this.cloud = .32; this.rain = 0; this.wet = 0; this.haze = 1; this.speed = 1/60*1.0; this.target = { cloud:.32, rain:0, haze:1 };
    this.u = { zen:{value:c3(0,0,0)}, hor:{value:c3(0,0,0)}, sunc:{value:c3(0,0,0)}, moon:{value:c3(0,0,0)}, cl:{value:.3}, disc:{value:1}, nightK:{value:0}, cyc:{value:0}, lit:{value:c3(0,0,0)}, glow:{value:c3(0,0,0)} };
    const vs = `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*1000.,1.); gl_Position=p.xyww; gl_Position.z=p.w*.999999; }`;
    const fs = env => `varying vec3 vD; uniform vec3 zen,hor,sunc,moon,lit,glow; uniform float cl,disc,nightK,cyc; ${GLSL_PARS.replace(/uniform highp sampler2DShadow[^;]*;/, '').replace(/#define TAP[\s\S]*?vec3 fogApply/, 'vec3 fogApply').replace(/vec3 toWorldDir[^\n]*\n/, '').replace(/uniform mat4 csmM\[3\]; uniform vec3 csmT,csmB;/, '')}
      void main(){ vec3 d=normalize(vD); float h=max(d.y,0.); vec3 c=mix(hor,zen,pow(1.-exp(-h*3.4),.72)); float s=max(dot(d,uSun),0.); c+=sunc*(pow(s,8.)*.055+pow(s,90.)*.22+pow(s,700.)*.55+pow(s,5200.)*2.6)*(1.-cl*.6); c=mix(c,hor*vec3(1.02,1.,.97),exp(-h*16.)*.65);
       ${env ? '' : `if(disc>.5) c+=sunc*smoothstep(.99978,.99994,s)*26.*(1.-smoothstep(.3,.8,cl)*.9);
       if(nightK>.02){ vec3 q=floor(d*190.); float st=hash12(q.xy+q.z*7.13); vec3 f=fract(d*190.)-.5; c+=vec3(.9,.95,1.)*step(.9965,st)*smoothstep(.34,.0,length(f))*.55*nightK*(1.-cl)*smoothstep(.02,.25,h); float m=dot(d,moon); c+=vec3(.85,.9,1.)*smoothstep(.99962,.99975,m)*(1.1+.35*vnoise(d.xy*260.))*nightK*(1.-cl*.7)+vec3(.10,.12,.18)*pow(max(m,0.),220.)*nightK; }`}
       if(d.y>.008){ vec2 p=d.xz/(d.y+.10)*1.35+vec2(cyc*.8,cyc*.3); float n=fbm(p*1.25)+.42*fbm(p*3.6+3.)-.21; float dn=smoothstep(.72-cl*.62,1.02-cl*.40,n+.10); float sh=fbm(p*1.25+uSun.xz*.16); float li=clamp(1.15-(sh-.35)*1.5,.28,1.25); vec3 cc=lit*li+sunc*pow(s,10.)*.35*(1.-dn*.6); c=mix(c,cc,dn*smoothstep(.008,.16,d.y)*.93); }
       if(d.y<0.) c=mix(c,hor*.55,smoothstep(0.,-.18,d.y)); c+=glow*exp(-abs(d.y)*7.); gl_FragColor=vec4(c,1.); }`;
    const uni = { ...this.u, uSun:U.uSun, uTime:U.uTime, uNight:U.uNight, uWet:U.uWet, uAmb:U.uAmb, uFogD:U.uFogD, uFogH:U.uFogH, uLampK:U.uLampK, uSunCol:U.uSunCol, uFogCol:U.uFogCol, uFogSun:U.uFogSun, uGround:U.uGround, uIndoorCol:U.uIndoorCol, uAO:U.uAO, uLight:U.uLight, uMapR:U.uMapR, uTer:U.uTer, uTerM:U.uTerM };
    const g = new THREE.IcosahedronGeometry(1, 4); this.dome = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader:vs, fragmentShader:fs(false), uniforms:uni, side:THREE.BackSide, depthWrite:false, fog:false })); this.dome.frustumCulled = false; this.dome.renderOrder = 1000; R.scene.add(this.dome);
    this.envScene = new THREE.Scene(); const e = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader:`varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*viewMatrix*vec4(position*50.,1.); }`, fragmentShader:fs(true), uniforms:uni, side:THREE.BackSide })); this.envScene.add(e);
    this.pm = new THREE.PMREMGenerator(R.r); this.envT = -1; this.update(0, true);
  }
  get isNight() { return this.night > .5; }
  sunAt(h) { const a = (h - 12) / 24 * Math.PI * 2, lat = 32.07*Math.PI/180, dec = this.dec ?? -.12; const sy = Math.sin(lat)*Math.sin(dec) + Math.cos(lat)*Math.cos(dec)*Math.cos(a), sx = -Math.cos(dec)*Math.sin(a), sz = Math.cos(lat)*Math.sin(dec) - Math.sin(lat)*Math.cos(dec)*Math.cos(a); return new THREE.Vector3(sx, sy, -sz).normalize(); } // X east, Z south
  update(dt, force) {
    this.hours = (this.hours + dt * this.speed) % 24; const T = this.target; this.cloud = damp(this.cloud, T.cloud, .05, dt); this.rain = damp(this.rain, T.rain, .12, dt); this.haze = damp(this.haze, T.haze, .1, dt); this.wet = clamp(this.wet + dt * (this.rain > .15 ? .035 : -.006)); if (force) { this.cloud = T.cloud; this.rain = T.rain; this.haze = T.haze; }
    const d = this.sunAt(this.hours), h = d.y; let i = 0; while (i < K.length - 2 && h > K[i+1][0]) i++; const a = K[i], b = K[i+1], t = clamp((h - a[0]) / (b[0] - a[0])); const V = n => a[n].clone().lerp(b[n], t), N = n => lerp(a[n], b[n], t), u = this.u, cl = this.cloud, over = smooth(.55, 1, cl);
    this.night = smooth(.05, -.12, h); const zen = V(1), hor = V(2), sun = V(3), grey = c3(.36,.40,.45).multiplyScalar(clamp(h*2.2 + .12, .035, 1)); zen.lerp(grey, over*.85); hor.lerp(grey.clone().multiplyScalar(1.15), over*.8);
    const glow = c3(.120,.086,.054).multiplyScalar(this.night); u.zen.value.copy(zen); u.hor.value.copy(hor); u.glow.value.copy(glow); u.cl.value = cl; u.nightK.value = this.night; u.cyc.value += dt * .0022; u.disc.value = h > -.05 ? 1 : 0; let pow = N(4) * (1 - over*.82);
    const moon = this.sunAt((this.hours + 12.6) % 24); moon.y = Math.abs(moon.y)*.8 + .25; moon.normalize(); u.moon.value.copy(moon); const nightSun = h < -.045, dir = nightSun ? moon : d.clone(); if (!nightSun) { dir.y = Math.max(dir.y, .035); dir.normalize(); pow *= smooth(-.045, .05, h); } else pow = .16 * smooth(-.045, -.12, h) * (1 - over*.7);
    u.sunc.value.copy(nightSun ? c3(0,0,0) : sun).multiplyScalar(nightSun ? 0 : clamp(N(4)*.42, 0, 1.6)); u.lit.value.copy(hor).multiplyScalar(.45).add(sun.clone().multiplyScalar((nightSun ? .02 : N(4)*.17)*(1-over*.45))).add(glow.clone().multiplyScalar(.6));
    this.R.setSun(dir, new THREE.Color(nightSun ? .62 : sun.x, nightSun ? .74 : sun.y, nightSun ? 1 : sun.z), pow); this.sunH = h;
    U.uAmb.value = .84; U.uTime.value += dt; U.uNight.value = this.night; U.uWet.value = this.wet; const fog = hor.clone().lerp(zen, .18); U.uFogCol.value.copy(fog).add(glow.clone().multiplyScalar(.55)); U.uFogSun.value.copy(V(6)).multiplyScalar(1-over*.7).lerp(U.uFogCol.value, over*.8); U.uFogD.value = .00021 * this.haze * (1 + this.rain*2.4 + over*.35); U.uLampK.value = this.night * 2.7 + over * .12 * (h < .25 ? 1 : 0);
    const L = N(5), ex = (this.indoor ? 1.0 : lerp(1.22, 2.05, this.night)) * (1 + over*.25); this.R.exposure = force ? ex : damp(this.R.exposure, ex, 1.6, dt); this.amb = L; this.R.eye?.set(lerp(.27, .045, this.night), lerp(.85, .52, this.night), lerp(2.0, 1.3, this.night), .8);
    // refresh sky reflections when the light has changed noticeably
    const key = this.hours * 6 + cl * 20; if (force || Math.abs(key - this.envT) > (Math.abs(h) < .25 ? .5 : 1.5)) { this.envT = key; const rt = this.pm.fromScene(this.envScene, 0, 1, 100); this.R.scene.environment = rt.texture; this.old?.dispose(); this.old = rt; }
    this.R.scene.environmentIntensity = (this.envK ?? 1.45) + (1 - (this.envK ?? 1.45))*this.night;   // skylight in the shade
  }
  set(hours, weather) { if (hours !== undefined) this.hours = hours; if (weather) { this.target = { clear:{cloud:.22,rain:0,haze:.9}, fair:{cloud:.38,rain:0,haze:1}, haze:{cloud:.15,rain:0,haze:2.6}, cloudy:{cloud:.72,rain:0,haze:1.3}, rain:{cloud:.95,rain:1,haze:1.8} }[weather] || this.target; this.weather = weather; } }
}
