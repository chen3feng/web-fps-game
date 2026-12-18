// 程序化 PBR 纹理生成（albedo / normal / roughness，可无缝平铺）与 Canvas 贴图辅助
import * as THREE from 'three';
import { maxAniso } from '../core/state.js';
import { PI, clamp01, lerp, smoothstep } from '../core/utils.js';
import { hash2, fbm, ridge, noise2D } from '../core/noise.js';

export { TEX, wrapTex, createPBR, makeCanvasTex, buildTextures };

/* ---------------- 程序化 PBR 纹理生成 ---------------- */
function wrapTex(t) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = maxAniso;
  t.needsUpdate = true;
  return t;
}
// fn(x, y, out) 填写 out.r/g/b (0..1 sRGB), out.rough, out.height
function createPBR(name, size, fn, opts = {}) {
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);
  const out = { r: 0.5, g: 0.5, b: 0.5, rough: 0.8, height: 0.5 };
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      fn(x / size, v, out);
      const i = y * size + x;
      albedo[i * 4] = clamp01(out.r) * 255;
      albedo[i * 4 + 1] = clamp01(out.g) * 255;
      albedo[i * 4 + 2] = clamp01(out.b) * 255;
      albedo[i * 4 + 3] = 255;
      const rv = clamp01(out.rough) * 255;
      rough[i * 4] = rv; rough[i * 4 + 1] = rv; rough[i * 4 + 2] = rv; rough[i * 4 + 3] = 255;
      height[i] = out.height;
    }
  }
  const strength = (opts.normalStrength ?? 2.2) * size / 256;
  for (let y = 0; y < size; y++) {
    const yu = ((y - 1 + size) % size) * size, yd = ((y + 1) % size) * size;
    for (let x = 0; x < size; x++) {
      const xl = (x - 1 + size) % size, xr = (x + 1) % size;
      const hL = height[y * size + xl], hR = height[y * size + xr];
      const hU = height[yu + x], hD = height[yd + x];
      let nx = (hL - hR) * strength, ny = (hU - hD) * strength, nz = 1;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv; ny *= inv; nz *= inv;
      const i = (y * size + x) * 4;
      normal[i] = (nx * 0.5 + 0.5) * 255;
      normal[i + 1] = (ny * 0.5 + 0.5) * 255;
      normal[i + 2] = (nz * 0.5 + 0.5) * 255;
      normal[i + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(albedo, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  wrapTex(map);
  const normalMap = new THREE.DataTexture(normal, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  normalMap.magFilter = THREE.LinearFilter; normalMap.minFilter = THREE.LinearMipmapLinearFilter;
  normalMap.generateMipmaps = true;
  wrapTex(normalMap);
  const roughnessMap = new THREE.DataTexture(rough, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  roughnessMap.magFilter = THREE.LinearFilter; roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.generateMipmaps = true;
  wrapTex(roughnessMap);
  return { name, map, normalMap, roughnessMap };
}
function makeCanvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = opts.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = maxAniso;
  t.needsUpdate = true;
  return t;
}

const TEX = {};
function buildTextures() {
  // ---- 混凝土 ----
  TEX.concrete = createPBR('concrete', 256, (x, y, o) => {
    const n = fbm(x, y, 4, 4, 101);
    const fine = fbm(x, y, 16, 2, 102);
    const blot = fbm(x, y, 2, 3, 103);
    const streak = smoothstep(0.52, 0.78, noise2D(x, y, 8, 2, 104)) * smoothstep(0.35, 0.75, blot);
    const cr = ridge(x, y, 4, 105);
    const crack = smoothstep(0.965, 0.998, cr) * 0.8;
    let v = 0.5 + (n - 0.5) * 0.22 + (fine - 0.5) * 0.09 - streak * 0.14 - crack * 0.3;
    o.r = v * 1.02; o.g = v * 1.0; o.b = v * 0.95;
    o.rough = 0.82 + (fine - 0.5) * 0.18 + streak * 0.08;
    o.height = 0.5 + (n - 0.5) * 0.35 + (fine - 0.5) * 0.25 - crack * 0.5;
  }, { normalStrength: 2.4 });

  // ---- 红砖 ----
  TEX.brick = createPBR('brick', 256, (x, y, o) => {
    const rows = 12, cols = 4;
    const row = Math.floor(y * rows);
    const fy = y * rows - row;
    const off = (row % 2) ? 0.5 : 0;
    const bx = x * cols + off;
    const col = Math.floor(bx) % cols;
    const fx = bx - Math.floor(bx);
    const mortar = (fx < 0.035 || fx > 0.965 || fy < 0.06 || fy > 0.94);
    const bn = fbm(x, y, 16, 2, 201);
    if (mortar) {
      const m = 0.5 + (bn - 0.5) * 0.18;
      o.r = m * 1.02; o.g = m * 0.98; o.b = m * 0.92; o.rough = 0.95; o.height = 0.12 + bn * 0.08;
    } else {
      const h = hash2(col, row, 202);
      const h2 = hash2(col, row, 203);
      const v = 0.78 + (h - 0.5) * 0.3;
      const dark = h2 < 0.12 ? 0.62 : 1;
      o.r = 0.52 * v * dark + (bn - 0.5) * 0.12;
      o.g = 0.25 * v * dark + (bn - 0.5) * 0.07;
      o.b = 0.18 * v * dark + (bn - 0.5) * 0.05;
      o.rough = 0.86 + (bn - 0.5) * 0.15;
      o.height = 0.75 + (bn - 0.5) * 0.22 + h * 0.08;
    }
  }, { normalStrength: 3.2 });

  // ---- 抹灰墙面（带污渍、剥落） ----
  TEX.plaster = createPBR('plaster', 256, (x, y, o) => {
    const n = fbm(x, y, 4, 4, 301);
    const fine = fbm(x, y, 16, 3, 302);
    const peel = smoothstep(0.62, 0.72, fbm(x, y, 4, 3, 303));
    const drip = smoothstep(0.55, 0.8, noise2D(x, y, 10, 2, 304)) * 0.5;
    const cr = smoothstep(0.97, 0.998, ridge(x, y, 4, 305));
    let r = 0.62 + (n - 0.5) * 0.2 + (fine - 0.5) * 0.08;
    let g = 0.58 + (n - 0.5) * 0.18 + (fine - 0.5) * 0.07;
    let b = 0.51 + (n - 0.5) * 0.16 + (fine - 0.5) * 0.06;
    r -= drip * 0.12; g -= drip * 0.12; b -= drip * 0.1;
    r -= cr * 0.25; g -= cr * 0.25; b -= cr * 0.22;
    if (peel > 0) {
      const p = peel * 0.85;
      r = lerp(r, 0.42 + (fine - 0.5) * 0.2, p);
      g = lerp(g, 0.3 + (fine - 0.5) * 0.14, p);
      b = lerp(b, 0.23 + (fine - 0.5) * 0.1, p);
    }
    o.r = r; o.g = g; o.b = b;
    o.rough = 0.86 + (fine - 0.5) * 0.14 + peel * 0.06;
    o.height = 0.55 + (n - 0.5) * 0.25 + (fine - 0.5) * 0.3 - peel * 0.35 - cr * 0.4;
  }, { normalStrength: 2.8 });

  // ---- 沥青 ----
  TEX.asphalt = createPBR('asphalt', 256, (x, y, o) => {
    const n = fbm(x, y, 4, 4, 401);
    const fine = fbm(x, y, 32, 2, 402);
    const patch = fbm(x, y, 2, 3, 403);
    const spec = hash2(Math.floor(x * 128), Math.floor(y * 128), 404);
    const cr = smoothstep(0.965, 0.998, ridge(x, y, 4, 405));
    let v = 0.19 + (n - 0.5) * 0.1 + (patch - 0.5) * 0.09 + (fine - 0.5) * 0.08;
    if (spec > 0.9) v += 0.08;
    v -= cr * 0.1;
    o.r = v * 1.02; o.g = v * 1.0; o.b = v * 0.98;
    o.rough = 0.74 + (fine - 0.5) * 0.25 + (patch - 0.5) * 0.15;
    o.height = 0.5 + (n - 0.5) * 0.3 + (fine - 0.5) * 0.45 - cr * 0.4;
  }, { normalStrength: 2.0 });

  // ---- 泥土地面 ----
  TEX.dirt = createPBR('dirt', 256, (x, y, o) => {
    const n = fbm(x, y, 4, 4, 501);
    const fine = fbm(x, y, 16, 3, 502);
    const peb = hash2(Math.floor(x * 64), Math.floor(y * 64), 503);
    let v = 0.8 + (n - 0.5) * 0.35 + (fine - 0.5) * 0.15;
    if (peb > 0.93) v += 0.25;
    o.r = 0.34 * v; o.g = 0.28 * v; o.b = 0.2 * v;
    o.rough = 0.93 + (fine - 0.5) * 0.1;
    o.height = 0.5 + (n - 0.5) * 0.4 + (fine - 0.5) * 0.35 + (peb > 0.93 ? 0.25 : 0);
  }, { normalStrength: 3.0 });

  // ---- 锈蚀金属（可染色） ----
  TEX.metalRust = createPBR('metalRust', 256, (x, y, o) => {
    const n = fbm(x, y, 4, 4, 601);
    const fine = fbm(x, y, 16, 2, 602);
    const rustN = fbm(x, y, 4, 4, 603);
    const rust = smoothstep(0.5, 0.68, rustN);
    const streak = smoothstep(0.6, 0.85, noise2D(x, y, 12, 2, 604));
    const base = 0.8 + (fine - 0.5) * 0.12 - streak * 0.15;
    let r = base, g = base, b = base;
    if (rust > 0) {
      const rv = 0.7 + (n - 0.5) * 0.4;
      r = lerp(r, 0.58 * rv, rust); g = lerp(g, 0.36 * rv, rust); b = lerp(b, 0.22 * rv, rust);
    }
    o.r = r; o.g = g; o.b = b;
    o.rough = lerp(0.42 + (fine - 0.5) * 0.2, 0.88, rust);
    o.height = 0.5 + (n - 0.5) * 0.25 - rust * 0.3 + (fine - 0.5) * 0.2;
  }, { normalStrength: 2.4 });

  // ---- 车漆/涂装金属 ----
  TEX.metalPaint = createPBR('metalPaint', 256, (x, y, o) => {
    const n = fbm(x, y, 4, 3, 651);
    const fine = fbm(x, y, 16, 2, 652);
    const dirt = smoothstep(0.55, 0.8, noise2D(x, y, 6, 3, 653));
    const scratch = smoothstep(0.985, 0.999, ridge(x, y, 8, 654));
    const v = 0.86 + (fine - 0.5) * 0.08 - dirt * 0.18 - scratch * 0.35;
    o.r = v; o.g = v * 0.98; o.b = v * 0.95;
    o.rough = 0.36 + dirt * 0.35 + (fine - 0.5) * 0.15 + scratch * 0.4;
    o.height = 0.5 + (n - 0.5) * 0.1 - scratch * 0.3;
  }, { normalStrength: 1.2 });

  // ---- 波纹钢板（厂房/集装箱） ----
  TEX.corrugated = createPBR('corrugated', 256, (x, y, o) => {
    const rib = Math.sin(x * PI * 2 * 12);
    const n = fbm(x, y, 4, 3, 701);
    const fine = fbm(x, y, 16, 2, 702);
    const rustN = fbm(x, y, 4, 4, 703);
    const rust = smoothstep(0.56, 0.72, rustN) * smoothstep(0.3, 0.9, noise2D(x, y, 12, 2, 704));
    let v = 0.78 + rib * 0.08 + (n - 0.5) * 0.12 + (fine - 0.5) * 0.08;
    let r = v * 0.9, g = v * 0.95, b = v * 1.0;
    if (rust > 0) { r = lerp(r, 0.5, rust); g = lerp(g, 0.3, rust); b = lerp(b, 0.2, rust); }
    o.r = r; o.g = g; o.b = b;
    o.rough = lerp(0.48 + (fine - 0.5) * 0.2, 0.88, rust);
    o.height = 0.5 + rib * 0.32 + (fine - 0.5) * 0.12;
  }, { normalStrength: 4.5 });

  // ---- 木板 ----
  TEX.wood = createPBR('wood', 256, (x, y, o) => {
    const planks = 6;
    const px = x * planks;
    const pi = Math.floor(px) % planks;
    const fx = px - Math.floor(px);
    const gap = fx < 0.035 || fx > 0.965;
    const grain = noise2D(x, y, 4, 32, 801 + pi * 7);
    const fine = fbm(x, y, 16, 2, 802);
    const h = hash2(pi, 1, 803);
    const v = 0.72 + (h - 0.5) * 0.35 + (grain - 0.5) * 0.35 + (fine - 0.5) * 0.12;
    let r = 0.48 * v, g = 0.34 * v, b = 0.2 * v;
    if (gap) { r *= 0.22; g *= 0.22; b *= 0.22; }
    // 钉头
    const nailY = (Math.abs(fx - 0.5) < 0.06) && (Math.abs(y - 0.08) < 0.015 || Math.abs(y - 0.92) < 0.015);
    if (nailY) { r = 0.15; g = 0.14; b = 0.13; }
    o.r = r; o.g = g; o.b = b;
    o.rough = gap ? 0.95 : 0.8 + (grain - 0.5) * 0.2;
    o.height = gap ? 0.15 : 0.55 + (grain - 0.5) * 0.3 + (fine - 0.5) * 0.15;
  }, { normalStrength: 3.0 });

  // ---- 沙袋/麻布 ----
  TEX.sandbag = createPBR('sandbag', 128, (x, y, o) => {
    const w = Math.sin(x * PI * 2 * 20) * Math.sin(y * PI * 2 * 20);
    const n = fbm(x, y, 4, 3, 901);
    const fine = fbm(x, y, 16, 2, 902);
    const v = 0.75 + w * 0.08 + (n - 0.5) * 0.25 + (fine - 0.5) * 0.1;
    o.r = 0.55 * v; o.g = 0.46 * v; o.b = 0.31 * v;
    o.rough = 0.95; o.height = 0.5 + w * 0.25 + (fine - 0.5) * 0.2;
  }, { normalStrength: 2.0 });

  // ---- 屋顶油毡 ----
  TEX.roof = createPBR('roof', 256, (x, y, o) => {
    const n = fbm(x, y, 4, 4, 951);
    const fine = fbm(x, y, 32, 2, 952);
    const spec = hash2(Math.floor(x * 96), Math.floor(y * 96), 953);
    let v = 0.16 + (n - 0.5) * 0.08 + (fine - 0.5) * 0.08 + (spec > 0.88 ? 0.08 : 0);
    o.r = v; o.g = v; o.b = v * 1.04;
    o.rough = 0.8 + (fine - 0.5) * 0.25;
    o.height = 0.5 + (n - 0.5) * 0.25 + (fine - 0.5) * 0.35;
  }, { normalStrength: 2.2 });

  // ---- 布料（敌人服装，可染色） ----
  TEX.fabric = createPBR('fabric', 128, (x, y, o) => {
    const n = fbm(x, y, 4, 4, 961);
    const camo = smoothstep(0.48, 0.6, fbm(x, y, 4, 3, 962));
    const fine = fbm(x, y, 32, 2, 963);
    const v = 0.72 + (n - 0.5) * 0.22 - camo * 0.3 + (fine - 0.5) * 0.12;
    o.r = v; o.g = v; o.b = v;
    o.rough = 0.92; o.height = 0.5 + (fine - 0.5) * 0.3;
  }, { normalStrength: 1.6 });

  // ---- 橡胶/轮胎 ----
  TEX.rubber = createPBR('rubber', 128, (x, y, o) => {
    const n = fbm(x, y, 8, 3, 971);
    const fine = fbm(x, y, 32, 2, 972);
    const v = 0.09 + (fine - 0.5) * 0.05 + (n - 0.5) * 0.04;
    o.r = v; o.g = v; o.b = v * 1.05;
    o.rough = 0.9; o.height = 0.5 + (fine - 0.5) * 0.4;
  }, { normalStrength: 1.6 });
}
