// 程序化噪声（可无缝平铺）：哈希、值噪声、fbm、脊状噪声
export { hash2, vnoise, fbm, ridge, noise2D };

function hash2(x, y, seed) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
function vnoise(x, y, period, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const p = period;
  const x0 = ((xi % p) + p) % p, x1 = (x0 + 1) % p;
  const y0 = ((yi % p) + p) % p, y1 = (y0 + 1) % p;
  const a = hash2(x0, y0, seed), b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed), d = hash2(x1, y1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// x,y ∈ [0,1) 的周期 fbm，period 为 2 的幂
function fbm(x, y, period, octaves, seed) {
  let amp = 0.5, sum = 0, norm = 0, p = period;
  for (let o = 0; o < octaves; o++) {
    sum += amp * vnoise(x * p, y * p, p, seed + o * 31);
    norm += amp; amp *= 0.5; p *= 2;
  }
  return sum / norm;
}
// 周期脊状噪声（裂纹/纹理）
function ridge(x, y, period, seed) {
  return 1 - Math.abs(vnoise(x * period, y * period, period, seed) * 2 - 1);
}

// 各向异性周期噪声（x 周期 px，y 周期 py）
function noise2D(x, y, px, py, seed) {
  const xi = Math.floor(x * px), yi = Math.floor(y * py);
  const xf = x * px - xi, yf = y * py - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % px) + px) % px, x1 = (x0 + 1) % px;
  const y0 = ((yi % py) + py) % py, y1 = (y0 + 1) % py;
  const a = hash2(x0, y0, seed), b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed), d = hash2(x1, y1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
