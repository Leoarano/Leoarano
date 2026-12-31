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

const duel = (d = 1.5) => { const s = S.create(1, [{ name: 'a' }, { name: 'b' }]); Object.assign(s.f[0], { x: 0, z: 0, dx: 1, dz: 0, safe: 0 }); Object.assign(s.f[1], { x: d, z: 0, dx: -1, dz: 0, safe: 0 }); s.o = []; return s; };
// Escudo: detiene lo ligero; lo pesado duele mucho menos; de espaldas no sirve; y se cansa
for (const T of S.TYPES) {
  const s = duel(3); s.o = [{ k: type(T.id), st: 'fly', x: 1, z: 0, y: 1.5, vx: T.v, vy: 1, vz: 0, by: 0, t: 0 }];
  for (let i = 0; i < 20; i++) S.step(s, [{}, { shield: true }], 1 / 60);
  assert.equal(100 - s.f[1].hp, T.dmg < 50 ? 0 : T.dmg < 100 ? Math.round(T.dmg / 4) : 50, 'escudo ' + T.id);
}
{ const s = duel(3); s.o = [{ k: 0, st: 'fly', x: 6, z: 0, y: 1.5, vx: -20, vy: 1, vz: 0, by: 0, t: 0 }]; s.f[1].en = 0.1; for (let i = 0; i < 20; i++) S.step(s, [{}, { shield: true }], 1 / 60); assert.equal(s.f[1].hp, 90, 'escudo agotado no cubre'); }
{ const s = duel(6); let t = 0; while (t < 20 && !s.ev.some(e => e.e === 'break')) { S.step(s, [{}, { shield: true }], 1 / 60); t += 1 / 60; } assert(t > 4 && t < 5, 'dura ' + t); }

// Caminar derecho hacia una columna la rodea
{ const s = S.create(1, [{ name: 'a' }]), f = s.f[0], p = S.PILLARS[0]; s.o = []; Object.assign(f, { x: p.x - 4, z: p.z + 0.05 }); for (let i = 0; i < 150; i++) S.step(s, [S.steer(f, 1, 0)], 1 / 60); assert(f.x > p.x + 2, 'rodea'); }

// Misma semilla, misma partida
const run = seed => { const s = S.create(seed, P(9)); while (!s.over) S.step(s, [], 1 / 60); return s; };
assert.deepEqual(run(7), run(7));

// Partidas de bots: nadie sale de la arena ni se queda con números rotos
let ko = 0; const N = 20, used = {};
for (let n = 0; n < N; n++) {
  const s = S.create(n * 991, P(9));
  while (!s.over) {
    S.step(s, [], 1 / 60);
    for (const f of s.f) assert(Math.hypot(f.x, f.z) <= S.R + 0.01 && f.hp >= 0 && f.hp <= 100);
    for (const o of s.o) assert(Number.isFinite(o.x + o.y + o.z));
    for (const e of s.ev) if (e.e === 'hit') { const n = S.TYPES[e.k].id; used[n] = (used[n] || 0) + 1; }
  }
  ko += s.f.reduce((a, f) => a + f.ko, 0);
}
console.log('ok · KO por partida:', (ko / N).toFixed(1), '· golpes por objeto:', used);

// Dificultad: el mismo jugador (un bot intermedio) debe rendir peor en cada nivel
const res = {};
for (const lvl of Object.keys(S.LEVELS)) {
  let win = 0, ko = 0, die = 0; const M = 40;
  for (let n = 0; n < M; n++) {
    const s = S.create(n * 77 + 5, [{ name: 'yo', bot: true, lvl: 'medio' }, ...P(8).map(p => ({ ...p, lvl }))]);
    while (!s.over) S.step(s, [], 1 / 60);
    if (S.ranking(s)[0].i === 0) win++; ko += s.f[0].ko; die += s.f[0].deaths;
  }
  res[lvl] = { gana: Math.round(win / M * 100) + '%', ko: +(ko / M).toFixed(1), muertes: +(die / M).toFixed(1) };
}
console.log(res); assert(res.facil.muertes < res.medio.muertes && res.medio.muertes < res.dificil.muertes);
