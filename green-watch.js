// Finds places where plants have disappeared between two satellite-style images. No libraries.
// Method: NDVI = (near infrared - red) / (near infrared + red) for each date, then group the pixels where it dropped.
const GreenWatch = (() => {
  const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const ease = t => t * t * (3 - 2 * t), clamp = v => Math.min(1, Math.max(0, v));
  function noise(x, y, s) { const X = Math.floor(x), Y = Math.floor(y), u = ease(x - X), v = ease(y - Y), a = hash(X, Y, s), b = hash(X + 1, Y, s), c = hash(X, Y + 1, s), d = hash(X + 1, Y + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
  const cloud = (x, y, s) => (noise(x, y, s) * 8 + noise(x * 2, y * 2, s + 1) * 4 + noise(x * 4, y * 4, s + 2) * 2 + noise(x * 8, y * 8, s + 3)) / 15;

  // Made-up test images: forest, open ground and a river, on two dates, with `clearings` patches of forest removed.
  // Returns { size, before, after, truth }; before and after hold red and nir (reflectance, 0 to 1), truth marks the cleared pixels.
  function scenes(size = 160, seed = 1, clearings = 3) {
    const n = size * size, make = () => ({ red: new Float32Array(n), nir: new Float32Array(n) }), before = make(), after = make(), truth = new Uint8Array(n), plants = new Float32Array(n), water = new Uint8Array(n);
    for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
      plants[i] = 0.12 + 0.83 * ease(clamp((cloud(x / 42, y / 42, seed) - 0.36) / 0.16));
      const bank = Math.abs(x - size * (0.5 + 0.28 * Math.sin(y / size * 4.4 + seed)) - (cloud(x / 30, y / 30, seed + 50) - 0.5) * 30); if (bank < 3.2) water[i] = 1;
    }
    const spots = [];
    for (let k = 0; spots.length < clearings && k < 4000; k++) {
      const x = Math.floor((0.14 + 0.72 * hash(k, 1, seed)) * size), y = Math.floor((0.14 + 0.72 * hash(k, 2, seed)) * size), r = size * (0.055 + 0.045 * hash(k, 3, seed));
      if (spots.some(q => Math.hypot(q[0] - x, q[1] - y) < size * 0.27)) continue;
      let good = 0, all = 0; for (let b = -r; b <= r; b += 2) for (let a = -r; a <= r; a += 2) { const i = Math.round(y + b) * size + Math.round(x + a); all++; if (plants[i] > 0.75 && !water[i]) good++; }
      if (good / all > 0.93) spots.push([x, y, r]);
    }
    for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
      const cut = !water[i] && plants[i] > 0.5 && spots.some(([a, b, r]) => Math.hypot(x - a, y - b) < r * (0.72 + 0.56 * cloud(x / 9, y / 9, seed + 90)));
      truth[i] = cut ? 1 : 0;
      [[before, plants[i], 0], [after, cut ? 0.08 : plants[i] * 0.94, 7]].forEach(([img, p, s]) => { // the second date is a little drier everywhere
        const j = (hash(x, y, seed + 200 + s) - 0.5) * 0.03, k = (hash(x, y, seed + 300 + s) - 0.5) * 0.03;
        img.red[i] = (water[i] ? 0.05 : 0.24 - 0.2 * p) + j; img.nir[i] = (water[i] ? 0.02 : 0.27 + 0.23 * p) + k;
      });
    }
    return { size, before, after, truth };
  }

  const ndvi = ({ red, nir }) => red.map((r, i) => { const R = Math.max(0, r), N = Math.max(0, nir[i]); return R + N ? (N - R) / (N + R) : 0; });

  // Patches where NDVI fell by at least `drop`. Each is { pixels, hectares, x, y, w, h }, largest first.
  // `metres` is the width of one pixel: 10 for Sentinel-2.
  function findLoss(before, after, size, { drop = 0.25, minPixels = 20, metres = 10 } = {}) {
    const a = ndvi(before), b = ndvi(after), raw = a.map((v, i) => v > 0.3 && v - b[i] >= drop ? 1 : 0), mask = new Uint8Array(raw.length);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { // a pixel counts only if most of its neighbours agree
      let s = 0, k = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) if (x + u >= 0 && x + u < size && y + v >= 0 && y + v < size) { k++; s += raw[(y + v) * size + x + u]; }
      mask[y * size + x] = s * 2 > k ? 1 : 0;
    }
    const seen = new Uint8Array(mask.length), patches = [];
    for (let i = 0; i < mask.length; i++) if (mask[i] && !seen[i]) {
      const todo = [i], pixels = []; seen[i] = 1; let x0 = size, y0 = size, x1 = 0, y1 = 0;
      while (todo.length) { const p = todo.pop(), x = p % size, y = (p - x) / size; pixels.push(p); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        [[x > 0, p - 1], [x < size - 1, p + 1], [y > 0, p - size], [y < size - 1, p + size]].forEach(([ok, q]) => { if (ok && mask[q] && !seen[q]) { seen[q] = 1; todo.push(q); } }); }
      if (pixels.length >= minPixels) patches.push({ pixels, hectares: pixels.length * metres * metres / 10000, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }); else pixels.forEach(p => mask[p] = 0);
    }
    return { mask, patches: patches.sort((p, q) => q.pixels.length - p.pixels.length) };
  }
  return { scenes, ndvi, findLoss };
})();
if (typeof module !== 'undefined') module.exports = GreenWatch;
