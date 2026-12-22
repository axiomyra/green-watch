// node test.js
const assert = require('assert'), G = require('./green-watch.js');

// NDVI by hand: (0.5 - 0.1) / (0.5 + 0.1) = 0.667, and an empty pixel must not divide by zero
{ const v = G.ndvi({ red: new Float32Array([0.1, 0]), nir: new Float32Array([0.5, 0]) }); assert(Math.abs(v[0] - 2 / 3) < 1e-6); assert.strictEqual(v[1], 0); }
// nothing changed: nothing reported
for (let seed = 1; seed <= 10; seed++) { const s = G.scenes(160, seed, 0); assert.strictEqual(G.findLoss(s.before, s.after, s.size).patches.length, 0, 'false alarm'); }
let worst = 1, found = 0, real = 0;
for (let seed = 1; seed <= 20; seed++) {
  const s = G.scenes(160, seed, 3), { mask, patches } = G.findLoss(s.before, s.after, s.size); let both = 0, either = 0;
  mask.forEach((m, i) => { both += m & s.truth[i]; either += m | s.truth[i]; }); if (either) worst = Math.min(worst, both / either);
  found += patches.reduce((a, p) => a + p.hectares, 0); real += s.truth.reduce((a, b) => a + b, 0) / 100;
}
console.log(`20 test areas: ${found.toFixed(0)} hectares found, ${real.toFixed(0)} really cleared; worst overlap ${(worst * 100).toFixed(0)}%`);
assert(worst > 0.85); assert(Math.abs(found / real - 1) < 0.05);
console.log('green-watch: all tests passed');
