// Loads the surface and facade atlases into texture arrays.
import { THREE, U, atlasArray } from '../render/shared.js';
import { loadBitmap, loadJSON, idle } from '../core/util.js';
export async function loadTextures(q) {
  const T = 'assets/tex/', [mc, mn, info, fc, fn, fm, fi, ao, fh] = await Promise.all([loadBitmap(T+'mat_c.webp'), loadBitmap(T+'mat_n.webp'), loadJSON(T+'mat.json'), loadBitmap(T+'facade_c.webp'), loadBitmap(T+'facade_n.webp'), loadBitmap(T+'facade_m.webp'), loadJSON(T+'facade.json'), loadBitmap('assets/city/ao.webp'), loadBitmap(T+'facade_h.webp').catch(() => null)]);
  const s = q.tex, out = { info, facades: fi }; out.c = atlasArray(mc, 8, 4, s, true, q.aniso); await idle(); out.n = atlasArray(mn, 8, 4, s, false, q.aniso); await idle(); out.fc = atlasArray(fc, 8, 8, s, true, q.aniso); await idle(); out.fn = atlasArray(fn, 8, 8, s, false, q.aniso); await idle(); out.fm = atlasArray(fm, 8, 8, s, false, q.aniso);
  if (fh) { // relief: depth range of every tile lets the shader skip flat walls
    const cv = document.createElement('canvas'); cv.width = fh.width; cv.height = fh.height; const x = cv.getContext('2d', { willReadFrequently:true }); x.drawImage(fh, 0, 0); const d = x.getImageData(0, 0, cv.width, cv.height).data, S = cv.width/8; out.range = []; for (let i = 0; i < 64; i++) { const h = new Uint32Array(256); for (let v = 0; v < S; v += 2) for (let u = 0; u < S; u += 2) h[d[((Math.floor(i/8)*S+v)*cv.width+(i%8)*S+u)*4]]++; const n = S*S/4*.004; let a = 0, b = 255, c = 0; while ((c += h[a]) < n) a++; c = 0; while ((c += h[b]) < n) b--; out.range.push(new THREE.Vector2((a-128)*.004, (b-128)*.004)); }
    out.fh = atlasArray(fh, 8, 8, 256, false, 4); } else out.range = Array.from({ length:64 }, () => new THREE.Vector2());
  for (const b of [mc, mn, fc, fn, fm, fh]) b?.close?.();
  const a = new THREE.Texture(ao); a.flipY = false; a.minFilter = a.magFilter = THREE.LinearFilter; a.generateMipmaps = false; a.needsUpdate = true; U.uAO.value = a; return out;
}
