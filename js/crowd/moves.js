// What people in a crowd do. One table for the skinned people nearby and for the small pictures used far away, so both always show the same moment.
// n0 / n1 = pictures per cycle seen from eye level / from above; rate = cycles per second, or per beat when beat = 1; span = part of the clip that makes one cycle.
// The first clip that exists is used; {m,f} = different clips for men and women.
const M = [
  ['idle',   ['idle_neutral_1'],                          2,1, 0, 0],
  ['idle2',  ['idle_neutral_2'],                          2,1, 0, 0],
  ['listen', ['listen'],                                  1,1, 0, 0],
  ['arms',   ['arms_crossed'],                            1,1, 0, 0],
  ['talk',   ['talk_excited'],                            2,1, 0, 0],
  ['chant',  ['chant_fist','chant'],                      4,2, .5, 1, { chant:.5 }],
  ['clap',   ['clap_chest', { m:'clap_1', f:'clap_2' }],  2,1, .5, 1, { clap_1:.42, clap_2:.34 }],
  ['cheer',  ['chant_both', { m:'cheer_2', f:'wave_2' }], 2,1, .25, 1],
  ['sway',   ['sway','wave_2'],                           2,1, .25, 1],
  ['film',   ['film'],                                    1,1, 0, 0],
  ['sign',   ['sign_pump','hold_sign'],                   2,1, .5, 1],
  ['flag',   ['flag_big','wave_flag'],                    4,2, .25, 1],
  ['mega',   ['mega_chant','megaphone'],                  1,1, .25, 1],
  ['drum',   ['drum_march','drum'],                       2,1, .25, 1],
  ['walk',   ['walk_neutral_1'],                          6,3, 0, 0],
  ['run',    ['run_neutral_1'],                           4,2, 0, 0],
  ['sit',    ['link_arms_sit','sit_ground'],              1,1, 0, 0],
  ['lie',    ['lie_road'],                                1,1, 0, 0],
  ['hands',  ['hands_up'],                                1,1, 0, 0],
  ['cover',  ['cover_nose'],                              1,1, 0, 0],
  ['text',   ['phone_text'],                              1,1, 0, 0],
  ['guard',  ['block'],                                   1,1, 0, 0],
  ['push',   ['push'],                                    1,1, 0, 0],
  ['light',  ['phone_light','film'],                      1,1, .25, 1],
  ['jump',   ['jump_chant','chant_fist','chant'],         3,1, .5, 1, { chant:.5 }],
  ['clap2',  ['clap_high','cheer_2'],                     2,1, .5, 1],
];
export const MV = Object.fromEntries(M.map((m, i) => [m[0], i])), NMV = M.length, AZ = 5;
/** looks up the clips: list of { name, n0, n1, b0, b1, rate, beat, m:{c,span}, f:{c,span} }; b0/b1 = number of the first picture */
export function moves(lib) {
  let k = 0; const L = M.map(([name, clips, n0, n1, rate, beat, span = {}]) => { const get = s => { for (const c of clips) { const n = typeof c === 'string' ? c : c[s], q = lib.get(n, s); if (q) return { c:q, span:span[n] || 1 }; } return { c:lib.get('idle_neutral_1', s), span:1 }; }, m = get('m'), f = get('f'); return { name, n0, n1, beat, rate:rate || 1/(m.c.dur*m.span), m, f }; });
  for (const q of L) { q.b0 = k; k += q.n0*AZ; } for (const q of L) { q.b1 = k; k += q.n1*AZ; } L.cells = k; return L;
}
