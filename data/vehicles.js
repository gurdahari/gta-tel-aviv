// Driving character of every vehicle. Edit freely: masses in kg, power in kW, torque in Nm, distances in metres.
// Geometry (wheel positions, size) comes from the 3D model; `geo` here is only a fallback.
const G4 = [3.6, 2.05, 1.38, 1.03, 0.84, 0.69];
export const SPEC = {
  hatch:   { mass:1180, kw:81,  nm:172, idle:800, red:6500, peak:4000, gears:G4, final:4.1, drive:0,   mu:1.02, cg:.53, front:.61, cda:.68, fF:1.42, fR:1.55, arbF:9e3, arbR:9e3, top:190, geo:{len:4.05,wid:1.76,hei:1.48,wb:2.55,track:1.51,r:.305} },
  sedan:   { mass:1460, kw:118, nm:250, idle:750, red:6400, peak:3200, gears:[3.9,2.3,1.5,1.13,.86,.68], final:3.75, drive:0, mu:1.05, cg:.54, front:.59, cda:.64, fF:1.35, fR:1.45, arbF:12e3, arbR:9e3, top:212, geo:{len:4.7,wid:1.83,hei:1.45,wb:2.78,track:1.57,r:.325} },
  suv:     { mass:1780, kw:147, nm:360, idle:750, red:5800, peak:2400, gears:[4.2,2.5,1.6,1.2,.9,.7], final:3.7, drive:.45, mu:1.0, cg:.66, front:.56, cda:.86, fF:1.4, fR:1.5, arbF:19e3, arbR:15e3, top:205, geo:{len:4.65,wid:1.88,hei:1.7,wb:2.72,track:1.6,r:.36} },
  ev:      { mass:1950, kw:220, nm:420, ev:1, gears:[9.2], final:1, red:16000, drive:.35, mu:1.06, cg:.47, front:.48, cda:.6, fF:1.5, fR:1.6, arbF:17e3, arbR:15e3, top:210, geo:{len:4.72,wid:1.9,hei:1.6,wb:2.88,track:1.63,r:.35} },
  sport:   { mass:1480, kw:331, nm:530, idle:850, red:7400, peak:3600, gears:[3.5,2.2,1.55,1.18,.95,.78,.64], final:3.6, shift:.12, drive:1, mu:1.24, cg:.45, front:.44, cda:.66, cla:.55, fF:1.95, fR:2.05, arbF:20e3, arbR:16e3, top:295, steer:36, geo:{len:4.45,wid:1.9,hei:1.27,wb:2.5,track:1.62,r:.34} },
  taxi:    { base:'sedan', mass:1520, kw:125 },
  police:  { base:'sedan', mass:1640, kw:195, nm:390, drive:.4, mu:1.1, fF:1.55, fR:1.65, arbF:15e3, arbR:12e3, top:235, toughness:1.7 },
  van:     { mass:2250, kw:128, nm:350, idle:800, red:4400, peak:1900, gears:[4.4,2.5,1.55,1.1,.82,.66], final:3.9, drive:1, mu:.94, cg:.82, front:.52, cda:1.7, fF:1.45, fR:1.7, arbF:26e3, arbR:12e3, top:165, geo:{len:5.6,wid:2.02,hei:2.5,wb:3.5,track:1.72,r:.35} },
  sherut:  { base:'van', mass:3100, nm:380 },
  pickup:  { mass:2050, kw:140, nm:420, idle:750, red:4600, peak:2000, gears:[4.7,2.8,1.8,1.3,1,.78], final:3.7, drive:.5, mu:.96, cg:.74, front:.57, cda:1.15, fF:1.45, fR:1.75, arbF:22e3, arbR:7e3, top:180, geo:{len:5.3,wid:1.92,hei:1.82,wb:3.15,track:1.62,r:.385} },
  ambulance:{ base:'van', mass:3000, kw:140, nm:430, toughness:1.3 },
  truck:   { mass:7600, kw:160, nm:820, idle:650, red:2700, peak:1400, gears:[6.7,3.9,2.4,1.55,1,.75], final:4.3, drive:1, mu:.82, cg:1.15, front:.42, cda:5.2, fF:1.5, fR:1.8, arbF:9e4, arbR:9e4, top:115, steer:42, toughness:3, geo:{len:7.6,wid:2.4,hei:3.1,wb:4.2,track:1.95,r:.46} },
  bus:     { mass:12200, kw:210, nm:1150, idle:600, red:2300, peak:1250, gears:[5.6,3.3,2.05,1.4,1,.76], final:5.3, drive:1, mu:.82, cg:1.05, front:.38, cda:6.2, fF:1.15, fR:1.25, arbF:16e4, arbR:18e4, top:85, steer:50, toughness:4, geo:{len:12,wid:2.55,hei:3.05,wb:5.9,track:2.1,r:.48} },
  watercannon:{ mass:18500, kw:300, nm:1800, idle:600, red:2200, peak:1200, gears:[6.6,4.1,2.6,1.7,1.2,.85], final:5.1, drive:.4, mu:.8, cg:1.35, front:.48, cda:7.4, fF:1.35, fR:1.4, arbF:26e4, arbR:26e4, top:92, steer:42, toughness:9, geo:{len:8.6,wid:2.55,hei:3.6,wb:4.6,track:2.1,r:.56} },
  kiosk_truck:{ base:'van', mass:3300, kw:95, top:120 },
  cart:    { mass:28, kw:0, nm:0, gears:[1], final:1, drive:1, mu:.4, cg:.45, front:.5, cda:.3, fF:4, fR:4, arbF:0, arbR:0, top:20, geo:{len:.95,wid:.58,hei:1.02,wb:.6,track:.45,r:.06} },
  // two wheels
  scooter: { bike:1, mass:125, rider:75, kw:9.5, nm:12, ev:1, gears:[7.5], final:1, red:9000, drive:1, mu:.95, cg:.55, front:.46, cda:.6, fF:1.9, fR:2.0, top:98, steer:38, geo:{len:1.95,wid:.7,hei:1.15,wb:1.35,track:0,r:.25} },
  motorbike:{ bike:1, mass:198, rider:75, kw:70, nm:87, idle:1200, red:10500, peak:7500, gears:[2.9,2.05,1.65,1.4,1.23,1.1], final:4.9, shift:.1, drive:1, mu:1.12, cg:.6, front:.5, cda:.5, fF:2.0, fR:2.1, top:218, steer:32, geo:{len:2.1,wid:.78,hei:1.12,wb:1.44,track:0,r:.31} },
  policebike:{ base:'motorbike', mass:235, kw:78 },
  escooter:{ bike:1, mass:19, rider:72, kw:.75, nm:18, ev:1, gears:[1.5], final:1, red:2000, drive:1, mu:.8, cg:.75, front:.45, cda:.55, fF:3, fR:3, top:27, steer:45, geo:{len:1.2,wid:.5,hei:1.2,wb:.92,track:0,r:.125} },
  bicycle: { bike:1, mass:14, rider:72, kw:.42, nm:42, ev:1, gears:[1.05], final:1, red:900, drive:1, mu:.85, cg:.85, front:.45, cda:.5, fF:4, fR:4, top:34, steer:45, geo:{len:1.75,wid:.6,hei:1.05,wb:1.05,track:0,r:.34} },
};
export function spec(type) {
  let s = SPEC[type] || SPEC.sedan;
  while (s.base) { const b = SPEC[s.base]; s = { ...b, ...s, base: b.base }; }
  return s;
}
// friction of every ground material (multiplies the tyre's own grip) and rolling drag
export const SURFACE = {
  0:{mu:1,   roll:1,   name:'asphalt'}, 1:{mu:1, roll:1, name:'highway'}, 2:{mu:.93, roll:1.1, name:'paver'}, 3:{mu:.86, roll:1.3, name:'path'},
  4:{mu:.88, roll:1,   name:'plaza'},  5:{mu:.66, roll:2.6, name:'gravel'}, 6:{mu:.56, roll:4.5, name:'grass'}, 7:{mu:.6, roll:4, name:'soil'},
  8:{mu:.92, roll:1,   name:'concrete'}, 19:{mu:.6, roll:4, name:'ballast'}, 25:{mu:.95, roll:1.2, name:'rubber'}, 32:{mu:.98, roll:1, name:'cycle'}, 33:{mu:.62, roll:3.5, name:'pitch'}, 34:{mu:.88, roll:1.3, name:'yard'},
};
// how much the game helps the driver; help: 0 = pure simulation, 1 = strongest grip, quickest steering, slides that end by themselves
export const ASSIST = {
  easy:   { counter:.85, abs:1, tcs:1,  esc:.75, steerRate:3.6, help:1 },
  normal: { counter:.72, abs:1, tcs:.7, esc:.35, steerRate:3.4, help:.85 },
  pro:    { counter:.35, abs:1, tcs:.25, esc:0,  steerRate:3.2, help:.25 },
};
