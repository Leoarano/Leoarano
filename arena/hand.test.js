// node arena/hand.test.js
const assert = require('assert'), { makeGrip, makeStick, apart } = require('./hand.js');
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
// Ráfaga con la palma corriéndose al cerrar: de pie no camina, y caminando no cambia de rumbo
for (const [ox, oy] of [[0.35, 0.3], [-0.4, 0.25], [0, 0.5]]) for (const every of [4, 6, 10]) for (const [x, y] of [[0, 0], [1.3, 0], [0, -1.3]]) {
  const R = 0.036, st = makeStick(); st(0, 0, R, true); let fist = false, since = 99, walks = 0;
  for (let i = 0; i < 900; i++) {
    if (i > 10 && i % every === 0) { fist = !fist; since = 0; } else since++;
    const k = fist ? 1 : 0, o = st((x + ox * k) * R + rnd() * 0.02, (y + oy * k) * R + rnd() * 0.02, R, false, since < 4, fist, since < 22);
    if (i > 40) { if (!x && !y) { if (o.x || o.z) walks++; } else assert((o.x * x + o.z * y) / 1.3 > 0.8, 'ráfaga caminando'); }
  }
  assert.equal(walks, 0, 'ráfaga de pie, sin caminar ' + [ox, oy, every]);
}
// Escudo: la misma mano contada dos veces no vale; dos manos separadas sí
const palm = (x, y, k = 1) => { const q = Array.from({ length: 21 }, () => ({ x, y })); q[0] = { x, y: y + 0.15 * k }; q[5] = { x: x - 0.05 * k, y }; q[9] = { x, y }; q[17] = { x: x + 0.05 * k, y }; return q; }, Z = 0.15 + 0.1 * 4 / 3;
for (const d of [0, 0.22, 0.41, 0.5]) assert(!apart(palm(0.3, 0.5), palm(0.3 + d * Z * 0.75, 0.5), 4 / 3), 'mano repetida ' + d);
for (const d of [0.9, 1.3, 2.3]) assert(apart(palm(0.2, 0.5), palm(0.2 + d * Z * 0.75, 0.5, 0.85), 4 / 3), 'dos manos ' + d);
assert(!apart(palm(0.2, 0.5), palm(0.8, 0.5, 0.35), 4 / 3), 'algo chico del fondo');
console.log('mano ok');
