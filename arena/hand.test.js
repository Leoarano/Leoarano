// node arena/hand.test.js
const assert = require('assert'), { makeGrip, makeStick } = require('./hand.js');
const run = (list, g = makeGrip()) => list.map(o => g(o) ? 'P' : 'a').join('');
assert.equal(run([1.8, 1.8, 0.85, 0.85, 1.15]), 'aaPPa', 'abrir a medias suelta');
assert.equal(run([1.8, 0.85, 1.15, 0.85, 1.15, 0.85, 1.7, 0.9]), 'aPaPaPaP', 'ráfaga, un cambio por lectura');
assert.equal(run([1.8, 1.7, 1.6, 1.5, 1.45, 1.5]), 'aaaaaa', 'mano relajada no agarra');
let seed = 3; const rnd = () => ((seed = seed * 16807 % 2147483647) / 2147483647 - 0.5) * 0.14;
for (const [o, want] of [[0.88, 'P'], [1.75, 'a']]) { const r = run(Array.from({ length: 900 }, () => o + rnd()), makeGrip(want === 'P')); assert.equal(r, want.repeat(900), 'sin parpadeo'); }

// Joystick en el aire, a 30 lecturas por segundo y con temblor
const R = 0.06, sim = () => { const st = makeStick(); let t = 0, x = 0, y = 0, out; const lee = (f = false, c = false) => { t += 33; return out = st(x + rnd() * 0.02, y + rnd() * 0.02, R, t, c, f); };
  for (let i = 0; i < 10; i++) lee(false, true);
  return { a(nx, ny, ms, f) { const n = Math.max(1, Math.round(ms / 33)), sx = x, sy = y; for (let i = 1; i <= n; i++) { x = sx + (nx * R - sx) * i / n; y = sy + (ny * R - sy) * i / n; lee(f); } return out; }, q(ms, f) { let mov = 0; for (let i = 0; i < ms / 33; i++) { lee(f); if (out.x || out.z) mov++; } return mov; }, get out() { return out; } }; };
{ const s = sim(); assert.equal(s.q(20000), 0, 'quieta en el centro no camina'); }
for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1], [2.5, 0], [4, 1]]) { const s = sim(); s.a(...d, 150); s.q(600); const l = Math.hypot(...d); assert(s.out.x * d[0] / l + s.out.z * d[1] / l > 0.95, 'camina ' + d); s.a(0, 0, 200); assert.equal(s.q(5000), 0, 'vuelve al centro y se detiene ' + d); }
{ const s = sim(); s.a(1.2, 0, 150); s.a(-1.2, 0, 250); s.q(200); assert(s.out.x < -0.9, 'media vuelta'); s.a(0, -1.2, 250); s.q(200); assert(s.out.z < -0.9 && Math.abs(s.out.x) < 0.3, 'giro'); }
{ const s = sim(); for (let i = 0; i < 30; i++) { s.a(1.3 * (i % 2 ? 1 : -1), 0, 200); s.a(0, 0, 200, i % 3 === 0); s.q(130, true); } s.a(0, 0, 100); s.q(350); assert.equal(s.q(4000), 0, 'tras 30 lanzamientos en ráfaga, el centro sigue siendo el centro'); }
{ const s = sim(); s.a(0.5, 0, 200); s.q(1500); assert.equal(s.q(4000), 0, 'descansar cerca del centro también detiene'); }
// Con la sensibilidad más alta el mismo temblor pesa más, y aun así la mano quieta no camina
{ const st = makeStick(), hi = 0.06 * 0.19 / 0.32; let t = 0; for (let i = 0; i < 900; i++) { t += 33; const o = st(rnd() * 0.02, rnd() * 0.02, hi, t, i < 10); assert(!o.x && !o.z, 'temblor con sensibilidad muy alta'); } }
console.log('mano ok');
