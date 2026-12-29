import { TEXT } from '../../data/text.js';
let L = 'he'; try { L = localStorage.getItem('bk.lang') || ((navigator.language || 'he').startsWith('he') ? 'he' : 'he'); } catch {}
export const lang = () => L;
export const setLang = l => { L = l === 'en' ? 'en' : 'he'; try { localStorage.setItem('bk.lang', L); } catch {} document.documentElement.lang = L; document.documentElement.dir = L === 'he' ? 'rtl' : 'ltr'; };
/** text by key, or by an {he,en} pair; {x} is replaced from the second argument */
export const t = (k, v) => { const e = typeof k === 'string' ? TEXT[k] : k; let s = e ? (e[L] ?? e.he ?? e.en) : String(k); if (v) for (const q in v) s = s.replaceAll('{'+q+'}', v[q]); return s; };
export const store = { get(k, d) { try { const v = localStorage.getItem('bk.'+k); return v === null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('bk.'+k, JSON.stringify(v)); } catch {} } };
