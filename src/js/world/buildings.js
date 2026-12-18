// 建筑与工业设施：窗户/门/空调/水箱/消防梯、通用楼房、锯齿屋顶厂房、烟囱、储罐、管廊
import * as THREE from 'three';
import { PI, lerp } from '../core/utils.js';
import { wrand, wrng, wchoice } from '../core/rng.js';
import { scene } from '../core/state.js';
import { M } from '../materials.js';
import { addBox, addCyl, addPlane, addSphere, addCone, addTorus } from './geometry.js';
import { addCollider } from './collision.js';
import { faceBasis, wallPos } from './helpers.js';
import { smokeStacks } from './worldState.js';

export {
  addWindowAt, addDoorAt, addACUnit, addWaterTank, addFireEscape, addBuilding,
  addFactory, addSmokestack, addStorageTank, addPipeRack,
};

/* ---------------- 窗户 / 门 / 建筑细节 ---------------- */
function addWindowAt(bx, bz, face, w, d, u, cy, ww, wh, type, trim) {
  const fb = faceBasis(face);
  const p0 = wallPos(bx, bz, face, w, d, u, 0.03);
  if (type === 'glass') {
    addPlane(wrand() < 0.7 ? M.glass : M.glassWarm, p0.x, cy, p0.z, ww, wh, { ry: fb.ry, uv: [ww * 0.7, wh * 0.7] });
  } else {
    addPlane(M.glassDark, p0.x, cy, p0.z, ww, wh, { ry: fb.ry, uv: [1, 1] });
  }
  const pf = wallPos(bx, bz, face, w, d, u, 0.07);
  addBox(trim, pf.x, cy + wh / 2 + 0.06, pf.z, ww + 0.28, 0.12, 0.16, { ry: fb.ry });
  addBox(trim, pf.x, cy - wh / 2 - 0.06, pf.z, ww + 0.28, 0.12, 0.16, { ry: fb.ry });
  let p = wallPos(bx, bz, face, w, d, u + ww / 2 + 0.06, 0.07);
  addBox(trim, p.x, cy, p.z, 0.12, wh, 0.16, { ry: fb.ry });
  p = wallPos(bx, bz, face, w, d, u - ww / 2 - 0.06, 0.07);
  addBox(trim, p.x, cy, p.z, 0.12, wh, 0.16, { ry: fb.ry });
  p = wallPos(bx, bz, face, w, d, u, 0.14);
  addBox(trim, p.x, cy - wh / 2 - 0.16, p.z, ww + 0.44, 0.12, 0.34, { ry: fb.ry });
  p = wallPos(bx, bz, face, w, d, u, 0.06);
  addBox(trim, p.x, cy + wh / 2 + 0.2, p.z, ww + 0.52, 0.2, 0.18, { ry: fb.ry });
  if (type === 'boarded') {
    const n = wrand() < 0.4 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const dy = (i - (n - 1) / 2) * (wh * 0.42);
      p = wallPos(bx, bz, face, w, d, u, 0.11);
      addBox(M.woodDark, p.x, cy + dy, p.z, ww * 1.14, 0.18, 0.05, { ry: fb.ry, rz: (wrand() - 0.5) * 0.28 });
    }
  }
}
function addDoorAt(bx, bz, face, w, d, u, trim) {
  const fb = faceBasis(face);
  let p = wallPos(bx, bz, face, w, d, u, 0.05);
  addBox(M.metalDark, p.x, 1.2, p.z, 1.15, 2.35, 0.12, { ry: fb.ry });
  addBox(trim, p.x, 2.48, p.z, 1.5, 0.18, 0.2, { ry: fb.ry });
  p = wallPos(bx, bz, face, w, d, u + 0.67, 0.08);
  addBox(trim, p.x, 1.2, p.z, 0.14, 2.35, 0.2, { ry: fb.ry });
  p = wallPos(bx, bz, face, w, d, u - 0.67, 0.08);
  addBox(trim, p.x, 1.2, p.z, 0.14, 2.35, 0.2, { ry: fb.ry });
  // 门把手
  p = wallPos(bx, bz, face, w, d, u + 0.38, 0.13);
  addBox(M.metalLight, p.x, 1.15, p.z, 0.06, 0.18, 0.06, { ry: fb.ry });
}
function addACUnit(bx, bz, face, w, d, u, cy) {
  const fb = faceBasis(face);
  const p = wallPos(bx, bz, face, w, d, u, 0.24);
  addBox(M.metalLight, p.x, cy, p.z, 0.82, 0.55, 0.36, { ry: fb.ry });
  const p2 = wallPos(bx, bz, face, w, d, u, 0.43);
  addCyl(M.metalDark, p2.x, cy, p2.z, 0.19, 0.19, 0.03, 10, { ry: fb.ry, rx: PI / 2 });
  const p3 = wallPos(bx, bz, face, w, d, u, 0.2);
  addBox(M.metalDark, p3.x, cy - 0.3, p3.z, 0.9, 0.06, 0.42, { ry: fb.ry });
}
function addWaterTank(tx, ty, tz) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    addBox(M.metalDark, tx + sx * 0.72, ty + 0.65, tz + sz * 0.72, 0.12, 1.3, 0.12);
  }
  addCyl(M.rust, tx, ty + 2.35, tz, 1.1, 1.1, 2.1, 14, { uv: [6, 2.5] });
  addCyl(M.metalDark, tx, ty + 1.55, tz, 1.14, 1.14, 0.14, 14);
  addCyl(M.metalDark, tx, ty + 3.15, tz, 1.14, 1.14, 0.14, 14);
  addCone(M.rustDark, tx, ty + 3.7, tz, 1.2, 0.7, { uv: [5, 1] });
}
function addFireEscape(bx, bz, face, w, d, h, floors, uOff = 0) {
  const fb = faceBasis(face);
  const fh = h / floors;
  for (let f = 1; f < floors; f++) {
    const cy = f * fh + 0.1;
    const p = wallPos(bx, bz, face, w, d, uOff, 0.62);
    addBox(M.metalDark, p.x, cy, p.z, 3.0, 0.08, 1.15, { ry: fb.ry });
    // 栏杆
    const r = wallPos(bx, bz, face, w, d, uOff, 1.15);
    addBox(M.metalDark, r.x, cy + 0.95, r.z, 3.0, 0.06, 0.06, { ry: fb.ry });
    addBox(M.metalDark, r.x, cy + 0.5, r.z, 3.0, 0.04, 0.04, { ry: fb.ry });
    for (const du of [-1.45, -0.72, 0, 0.72, 1.45]) {
      const q = wallPos(bx, bz, face, w, d, uOff + du, 1.15);
      addBox(M.metalDark, q.x, cy + 0.5, q.z, 0.05, 0.95, 0.05, { ry: fb.ry });
    }
    // 斜梯
    if (f > 1) {
      const q = wallPos(bx, bz, face, w, d, uOff + 1.1, 0.62);
      addBox(M.metalDark, q.x, cy - fh * 0.5, q.z, 0.7, fh * 1.15, 0.08, { ry: fb.ry, rx: 0.25 });
    }
  }
  // 底层垂梯
  const p = wallPos(bx, bz, face, w, d, uOff - 1.2, 0.6);
  addBox(M.metalDark, p.x, 1.8, p.z, 0.55, 3.4, 0.05, { ry: fb.ry });
}
function addBuilding(o) {
  const {
    x, z, w, d, h, mat, trim = M.concrete, floors = Math.max(1, Math.round(h / 3.3)),
    doorFace = 0, doorCol = -1, winSkipFaces = [], winW = 1.15, winH = 1.5, spacing = 3.1,
    waterTank = null, fireEscape = null, acUnits = 2, groundSkip = false, roofTrim = true,
    windowTypes = null, colliderMat = 'concrete', winHFactor = 0.52, skipParapet = false,
  } = o;
  addBox(mat, x, h / 2, z, w, h, d);
  addCollider(x, z, w, d, h + (skipParapet ? 0 : 0.85), colliderMat, { kind: 'building' });
  const fh = h / floors;
  for (let f = 1; f < floors; f++) addBox(trim, x, f * fh, z, w + 0.2, 0.16, d + 0.2);
  // 屋顶 & 女儿墙
  addBox(M.roof, x, h + 0.04, z, w - 0.32, 0.08, d - 0.32);
  if (!skipParapet) {
    const pw = 0.28, ph = 0.85;
    addBox(trim, x, h + ph / 2, z - d / 2 + pw / 2, w, ph, pw);
    addBox(trim, x, h + ph / 2, z + d / 2 - pw / 2, w, ph, pw);
    addBox(trim, x - w / 2 + pw / 2, h + ph / 2, z, pw, ph, d);
    addBox(trim, x + w / 2 - pw / 2, h + ph / 2, z, pw, ph, d);
    addBox(trim, x, h + ph + 0.05, z - d / 2 + pw / 2, w + 0.12, 0.1, pw + 0.12);
    addBox(trim, x, h + ph + 0.05, z + d / 2 - pw / 2, w + 0.12, 0.1, pw + 0.12);
    addBox(trim, x - w / 2 + pw / 2, h + ph + 0.05, z, pw + 0.12, 0.1, d + 0.12);
    addBox(trim, x + w / 2 - pw / 2, h + ph + 0.05, z, pw + 0.12, 0.1, d + 0.12);
  }
  // 落水管
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    if (wrand() < 0.6) addCyl(M.metalDark, x + sx * (w / 2 + 0.09), h / 2, z + sz * (d / 2 + 0.09), 0.055, 0.055, h, 6);
  }
  // 窗户
  for (let face = 0; face < 4; face++) {
    if (winSkipFaces.includes(face)) continue;
    const flen = face < 2 ? w : d;
    const cols = Math.max(1, Math.floor((flen - 1.0) / spacing));
    const step = flen / cols;
    for (let f = 0; f < floors; f++) {
      for (let c = 0; c < cols; c++) {
        const u = -flen / 2 + step * (c + 0.5);
        const isDoor = (f === 0 && face === doorFace && c === (doorCol >= 0 ? doorCol : Math.floor(cols / 2)));
        if (isDoor) { addDoorAt(x, z, face, w, d, u, trim); continue; }
        if (f === 0 && groundSkip) continue;
        const cy = f * fh + fh * winHFactor;
        let type;
        if (windowTypes) type = wchoice(windowTypes);
        else {
          const r = wrng();
          type = r < 0.4 ? 'glass' : (r < 0.72 ? 'broken' : 'boarded');
        }
        addWindowAt(x, z, face, w, d, u, cy, winW, winH, type, trim);
      }
    }
  }
  // 空调外机
  for (let i = 0; i < acUnits; i++) {
    const face = Math.floor(wrand(0, 4));
    const flen = face < 2 ? w : d;
    const u = (wrand() - 0.5) * (flen - 2);
    const cy = wrand(0.35, 0.85) * h;
    addACUnit(x, z, face, w, d, u, cy);
  }
  if (waterTank) addWaterTank(waterTank[0], h + 0.15, waterTank[1]);
  if (fireEscape) addFireEscape(x, z, fireEscape.face, w, d, h, floors, fireEscape.u || 0);
}

/* ---------------- 工厂建筑（锯齿屋顶） ---------------- */
function addFactory() {
  const x = -36, z = -38, w = 34, d = 26, h = 10.5;
  addBox(M.corrugatedBlue, x, h / 2, z, w, h, d, { uv: [w * 0.32, h * 0.32] });
  addCollider(x, z, w, d, 13.4, 'metal', { kind: 'building' });
  // 墙脚混凝土基座
  addBox(M.concreteDark, x, 0.55, z, w + 0.3, 1.1, d + 0.3);
  // 腰线
  addBox(M.concreteDark, x, 5.2, z, w + 0.18, 0.2, d + 0.18);
  // 锯齿屋顶（沿 X 方向重复）
  const bays = 6, bw = w / bays, rise = 2.7;
  for (let i = 0; i < bays; i++) {
    const x0 = x - w / 2 + i * bw;
    const slopeLen = Math.hypot(bw, rise);
    const ang = Math.atan2(rise, bw);
    addBox(M.corrugatedRust, x0 + bw / 2, h + rise / 2, z, slopeLen, 0.18, d, { rz: ang, uv: [slopeLen * 0.35, d * 0.35] });
    // 锯齿竖面采光窗
    addBox(M.glassDark, x0 + bw, h + rise / 2, z, 0.16, rise, d - 2.2, { uv: [1, 1] });
    addBox(M.corrugated, x0 + bw, h + rise / 2, z, 0.22, rise * 0.12, d);
  }
  // 高侧窗（南墙 & 北墙）
  for (let i = 0; i < 6; i++) {
    const wx = x - w / 2 + 3.2 + i * 5.5;
    for (const face of [0, 1]) {
      const p = wallPos(x, z, face, w, d, wx - x, 0.04);
      addPlane(M.glass, p.x, 7.6, p.z, 3.0, 1.8, { ry: faceBasis(face).ry, uv: [2, 1.2] });
      const pf = wallPos(x, z, face, w, d, wx - x, 0.08);
      addBox(M.concreteDark, pf.x, 8.6, pf.z, 3.3, 0.16, 0.18, { ry: faceBasis(face).ry });
      addBox(M.concreteDark, pf.x, 6.6, pf.z, 3.3, 0.16, 0.22, { ry: faceBasis(face).ry });
    }
  }
  // 南侧大卷帘门
  addBox(M.shutter, x, 2.5, z + d / 2 + 0.06, 6.0, 5.0, 0.14);
  addBox(M.metalDark, x, 5.15, z + d / 2 + 0.12, 6.5, 0.35, 0.3);
  addBox(M.concreteDark, x, 2.6, z + d / 2 + 0.1, 0.35, 5.2, 0.25);
  // 侧门
  addDoorAt(x, z, 2, w, d, -4, M.concreteDark);
  // 招牌
  const signMat = M.signFactory;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(11, 3.4), signMat);
  sign.position.set(x, 8.0, z + d / 2 + 0.12);
  scene.add(sign);
  addBox(M.metalDark, x, 8.0, z + d / 2 + 0.05, 11.4, 3.8, 0.12);
  // 消防梯 & 屋顶设备
  addFireEscape(x, z, 2, w, d, h, 2, 10);
  addBox(M.metalDark, x - 10, h + 0.7, z + 4, 3.0, 1.4, 2.0);
  addBox(M.rust, x + 8, h + 0.8, z - 6, 2.2, 1.6, 2.2);
}
function addSmokestack(x, z, rBot, rTop, h) {
  addBox(M.concreteDark, x, 1.4, z, rBot * 2.6, 2.8, rBot * 2.6);
  addCyl(M.brickDark, x, h / 2 + 2.0, z, rTop, rBot, h, 16, { uv: [rBot * 6, h * 0.22] });
  for (let i = 1; i <= 3; i++) {
    const yy = 2 + h * (i / 4);
    const rr = lerp(rBot, rTop, (yy - 2) / h);
    addCyl(M.metalDark, x, yy, z, rr + 0.09, rr + 0.09, 0.3, 16);
  }
  const topY = h + 2.0;
  addCyl(M.metalDark, x, topY + 0.3, z, rTop + 0.15, rTop + 0.15, 0.7, 16, { open: true });
  // 爬梯
  for (const s of [-1, 1]) addBox(M.metalDark, x + rBot + 0.2, h / 2 + 2, z + s * 0.22, 0.06, h, 0.06);
  for (let i = 0; i < 22; i++) addBox(M.metalDark, x + rBot + 0.2, 3.5 + i * (h / 22), z, 0.05, 0.05, 0.44);
  addCollider(x, z, rBot * 2.2, rBot * 2.2, h, 'concrete', { kind: 'stack' });
  smokeStacks.push({ x, y: topY + 0.8, z, rate: 0.24, size: 2.2, far: false, kind: 'chimney' });
}
function addStorageTank(x, z, r, h) {
  addBox(M.concreteDark, x, 0.2, z, r * 2.4, 0.4, r * 2.4);
  addCyl(M.metalLight, x, h / 2 + 0.4, z, r, r, h, 20, { uv: [r * 5, h * 0.3] });
  addSphere(M.metalLight, x, h + 0.4, z, r, { sy: 0.28, sz: 1, sx: 1, uv: [r * 5, r * 2] });
  for (const yy of [h * 0.32, h * 0.68]) addCyl(M.rustDark, x, yy + 0.4, z, r + 0.08, r + 0.08, 0.22, 20);
  // 爬梯
  for (const s of [-1, 1]) addBox(M.metalDark, x + r + 0.18, h / 2 + 0.4, z + s * 0.24, 0.06, h + 0.6, 0.06);
  for (let i = 0; i < 16; i++) addBox(M.metalDark, x + r + 0.18, 1.0 + i * (h / 15), z, 0.05, 0.05, 0.48);
  // 顶部护栏
  addTorus(M.metalDark, x, h + 0.4, z, r + 0.18, 0.04, { rx: PI / 2 });
  // 管道接口
  addCyl(M.copper, x, 1.6, z + r + 0.6, 0.14, 0.14, 2.4, 8, { rx: PI / 2 });
  addCollider(x, z, r * 2.05, r * 2.05, h, 'metal', { kind: 'tank' });
}
function addPipeRack(x1, x2, z) {
  const y = 4.2;
  const len = x2 - x1;
  for (const [dz, dy, mat] of [[-0.35, 0, M.copper], [0, 0.12, M.rust], [0.35, 0, M.rustDark]]) {
    addCyl(mat, (x1 + x2) / 2, y + dy, z + dz, 0.14, 0.14, len, 8, { rz: PI / 2 });
  }
  for (let px = x1; px <= x2 + 0.01; px += (len / 4)) {
    addBox(M.metalDark, px, y / 2 - 0.2, z, 0.22, y - 0.4, 0.22);
    addBox(M.metalDark, px, y - 0.3, z, 0.18, 0.18, 1.3);
    addCollider(px, z, 0.4, 0.4, y, 'metal', { kind: 'post' });
  }
}

