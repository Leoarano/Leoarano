// node arena/hand.test.js
const assert = require('assert'), makeGrip = require('./hand.js');
const run = (list, g = makeGrip()) => list.map(o => g(o) ? 'P' : 'a').join('');
assert.equal(run([1.8, 1.8, 0.85, 0.85, 1.15]), 'aaPPa', 'abrir a medias suelta');
assert.equal(run([1.8, 0.85, 1.15, 0.85, 1.15, 0.85, 1.7, 0.9]), 'aPaPaPaP', 'ráfaga, un cambio por lectura');
assert.equal(run([1.8, 1.7, 1.6, 1.5, 1.45, 1.5]), 'aaaaaa', 'mano relajada no agarra');
let seed = 3; const rnd = () => ((seed = seed * 16807 % 2147483647) / 2147483647 - 0.5) * 0.14;
for (const [o, want] of [[0.88, 'P'], [1.75, 'a']]) { const r = run(Array.from({ length: 900 }, () => o + rnd()), makeGrip(want === 'P')); assert.equal(r, want.repeat(900), 'sin parpadeo'); }
console.log('mano ok');
