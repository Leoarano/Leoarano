// node arena/hand.test.js
const assert = require('assert'), { makeGrip, makeStick } = require('./hand.js');
const run = (list, g = makeGrip()) => list.map(o => g(o) ? 'P' : 'a').join('');
assert.equal(run([1.8, 1.8, 0.85, 0.85, 1.15]), 'aaPPa', 'abrir a medias suelta');
assert.equal(run([1.8, 0.85, 1.15, 0.85, 1.15, 0.85, 1.7, 0.9]), 'aPaPaPaP', 'ráfaga, un cambio por lectura');
assert.equal(run([1.8, 1.7, 1.6, 1.5, 1.45, 1.5]), 'aaaaaa', 'mano relajada no agarra');
let seed = 3; const rnd = () => ((seed = seed * 16807 % 2147483647) / 2147483647 - 0.5) * 0.14;
for (const [o, want] of [[0.88, 'P'], [1.75, 'a']]) { const r = run(Array.from({ length: 900 }, () => o + rnd()), makeGrip(want === 'P')); assert.equal(r, want.repeat(900), 'sin parpadeo'); }

// Joystick en el aire, a 30 lecturas por segundo y con temblor, en las cinco sensibilidades
for (const R of [0.09, 0.073, 0.06, 0.047, 0.036]) {
  const mk = () => { const st = makeStick(); st(0, 0, R, true); return (x, y, f) => st(x * R + rnd() * 0.02, y * R + rnd() * 0.02, R, false, f); };
  let st = mk(), o;
  for (let i = 0; i < 900; i++) { o = st(0, 0); assert(!o.x && !o.z, 'en el centro, quieto'); }
  for (const [x, y] of [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2], [4, 0], [0.6, 0]]) {
    for (let i = 0; i < 1800; i++) { o = st(x, y); assert(o.x * x + o.z * y > 0, 'mano quieta a un lado: sigue caminando ' + [x, y]); }
    for (let i = 0; i < 150; i++) { o = st(0, 0); assert(!o.x && !o.z, 'vuelve al centro: se detiene ' + [x, y]); }
  }
  for (let i = 0; i < 300; i++) st(Math.sin(i) * 1.3, Math.cos(i * 0.7), i % 7 < 4); // ráfaga de agarrar y lanzar
  for (let i = 0; i < 300; i++) { o = st(0, 0); assert(!o.x && !o.z, 'tras la ráfaga, el centro sigue en su lugar'); }
}
console.log('mano ok');
