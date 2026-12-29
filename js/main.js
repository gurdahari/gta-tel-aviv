// The game object: loads everything, owns all systems and runs the frame loop.
import { THREE, U } from './render/shared.js';
import { Renderer, PRESETS } from './render/renderer.js';
import { loadPack, progress, clamp, idle, Emitter } from './core/util.js';
import { store, t } from './core/i18n.js';
import { loadTextures } from './world/textures.js';
import { City } from './world/city.js';
import { Graph } from './world/graph.js';
import { Ground } from './world/ground.js';
import { Buildings } from './world/buildings.js';
import { Fields } from './world/field.js';
import { Plants } from './world/plants.js';
import { Props } from './world/props.js';
import { Dining } from './world/dining.js';
import { Signals } from './world/signals.js';
import { NightLights } from './world/nightlights.js';
import { Landmarks } from './world/landmarks.js';
import { Facades } from './world/facades.js';
import { Sky } from './world/sky.js';
import { VehicleLook } from './vehicles/visual.js';
import { Cars, Car } from './actors/cars.js';
import { Physics } from './phys/world.js';
import { Bodies } from './actors/bodies.js';
import { People } from './actors/people.js';
import { Bubbles } from './ui/bubbles.js';
import { CameraRig } from './player/camera.js';
import { Input } from './player/input.js';
import { Player } from './player/player.js';
import { Sound } from './audio/audio.js';
import { Scape } from './audio/scape.js';
import { Particles, Skids } from './fx/particles.js';
import { Breakables } from './fx/breakables.js';
import { Hud } from './ui/hud.js';
import { Touch, coarse } from './ui/touch.js';
import { Menu } from './ui/menu.js';
import { CityMap } from './ui/map2d.js';
import { Rally } from './crowd/rally.js';
import { PLACE } from '../data/rally.js';
import { Inside } from './world/inside.js';
import { PURSE } from '../data/mall.js';
export class Game extends Emitter {
  constructor(canvas) { super(); this.canvas = canvas; this.time = 0; this.paused = false; this.sys = []; this.state = 'load'; }
  fail(e) { this.menu ||= new Menu(this); this.menu.fail(e); }
  async start(o = {}) {
    const mark = n => (this.marks ||= []).push([n, Math.round(performance.now())]), p = new URLSearchParams(location.search), manual = o.manual || p.has('manual');
    this.menu = new Menu(this); if (!manual) this.menu.loading(); const step = async v => { this.menu.bar?.(v); if (!manual) await idle(); };
    const preset = o.preset || p.get('q') || store.get('q', null) || this.guess(); this.R = new Renderer(this.canvas, PRESETS[preset] ? preset : 'high', o.over); mark('renderer');
    const [pack, tex, phys, plants, lms, look, bod, fk] = await Promise.all([loadPack('assets/city/city.pack.json'), loadTextures(this.R.q), Physics.create(), Plants.load(), Landmarks.load(), VehicleLook.load(), Bodies.load(), Facades.load()]); mark('loaded'); await step(84);
    this.phys = phys; this.tex = tex; this.city = new City(pack); this.city.graph = this.graph = new Graph(this.city); mark('graph');
    this.ground = new Ground(this.city, tex, this.R); mark('ground'); await step(88); this.buildings = new Buildings(this.city, tex, this.R, this.R.q, lms.flatMap(l => l.meta.replaces || [])); this.facades = new Facades(this, fk.dna, fk.kit); mark('buildings'); await step(92); phys.city(this.ground, this.buildings); mark('physics'); this.landmarks = new Landmarks(this); for (const l of lms) this.landmarks.add(l); await step(94);
    this.fields = new Fields(this.R.scene); this.plants = plants; plants.build(this.city, tex, this.R, this.fields); plants.solid(phys); mark('plants'); this.props = new Props(this.city, tex, this.R, this.fields, phys); mark('props'); this.dining = new Dining(this); mark('dining'); this.signals = new Signals(this); this.sys.push(this.signals); mark('signals'); await step(96); this.sky = new Sky(this.R); this.look = look; look.init(this.R); this.groundInfo = (x, y, z) => this.ground.surfaceAt(x, y, z);
    this.input = new Input(this.canvas); this.input.sens = store.get('sens', 1); this.sound = new Sound(); this.sound.vol.master = store.get('vol', .9); this.sound.vol.music = store.get('music', .6); this.rig = new CameraRig(this.R, phys); this.bodies = new Bodies(this.R, bod); this.player = new Player(this); this.particles = new Particles(this); this.skids = new Skids(this); this.breakables = new Breakables(this); this.sys.push(this.breakables, this.particles); if (look.pack) { this.cars = new Cars(this); this.sys.push(this.cars); } this.people = new People(this, this.bodies); this.sys.push(this.people); this.nights = new NightLights(this); this.rally = new Rally(this); this.sys.push(this.rally); this.inside = new Inside(this); this.sys.push(this.inside); this.player.money = PURSE; mark('cars');
    this.scape = new Scape(this); this.map = new CityMap(this); mark('map'); this.hud = new Hud(this); this.touch = new Touch(this); this.bubbles = new Bubbles(this); this.hud.show(false); this.ready = true; this.state = 'home'; mark('ready'); addEventListener('resize', () => this.R.resize()); document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'play') this.pause(); }); this.input.onLock = on => { if (!on && this.state === 'play' && this.input.device !== 'pad' && !this.input.free) this.pause(); };
    this.people.load().catch(e => console.warn('people', e)); if (!manual) { await step(100); this.sky.set(16.1, 'clear'); this.menu.home(); this.loop(); }
  }
  /** a careful first guess of the picture quality; the user can change it, and the picture size adapts while playing */
  guess() { if (coarse()) return 'low'; let gpu = ''; try { const c = document.createElement('canvas').getContext('webgl2'), e = c?.getExtension('WEBGL_debug_renderer_info'); gpu = String(e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''); } catch {} const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 8; if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) return 'low'; if (/RTX|RX [67]\d{3}|RX 9\d{3}|M[2-9] (Pro|Max|Ultra)|Arc/i.test(gpu)) return 'high'; if (/GTX|RX|Radeon Pro|Apple M|Quadro|Iris.*Xe/i.test(gpu)) return 'medium'; if (/Intel|UHD|HD Graphics|Mali|Adreno|PowerVR|Vega/i.test(gpu) || cores <= 4 || mem <= 4) return 'low'; return 'medium'; }
  /** do something later, in game time (stops with the pause) */
  after(s, f) { (this.later ||= []).push([this.time+s, f]); }
  timers() { const L = this.later; if (!L?.length) return; for (let i = 0; i < L.length; i++) if (L[i][0] <= this.time) { const f = L[i][1]; L.splice(i--, 1); f(); } }
  // ------------------------------------------------------------------ states
  begin() { this.sound.start(); this.menu.clear(); this.state = 'play'; this.hud.show(true); this.input.wantLock = true; this.input.lock(); if (!this.started) { this.started = true; this.spawn(); this.hud.title(t('title'), t('preview')); this.hints = 14; } this.rig.cut(); this.canvas.focus(); }
  /** straight into a rally evening: loads the crowd behind a cover, then puts the player on foot into the middle of the street */
  /** the rally is over: the street opens again */
  homeward() { this.rally.stop(); this.resume(); this.hud.title(t('rallyover'), t('rallyoversub'), 3600); }
  async evening(year) { if (this.rally.busy) return; this.state = 'load'; this.sound.start(); this.menu.loading(); this.menu.bar?.(12); this.sky.set(20.05, 'clear'); this.started = true; const x = 268, z = -57; this.player.leaveNow?.(); this.player.place(x, z, Math.PI/2); this.rig.yaw = Math.PI/2; this.rig.pitch = .1; let k = 0; const n = await this.rally.start(year, { step:() => { this.menu.bar?.(12+86*(1-Math.exp(-++k/60))); return idle(); } }); this.menu.clear(); this.state = 'play'; this.hud.show(true); this.input.wantLock = true; this.input.lock(); const R = this.rally.R; this.hud.title(t(R), t(R.sub), 5200); this.hints = 0; this.rig.cut(); this.canvas.focus(); return n; }
  pause() { if (this.state !== 'play') return; this.state = 'pause'; this.input.wantLock = false; this.input.unlock(); this.menu.pause(); this.sound.set('master', this.sound.vol.master); this.sound.ctx?.suspend?.(); this.scape.hush(); }
  resume() { this.menu.clear(); this.state = 'play'; this.sound.ctx?.resume?.(); this.input.wantLock = true; this.input.lock(); this.canvas.focus(); }
  /** what has to survive when a new version of the page replaces the one being played */
  snap() { if (!this.started) return this.saved || {}; const p = this.player.pos, v = this.player.car?.v; return { v:1, x:+p.x.toFixed(1), z:+p.z.toFixed(1), car:this.player.car?.type || null, c1:this.player.car?.c1, yaw:v ? Math.atan2(v.fx, v.fz) : this.player.yaw, hours:+this.sky.hours.toFixed(2), weather:this.sky.weather || 'clear' }; }
  spawn() { const S = this.saved?.v === 1 ? this.saved : null, sx = S ? S.x : 20, sz = S ? S.z : -58, n = this.graph.nearest(sx, sz, undefined, 80, l => S || l.cls === 'primary' || l.cls === 'secondary') || this.graph.nearest(20, -58); if (S) this.sky.set(S.hours, S.weather); const q = this.graph.at(n.l, clamp(n.s, 6, n.l.len-6), n.l.off[n.l.off.length > 1 ? 1 : 0]); this.player.place(q.x, q.z, q.yaw); if (this.cars) { const T = S && this.look.has(S.car) ? S.car : this.look.has('sedan') ? 'sedan' : this.cars.any; const c = new Car(T, { x:q.x, y:q.y+.05, z:q.z, yaw:q.yaw, c1:S?.c1 || [.46,.030,.020], dirt:.08 }); this.player.enter(c, true); this.cars.clear(c, 2); } }
  blips() { return []; }
  loop() { let last = performance.now(); const f = t => { requestAnimationFrame(f); const dt = clamp((t - last) / 1000, .001, .1); last = t; this.ft = (this.ft || dt)*.95+dt*.05; if (this.state === 'play' || this.state === 'home') this.R.adapt(dt*1000, this.R.preset === 'low' ? 23 : 19); try { this.frame(dt); } catch (e) { if (!this.err) { this.err = e; console.error(e); } } }; requestAnimationFrame(f); }
  frame(dt) {
    if (this.state === 'load') return; const play = this.state === 'play', I = this.input; I.poll(); if (play && I.press('pause')) { this.pause(); I.end(); return; } const sim = play ? dt : 0; if (this.state !== 'pause') { this.time += dt; this.timers(); }
    this.streamT = (this.streamT || 0)-dt; if (play && this.streamT <= 0) { this.streamT = .3; this.phys.focus([this.player.pos]); }
    if (play) { this.player.update(dt); this.phys.update(dt, h => { this.cars?.pre(h); this.people.pre(h); this.player.pre(h); }, () => this.cars?.post()); } if (this.state !== 'pause') { this.sky.update(dt); this.graph.tick(dt); }
    this.bodies.begin(); for (const s of this.sys) s.update(sim); if (play) this.player.late(dt); else if (this.state === 'home') this.orbit(dt); this.bodies.end(); this.bubbles.update();
    const c = this.R.cam; c.updateMatrixWorld(); this.sound.listener(c); this.scape.update(sim); this.world(c, dt); if (play) { this.hud.update(dt); this.tips(dt); } this.touch.update(); this.R.render(dt, this.time, this.focus || c.position); I.end();
  }
  world(c, dt, force) { this.buildings.update(c.position); this.ground.update(c.position); this.landmarks.update(c.position, dt); this.fields.update(c, this.R.q.detail, force); this.nights.update(); this.facades?.update(c, dt, force); }
  orbit(dt) { const c = this.R.cam, a = this.oa = (this.oa ?? .6)+dt*.018, x = 90+Math.cos(a)*150, z = -70+Math.sin(a)*105; c.up.set(0,1,0); c.fov = 52; c.updateProjectionMatrix(); c.position.set(x, this.city.T(x, z)+34, z); c.lookAt(150, this.city.T(150, -70)+18, -78); }
  tips(dt) { const h = this.player.hint(); if (this.hints > 0 && !this.touch.on) { this.hints -= dt; this.hud.hint(h || [['W A S D', ''], [t('k_hand'), ''], [t('k_cam'), ''], [t('k_enter'), ''], [t('k_reset'), '']].map(([a, b]) => b ? [a, b] : ['', a])); } else this.hud.hint(h); }
  /** still picture for tests: camera at x,y,z (y above ground) looking at a point */
  shot(x, h, z, tx, th, tz, fov = 60, hours, weather) { const c = this.R.cam, T = (a, b) => this.city.T(a, b); c.fov = fov; c.updateProjectionMatrix(); c.up.set(0, 1, 0); c.position.set(x, T(x, z) + h, z); c.lookAt(tx, T(tx, tz) + th, tz); if (hours !== undefined || weather) this.sky.set(hours, weather); this.sky.update(0, true); this.R.first = true; c.updateMatrixWorld(); this.bodies.begin(); for (const s of this.sys) s.update(.016, true); if (this.started) this.player.hero.draw(this.player, 0); this.bodies.end(); this.world(c, .016, true); this.R.render(.016, this.time, c.position); return { calls:this.R.calls, tris:this.R.tris }; }
  /** picture from the player's own camera, for tests */
  see() { const c = this.R.cam; this.R.first = true; c.updateMatrixWorld(); this.bodies.begin(); for (const s of this.sys) s.update(0); this.player.hero.draw(this.player, 0); this.bodies.end(); this.bubbles.update(); this.hud.last = 1; this.hud.update(.05); this.world(c, .016, true); this.R.render(.016, this.time, c.position); return { calls:this.R.calls, tris:this.R.tris, at:c.position.toArray().map(v => +v.toFixed(2)) }; }
  /** test helper: run n frames without real time */
  run(n, dt = 1/60, f) { for (let i = 0; i < n; i++) { f?.(i); if (i%18 === 0) this.phys.focus([this.player.pos]); this.player.update(dt); this.phys.update(dt, h => { this.cars?.pre(h); this.people.pre(h); this.player.pre(h); }, () => this.cars?.post()); this.graph.tick(dt); this.time += dt; this.timers(); this.bodies.begin(); for (const s of this.sys) s.update(dt); this.player.late(dt); this.bodies.end(); this.input.end(); } }
}
