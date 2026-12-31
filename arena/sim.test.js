// node arena/sim.test.js
const assert = require('assert'), S = require('./sim.js');
const P = n => Array.from({ length: n }, (_, i) => ({ name: 'B' + i, bot: true }));
const type = id => S.TYPES.findIndex(t => t.id === id);

// Cada objeto quita exactamente su daño; el refrigerador mata de un golpe
for (const T of S.TYPES) {
  const s = S.create(1, [{ name: 'a' }, { name: 'b' }]), [a, b] = s.f;
  Object.assign(a, { x: 0, z: 0, dx: 1, dz: 0, safe: 0 }); Object.assign(b, { x: 3, z: 0, safe: 0 });
  s.o = [{ k: type(T.id), st: 'floor', x: 0.5, z: 0, y: 0, vx: 0, vy: 0, vz: 0, by: -1, t: 0 }];
  S.step(s, [{ act: true }], 1 / 60); assert.equal(a.hold, 0);
  for (let i = 0; i < 60; i++) S.step(s, [], 1 / 60);
  S.step(s, [{ act: true }], 1 / 60); assert.equal(a.hold, -1);
  for (let i = 0; i < 60; i++) S.step(s, [], 1 / 60);
  assert.equal(b.hp, 100 - T.dmg, T.id);
  assert.equal(a.ko, T.dmg >= 100 ? 1 : 0);
}

// Misma semilla, misma partida
const run = seed => { const s = S.create(seed, P(4)); while (!s.over) S.step(s, [], 1 / 60); return s; };
assert.deepEqual(run(7), run(7));

// Partidas de bots: nadie sale de la arena ni se queda con números rotos
let ko = 0; const N = 40, used = {};
for (let n = 0; n < N; n++) {
  const s = S.create(n * 991, P(4));
  while (!s.over) {
    S.step(s, [], 1 / 60);
    for (const f of s.f) assert(Math.hypot(f.x, f.z) <= S.R + 0.01 && f.hp >= 0 && f.hp <= 100);
    for (const o of s.o) assert(Number.isFinite(o.x + o.y + o.z));
    for (const e of s.ev) if (e.e === 'hit') used[S.TYPES[e.k].id] = (used[S.TYPES[e.k].id] || 0) + 1;
  }
  ko += s.f.reduce((a, f) => a + f.ko, 0);
}
console.log('ok · KO por partida:', (ko / N).toFixed(1), '· golpes por objeto:', used);
