// 寻路与掩体选择：2m 网格导航图、A* 寻路（八方向 + 路径拉直平滑）、掩体点搜索
import { PI, clamp, rand } from '../core/utils.js';
import { MAP_HALF } from '../core/config.js';
import { circleFree, segmentBlocked } from '../world/collision.js';

export {
  GRID_CELL, GRID_N, navBlocked, cellIdx, worldToCell, cellCenter, buildNavGrid,
  nearestFreeCell, MinHeap, lineWalkable, findPath, randomWalkablePoint, findCoverPoint,
};

const GRID_CELL = 2;
const GRID_N = 75; // 75 × 2m = 150m
const navBlocked = new Uint8Array(GRID_N * GRID_N);
const _gScore = new Float32Array(GRID_N * GRID_N);
const _came = new Int32Array(GRID_N * GRID_N);
const _closed = new Uint8Array(GRID_N * GRID_N);
const cellIdx = (gx, gz) => gz * GRID_N + gx;
function worldToCell(x, z) {
  return [clamp(Math.floor((x + MAP_HALF) / GRID_CELL), 0, GRID_N - 1), clamp(Math.floor((z + MAP_HALF) / GRID_CELL), 0, GRID_N - 1)];
}
function cellCenter(gx, gz) {
  return { x: -MAP_HALF + gx * GRID_CELL + GRID_CELL / 2, z: -MAP_HALF + gz * GRID_CELL + GRID_CELL / 2 };
}
function buildNavGrid() {
  for (let gz = 0; gz < GRID_N; gz++) {
    for (let gx = 0; gx < GRID_N; gx++) {
      const c = cellCenter(gx, gz);
      navBlocked[cellIdx(gx, gz)] = circleFree(c.x, c.z, 0.68) ? 0 : 1;
    }
  }
}
function nearestFreeCell(gx, gz) {
  if (!navBlocked[cellIdx(gx, gz)]) return [gx, gz];
  for (let r = 1; r <= 8; r++) {
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
      const nx = gx + dx, nz = gz + dz;
      if (nx < 0 || nz < 0 || nx >= GRID_N || nz >= GRID_N) continue;
      if (!navBlocked[cellIdx(nx, nz)]) return [nx, nz];
    }
  }
  return [gx, gz];
}
class MinHeap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(idx, f) {
    const a = this.a; a.push({ idx, f });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) break;
      const t = a[p]; a[p] = a[i]; a[i] = t; i = p;
    }
  }
  pop() {
    const a = this.a;
    const top = a[0], last = a.pop();
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let s = i;
        if (l < a.length && a[l].f < a[s].f) s = l;
        if (r < a.length && a[r].f < a[s].f) s = r;
        if (s === i) break;
        const t = a[s]; a[s] = a[i]; a[i] = t; i = s;
      }
    }
    return top;
  }
}
function lineWalkable(ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const len = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(len / 0.55));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (!circleFree(ax + dx * t, az + dz * t, 0.52)) return false;
  }
  return true;
}
const _heap = new MinHeap();
function findPath(sx, sz, tx, tz) {
  let [sgx, sgz] = worldToCell(sx, sz);
  let [tgx, tgz] = worldToCell(tx, tz);
  [sgx, sgz] = nearestFreeCell(sgx, sgz);
  [tgx, tgz] = nearestFreeCell(tgx, tgz);
  const start = cellIdx(sgx, sgz), goal = cellIdx(tgx, tgz);
  if (start === goal) return [{ x: tx, z: tz }];
  _gScore.fill(Infinity); _came.fill(-1); _closed.fill(0);
  _heap.a.length = 0;
  _gScore[start] = 0;
  const h = (x, z) => {
    const dx = Math.abs(x - tgx), dz = Math.abs(z - tgz);
    return Math.max(dx, dz) + 0.4142 * Math.min(dx, dz);
  };
  _heap.push(start, h(sgx, sgz));
  let found = false;
  while (_heap.size > 0) {
    const cur = _heap.pop();
    if (_closed[cur.idx]) continue;
    _closed[cur.idx] = 1;
    if (cur.idx === goal) { found = true; break; }
    const cx = cur.idx % GRID_N, cz = (cur.idx / GRID_N) | 0;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dz === 0) continue;
        const nx = cx + dx, nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= GRID_N || nz >= GRID_N) continue;
        const nidx = cellIdx(nx, nz);
        if (navBlocked[nidx] || _closed[nidx]) continue;
        if (dx !== 0 && dz !== 0) {
          if (navBlocked[cellIdx(cx + dx, cz)] || navBlocked[cellIdx(cx, cz + dz)]) continue;
        }
        const step = (dx !== 0 && dz !== 0) ? 1.4142 : 1;
        const ng = _gScore[cur.idx] + step;
        if (ng < _gScore[nidx]) {
          _gScore[nidx] = ng;
          _came[nidx] = cur.idx;
          _heap.push(nidx, ng + h(nx, nz));
        }
      }
    }
  }
  if (!found) return [];
  const cells = [];
  let c = goal;
  let guard = 0;
  while (c !== -1 && c !== start && guard++ < 6000) {
    cells.push(c); c = _came[c];
  }
  cells.reverse();
  const pts = cells.map((idx) => cellCenter(idx % GRID_N, (idx / GRID_N) | 0));
  // 终点若可站立则使用真实目标点
  if (circleFree(tx, tz, 0.5)) pts[pts.length - 1] = { x: tx, z: tz };
  // 路径平滑（拉直）
  const startPt = { x: sx, z: sz };
  const all = [startPt, ...pts];
  const out = [];
  let i = 0;
  while (i < all.length - 1) {
    let j = all.length - 1;
    for (; j > i + 1; j--) {
      if (lineWalkable(all[i].x, all[i].z, all[j].x, all[j].z)) break;
    }
    out.push(all[j]);
    i = j;
  }
  return out;
}
function randomWalkablePoint(cx, cz, minR, maxR) {
  for (let k = 0; k < 30; k++) {
    const a = Math.random() * PI * 2, r = rand(minR, maxR);
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    if (circleFree(x, z, 0.7)) return { x, z };
  }
  return null;
}
function findCoverPoint(ex, ez, px, pz) {
  let best = null, bestScore = 1e9;
  for (let ring = 1; ring <= 4; ring++) {
    const r = ring * 2.3;
    for (let a = 0; a < 14; a++) {
      const ang = (a / 14) * PI * 2 + rand(-0.1, 0.1);
      const cx = ex + Math.cos(ang) * r, cz = ez + Math.sin(ang) * r;
      if (!circleFree(cx, cz, 0.58)) continue;
      const dPlayer = Math.hypot(cx - px, cz - pz);
      if (dPlayer < 5 || dPlayer > 32) continue;
      // 该点必须能挡住玩家视线
      if (!segmentBlocked(cx, 1.5, cz, px, 1.35, pz)) continue;
      // 掩体附近需有可探身射击的侧向点（至少一侧能看见玩家）
      let hasPeek = false;
      for (const off of [1.2, -1.2]) {
        const ax = cx - (pz - cz) / dPlayer * off, az = cz + (px - cx) / dPlayer * off;
        if (circleFree(ax, az, 0.4) && !segmentBlocked(ax, 1.55, az, px, 1.35, pz)) { hasPeek = true; break; }
      }
      if (!hasPeek) continue;
      const score = r + Math.abs(dPlayer - 12) * 0.35 + rand(0, 1.2);
      if (score < bestScore) { bestScore = score; best = { x: cx, z: cz }; }
    }
    if (best) break;
  }
  return best;
}
