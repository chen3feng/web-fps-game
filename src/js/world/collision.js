// 碰撞系统：碰撞盒注册、射线检测、视线遮挡、圆形角色与 AABB 的碰撞解算
import { MAP_HALF } from '../core/config.js';
import { clamp } from '../core/utils.js';

export { colliders, addCollider, rayAABB, rayWorld, segmentBlocked, resolveCircle, circleFree };

/* ---------------- 碰撞盒注册 ---------------- */
const colliders = [];
function addCollider(cx, cz, w, d, h, mat = 'concrete', opts = {}) {
  const c = {
    minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2,
    minY: opts.minY ?? 0, maxY: h, mat,
    solid: opts.solid !== false, occlude: opts.occlude !== false,
    bullet: opts.bullet !== false, kind: opts.kind || '', ref: opts.ref || null,
  };
  colliders.push(c);
  return c;
}
// 线段/射线 vs AABB（slab 法），返回 {t, nx, ny, nz} 或 null
function rayAABB(ox, oy, oz, dx, dy, dz, minX, minY, minZ, maxX, maxY, maxZ, maxT) {
  let tmin = 0, tmax = maxT;
  let nx = 0, ny = 0, nz = 0, axis = -1;
  // X
  if (Math.abs(dx) < 1e-9) { if (ox < minX || ox > maxX) return null; }
  else {
    let inv = 1 / dx; let t1 = (minX - ox) * inv, t2 = (maxX - ox) * inv;
    if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
    if (t1 > tmin) { tmin = t1; axis = 0; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  if (Math.abs(dy) < 1e-9) { if (oy < minY || oy > maxY) return null; }
  else {
    let inv = 1 / dy; let t1 = (minY - oy) * inv, t2 = (maxY - oy) * inv;
    if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
    if (t1 > tmin) { tmin = t1; axis = 1; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  if (Math.abs(dz) < 1e-9) { if (oz < minZ || oz > maxZ) return null; }
  else {
    let inv = 1 / dz; let t1 = (minZ - oz) * inv, t2 = (maxZ - oz) * inv;
    if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
    if (t1 > tmin) { tmin = t1; axis = 2; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  if (axis === -1) return null; // 起点在盒内
  nx = axis === 0 ? -Math.sign(dx) : 0;
  ny = axis === 1 ? -Math.sign(dy) : 0;
  nz = axis === 2 ? -Math.sign(dz) : 0;
  return { t: tmin, nx, ny, nz };
}
// 世界射线检测（含地面）
function rayWorld(ox, oy, oz, dx, dy, dz, maxDist = 200, filter = null) {
  let best = null;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (!c.bullet) continue;
    if (filter && !filter(c)) continue;
    const r = rayAABB(ox, oy, oz, dx, dy, dz, c.minX, c.minY, c.minZ, c.maxX, c.maxY, c.maxZ, best ? best.t : maxDist);
    if (r && r.t > 0.0001 && r.t < (best ? best.t : maxDist)) {
      best = { t: r.t, nx: r.nx, ny: r.ny, nz: r.nz, mat: c.mat, collider: c };
    }
  }
  // 地面 y = 0
  if (dy < -1e-6) {
    const tg = -oy / dy;
    if (tg > 0.0001 && tg < (best ? best.t : maxDist)) {
      best = { t: tg, nx: 0, ny: 1, nz: 0, mat: 'dirt', collider: null };
    }
  }
  return best;
}
// 视线遮挡检测
function segmentBlocked(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-5) return false;
  const ix = dx / len, iy = dy / len, iz = dz / len;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (!c.occlude) continue;
    const r = rayAABB(ax, ay, az, ix, iy, iz, c.minX, c.minY, c.minZ, c.maxX, c.maxY, c.maxZ, len - 0.05);
    if (r && r.t > 0.0001 && r.t < len - 0.05) return true;
  }
  return false;
}

/* ---------------- 圆与 AABB 的碰撞解算 ---------------- */
function resolveCircle(pos, radius) {
  for (let iter = 0; iter < 2; iter++) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (!c.solid || c.maxY < 0.45) continue;
      const nx = clamp(pos.x, c.minX, c.maxX);
      const nz = clamp(pos.z, c.minZ, c.maxZ);
      let dx = pos.x - nx, dz = pos.z - nz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= radius * radius) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        const push = radius - d;
        pos.x += (dx / d) * push;
        pos.z += (dz / d) * push;
      } else {
        // 圆心在盒内：沿最小穿透方向推出
        const pl = pos.x - c.minX, pr = c.maxX - pos.x, pb = pos.z - c.minZ, pf = c.maxZ - pos.z;
        const m = Math.min(pl, pr, pb, pf);
        if (m === pl) pos.x = c.minX - radius;
        else if (m === pr) pos.x = c.maxX + radius;
        else if (m === pb) pos.z = c.minZ - radius;
        else pos.z = c.maxZ + radius;
      }
    }
  }
  pos.x = clamp(pos.x, -MAP_HALF + 2.2, MAP_HALF - 2.2);
  pos.z = clamp(pos.z, -MAP_HALF + 2.2, MAP_HALF - 2.2);
}
function circleFree(x, z, radius) {
  if (Math.abs(x) > MAP_HALF - 1.5 || Math.abs(z) > MAP_HALF - 1.5) return false;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (!c.solid || c.maxY < 0.45) continue;
    const nx = clamp(x, c.minX, c.maxX), nz = clamp(z, c.minZ, c.maxZ);
    const dx = x - nx, dz = z - nz;
    if (dx * dx + dz * dz < radius * radius) return false;
  }
  return true;
}
