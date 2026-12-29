// Entry point: keeps the page alive with a clear message if the graphics cannot start.
import { Game } from './main.js';
const g = window.game = new Game(document.getElementById('view')), hot = window.claude?.hot;
const start = saved => { g.saved = saved; return g.start().catch(e => { console.error(e); g.fail?.(e); }); };
// a newly published version reloads the page: the place, vehicle and time of day are handed over
hot?.snapshot?.(() => g.snap());
if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});
