// The city as a flat map: drawn once from the real ground mesh and building outlines, used by the minimap and the big map.
import { THREE } from '../render/shared.js';
export const MAPCOL = { bg:'#d8d3c6' };
const COL = { 0:[.36,.38,.41], 1:[.30,.33,.38], 2:[.80,.78,.73], 3:[.83,.80,.72], 4:[.88,.85,.77], 5:[.78,.73,.62], 6:[.50,.64,.40], 7:[.58,.62,.42], 8:[.72,.71,.68], 19:[.55,.52,.47], 25:[.74,.50,.40], 32:[.33,.52,.44], 33:[.42,.62,.42], 34:[.78,.76,.71] };
export class CityMap {
  constructor(g, ppm = 1.6) {
    this.g = g; const C = g.city, [x0, y0, x1, y1] = C.meta.play; this.x0 = x0-30; this.z0 = -y1-30; const Wm = x1-x0+60, Hm = y1-y0+60, lim = Math.min(4096, g.R.r.capabilities.maxTextureSize); this.s = Math.min(ppm, lim/Wm, lim/Hm); const W = this.W = Math.round(Wm*this.s), H = this.H = Math.round(Hm*this.s);
    const r = g.R.r, rt = new THREE.WebGLRenderTarget(W, H, { samples:4 }), cam = new THREE.OrthographicCamera(this.x0, this.x0+Wm, -this.z0, -(this.z0+Hm), -400, 400), pal = new Float32Array(40*3).fill(.8); for (const k in COL) pal.set(COL[k], k*3);
    cam.position.set(0, 0, 0); cam.up.set(0, 0, -1); cam.lookAt(0, -1, 0); cam.updateMatrixWorld(); const m = new THREE.ShaderMaterial({ uniforms:{ p:{ value:Array.from({length:40}, (_, i) => new THREE.Vector3(pal[i*3], pal[i*3+1], pal[i*3+2])) } }, vertexShader:'attribute float aL; flat varying int v; void main(){ v=min(int(aL+.5),39); gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }', fragmentShader:'uniform vec3 p[40]; flat varying int v; void main(){ gl_FragColor=vec4(p[v],1.); }', side:THREE.DoubleSide });
    const S = new THREE.Scene(); for (const o of g.ground.group.children) if (o.geometry?.attributes.aL && o.geometry.index?.count) { const q = new THREE.Mesh(o.geometry, m); q.frustumCulled = false; S.add(q); } const old = r.getRenderTarget(), ac = r.autoClear, cc = new THREE.Color(); r.getClearColor(cc); const ca = r.getClearAlpha(); r.autoClear = true; r.setClearColor(0xd8d3c6, 1); r.setRenderTarget(rt); const sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.clear(); r.render(S, cam); r.shadowMap.autoUpdate = sh; const px = new Uint8Array(W*H*4); r.readRenderTargetPixels(rt, 0, 0, W, H, px); r.setRenderTarget(old); r.setClearColor(cc, ca); r.autoClear = ac; rt.dispose();
    const c = this.cv = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), im = x.createImageData(W, H); for (let j = 0; j < H; j++) im.data.set(px.subarray((H-1-j)*W*4, (H-j)*W*4), j*W*4); x.putImageData(im, 0, 0);
    // buildings
    const b = C.buf, ps = this.s, n = b.bm.length/6; let ir = 0, iv = 0; x.lineWidth = 1; x.fillStyle = '#b9ae9b'; x.strokeStyle = '#9d917c';
    for (let k = 0; k < n; k++) { const nr = b.bn[ir++]; x.beginPath(); for (let r = 0; r < nr; r++) { const q = b.bn[ir++]; for (let i = 0; i < q; i++, iv++) { const X = (b.bv[iv*2]/20-this.x0)*ps, Y = (-b.bv[iv*2+1]/20-this.z0)*ps; i ? x.lineTo(X, Y) : x.moveTo(X, Y); } x.closePath(); } x.fill('evenodd'); x.stroke(); } this.ready = true;
  }
  px(x, z) { return [(x-this.x0)*this.s, (z-this.z0)*this.s]; }
}
