// 场景道具：集装箱、车辆、路障、沙袋、电线杆与电线、路灯、轮胎、木箱、托盘、垃圾桶、瓦砾、水洼、围栏、涂鸦、油桶
import * as THREE from 'three';
import { PI, lerp } from '../core/utils.js';
import { wrng, wrand } from '../core/rng.js';
import { scene } from '../core/state.js';
import { M } from '../materials.js';
import { SB, mat4, addBox, addCyl, addPlane, addTorus } from './geometry.js';
import { addCollider } from './collision.js';
import { local2World, addRotCollider } from './helpers.js';
import { fireSpots, barrels, wireMat } from './worldState.js';

export {
  addContainer, addCar, addBarrier, addSandbagLine, addUtilityPole, addWire, addStreetLamp,
  addTireStack, addCrate, addPallet, addTrashBin, addRubble, addPuddle, addFenceLine,
  addGraffiti, addSignPlane, addExplosiveBarrel, addBurningDrum,
};

/* ---------------- 集装箱 ---------------- */
function addContainer(x, z, ry, mat, levels = 1) {
  const L = 6.2, H = 2.6, W = 2.5, step = 2.66;
  for (let lv = 0; lv < levels; lv++) {
    const y0 = lv * step;
    const yc = y0 + H / 2;
    const jx = lv > 0 ? (wrng() - 0.5) * 0.16 : 0;
    const jz = lv > 0 ? (wrng() - 0.5) * 0.16 : 0;
    addBox(mat, x + jx, yc, z + jz, L, H, W, { ry, uv: [L * 0.42, H * 0.42] });
    // 角柱
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const p = local2World(x + jx, z + jz, ry, sx * (L / 2 - 0.07), sz * (W / 2 - 0.07));
      addBox(M.metalDark, p.x, yc, p.z, 0.2, H + 0.04, 0.2, { ry });
    }
    // 顶部/底部纵梁
    for (const sz of [-1, 1]) {
      const p = local2World(x + jx, z + jz, ry, 0, sz * (W / 2 - 0.04));
      addBox(M.metalDark, p.x, y0 + 0.12, p.z, L + 0.06, 0.18, 0.14, { ry });
      addBox(M.metalDark, p.x, y0 + H - 0.1, p.z, L + 0.06, 0.16, 0.14, { ry });
    }
    // 箱门（本地 +X 端）
    for (const sz of [-0.58, 0.58]) {
      const p = local2World(x + jx, z + jz, ry, L / 2 + 0.05, sz);
      addBox(mat, p.x, yc, p.z, 0.1, H - 0.35, W / 2 - 0.14, { ry, uv: [1.2, 1.2] });
    }
    for (const sz of [-0.85, -0.32, 0.32, 0.85]) {
      const p = local2World(x + jx, z + jz, ry, L / 2 + 0.13, sz);
      addBox(M.metalDark, p.x, yc, p.z, 0.07, H - 0.3, 0.07, { ry });
    }
  }
  const ex = ry % PI === 0 ? L / 2 : W / 2;
  const ez = ry % PI === 0 ? W / 2 : L / 2;
  addCollider(x, z, ex * 2, ez * 2, levels * step - 0.05, 'metal', { kind: 'container' });
}

/* ---------------- 车辆 ---------------- */
function addCar(x, z, ry, colorMat, opts = {}) {
  const burnt = !!opts.burnt;
  const bodyMat = colorMat;
  const glassMat = burnt ? M.black : (opts.glass || M.glass);
  const B = (mat, lx, ly, lz, w, h, d, o = {}) => {
    const p = local2World(x, z, ry, lx, lz);
    addBox(mat, p.x, ly, p.z, w, h, d, { ry: ry + (o.dry || 0), rz: o.rz || 0, rx: o.rx || 0, uv: o.uv });
  };
  // 底盘 + 车身
  B(bodyMat, 0, 0.62, 0, 4.25, 0.52, 1.84);
  B(bodyMat, -0.22, 1.12, 0, 2.2, 0.54, 1.66);
  B(bodyMat, -0.25, 1.42, 0, 1.86, 0.08, 1.56);
  B(bodyMat, 1.45, 0.9, 0, 1.3, 0.1, 1.7);
  // 车窗
  B(glassMat, -0.22, 1.16, 0.845, 1.9, 0.34, 0.03);
  B(glassMat, -0.22, 1.16, -0.845, 1.9, 0.34, 0.03);
  B(glassMat, 0.9, 1.14, 0, 0.04, 0.36, 1.46);
  B(glassMat, -1.34, 1.14, 0, 0.04, 0.34, 1.46);
  // 保险杠
  B(M.metalDark, 2.16, 0.48, 0, 0.2, 0.24, 1.92);
  B(M.metalDark, -2.16, 0.48, 0, 0.2, 0.24, 1.92);
  // 车灯
  B(M.metalLight, 2.13, 0.76, 0.6, 0.06, 0.16, 0.34);
  B(M.metalLight, 2.13, 0.76, -0.6, 0.06, 0.16, 0.34);
  B(M.tailLight, -2.13, 0.76, 0.6, 0.06, 0.14, 0.32);
  B(M.tailLight, -2.13, 0.76, -0.6, 0.06, 0.14, 0.32);
  // 车门缝
  B(M.metalDark, -0.2, 0.65, 0.93, 0.04, 0.44, 0.02);
  B(M.metalDark, 0.85, 0.65, 0.93, 0.04, 0.44, 0.02);
  B(M.metalDark, -0.2, 0.65, -0.93, 0.04, 0.44, 0.02);
  B(M.metalDark, 0.85, 0.65, -0.93, 0.04, 0.44, 0.02);
  // 车轮
  for (const wx of [-1.34, 1.36]) for (const wz of [-0.86, 0.86]) {
    const p = local2World(x, z, ry, wx, wz);
    addCyl(M.rubber, p.x, 0.36, p.z, 0.36, 0.36, 0.28, 14, { rx: PI / 2, ry });
    addCyl(M.metalLight, p.x, 0.36, p.z, 0.19, 0.19, 0.3, 10, { rx: PI / 2, ry });
  }
  // 车顶架
  if (!burnt && wrng() < 0.35) {
    B(M.metalDark, -0.3, 1.52, 0.6, 1.6, 0.06, 0.06);
    B(M.metalDark, -0.3, 1.52, -0.6, 1.6, 0.06, 0.06);
  }
  addRotCollider(x, z, 4.4, 1.95, 1.5, 'metal', ry, { kind: 'car' });
}
function addBarrier(x, z, ry) {
  const B = (mat, ly, w, h, d) => addBox(mat, x, ly, z, w, h, d, { ry });
  B(M.concrete, 0.18, 2.4, 0.36, 0.78);
  B(M.concrete, 0.5, 2.4, 0.3, 0.52);
  B(M.concrete, 0.85, 2.4, 0.4, 0.32);
  addRotCollider(x, z, 2.4, 0.8, 1.05, 'concrete', ry, { kind: 'barrier' });
}
function addSandbagLine(x1, z1, x2, z2, rows = 3) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  const ang = Math.atan2(-(z2 - z1), x2 - x1);
  const n = Math.max(1, Math.floor(len / 0.58));
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * 0.2;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const x = lerp(x1, x2, t) + (wrand() - 0.5) * 0.1 + Math.cos(ang) * off;
      const z = lerp(z1, z2, t) + (wrand() - 0.5) * 0.1 - Math.sin(ang) * off;
      addBox(M.sandbag, x, 0.14 + r * 0.24, z, 0.6, 0.24, 0.36, { ry: ang + (wrand() - 0.5) * 0.18, rz: (wrand() - 0.5) * 0.08, uv: [0.7, 0.35] });
    }
  }
  const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  addRotCollider(cx, cz, len, 0.5, rows * 0.24 + 0.1, 'dirt', ang, { kind: 'sandbag' });
}

/* ---------------- 街道设施 ---------------- */
function addUtilityPole(x, z, opts = {}) {
  addCyl(M.concreteDark, x, 4.5, z, 0.11, 0.17, 9, 8);
  addBox(M.woodDark, x, 8.15, z, 2.0, 0.12, 0.14);
  addBox(M.woodDark, x, 7.6, z, 1.4, 0.1, 0.12);
  for (const dx of [-0.85, -0.3, 0.3, 0.85]) {
    addCyl(M.glassDark, x + dx, 8.3, z, 0.06, 0.07, 0.18, 6);
  }
  if (opts.transformer) {
    addCyl(M.metalDark, x + 0.42, 6.7, z, 0.3, 0.3, 0.9, 10);
    addBox(M.metalDark, x + 0.2, 7.1, z, 0.36, 0.08, 0.08);
  }
  addCollider(x, z, 0.42, 0.42, 9, 'concrete', { kind: 'pole' });
}
function addWire(x1, y1, z1, x2, y2, z2, sag = 1.3, mat = wireMat) {
  const pts = [];
  const seg = 18;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    pts.push(new THREE.Vector3(
      lerp(x1, x2, t), lerp(y1, y2, t) - sag * 4 * t * (1 - t), lerp(z1, z2, t)
    ));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const line = new THREE.Line(geo, mat);
  scene.add(line);
}
function addStreetLamp(x, z, ry) {
  addCyl(M.metalDark, x, 3.3, z, 0.08, 0.13, 6.6, 8);
  addBox(M.metalDark, x, 0.15, z, 0.4, 0.3, 0.4);
  const dx = Math.sin(ry), dz = Math.cos(ry);
  // 灯臂
  addBox(M.metalDark, x + dx * 0.6, 6.55, z + dz * 0.6, 0.09, 0.09, 1.3, { ry });
  addBox(M.metalDark, x + dx * 1.3, 6.48, z + dz * 1.3, 0.7, 0.14, 0.34, { ry });
  addBox(M.lampGlow, x + dx * 1.3, 6.38, z + dz * 1.3, 0.5, 0.06, 0.24, { ry });
  addCollider(x, z, 0.36, 0.36, 6.6, 'metal', { kind: 'lamp' });
}
function addTireStack(x, z, count = 4) {
  for (let i = 0; i < count; i++) {
    addTorus(M.rubber, x + (wrand() - 0.5) * 0.12, 0.18 + i * 0.27, z + (wrand() - 0.5) * 0.12, 0.36, 0.16, { rx: PI / 2, ry: wrand(0, PI) });
  }
  addCollider(x, z, 0.95, 0.95, count * 0.27, 'rubber', { kind: 'tires' });
}
function addCrate(x, z, size = 1.0, ry = 0) {
  const y = size / 2;
  addBox(M.wood, x, y, z, size, size, size, { ry, uv: [size * 1.4, size * 1.4] });
  const t = 0.07, h = size + 0.03;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const p = local2World(x, z, ry, sx * (size / 2 - t / 2), sz * (size / 2 - t / 2));
    addBox(M.woodDark, p.x, y, p.z, t, h, t, { ry });
  }
  for (const sy of [0.06, size - 0.06]) for (const sz of [-1, 1]) {
    const p = local2World(x, z, ry, 0, sz * (size / 2 - t / 2));
    addBox(M.woodDark, p.x, sy, p.z, size + 0.04, t, t, { ry });
  }
  for (const sy of [0.06, size - 0.06]) for (const sx of [-1, 1]) {
    const p = local2World(x, z, ry, sx * (size / 2 - t / 2), 0);
    addBox(M.woodDark, p.x, sy, p.z, t, t, size + 0.04, { ry });
  }
  addRotCollider(x, z, size + 0.05, size + 0.05, size, 'wood', ry, { kind: 'crate' });
}
function addPallet(x, z, ry) {
  for (const dz of [-0.42, 0, 0.42]) {
    const p = local2World(x, z, ry, 0, dz);
    addBox(M.woodDark, p.x, 0.05, p.z, 1.2, 0.1, 0.12, { ry });
  }
  for (let i = 0; i < 5; i++) {
    const lx = -0.5 + i * 0.25;
    const p = local2World(x, z, ry, lx, 0);
    addBox(M.wood, p.x, 0.13, p.z, 0.18, 0.05, 1.1, { ry });
  }
}
function addTrashBin(x, z, mat = M.metalDark) {
  addCyl(mat, x, 0.48, z, 0.32, 0.28, 0.95, 12);
  addCyl(M.metalDark, x, 0.98, z, 0.34, 0.34, 0.08, 12);
  addTorus(M.metalDark, x, 0.86, z, 0.33, 0.03, { rx: PI / 2 });
  addCollider(x, z, 0.68, 0.68, 1.0, 'metal', { kind: 'bin' });
}
function addRubble(x, z, count = 9) {
  for (let i = 0; i < count; i++) {
    const a = wrand(0, PI * 2), r = wrand(0, 1.3);
    const sx = wrand(0.22, 0.62), sy = wrand(0.12, 0.35), sz = wrand(0.22, 0.62);
    addBox(wrng() < 0.6 ? M.concreteDark : M.concrete, x + Math.cos(a) * r, sy * 0.5, z + Math.sin(a) * r, sx, sy, sz,
      { ry: wrand(0, PI), rx: wrand(-0.3, 0.3), rz: wrand(-0.3, 0.3), uv: [sx * 0.8, sy * 0.8] });
  }
  for (let i = 0; i < 2; i++) {
    addCyl(M.rustDark, x + wrand(-0.8, 0.8), 0.3, z + wrand(-0.8, 0.8), 0.025, 0.025, 0.9, 5, { rx: wrand(-0.8, 0.8), rz: wrand(-0.8, 0.8) });
  }
}
function addPuddle(x, z, rx, rz) {
  const g = new THREE.CircleGeometry(1, 20);
  const m = mat4(x, 0.032, z, rx, rz, 1, -PI / 2, 0, 0);
  SB.add(g, M.puddle, m, null);
}
function addFenceLine(x1, z1, x2, z2, height = 2.6) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  const ang = Math.atan2(-(z2 - z1), x2 - x1);
  const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  // 网格面
  addPlane(M.fence, cx, height / 2 + 0.08, cz, len, height, { ry: ang, uv: [len * 0.62, height * 0.62] });
  // 立柱 & 横杆
  const posts = Math.max(1, Math.round(len / 3));
  for (let i = 0; i <= posts; i++) {
    const t = i / posts;
    addCyl(M.metalDark, lerp(x1, x2, t), height / 2 + 0.15, lerp(z1, z2, t), 0.055, 0.065, height + 0.3, 6);
  }
  addBox(M.metalDark, cx, height + 0.1, cz, len, 0.07, 0.07, { ry: ang });
  addBox(M.metalDark, cx, 0.12, cz, len, 0.06, 0.06, { ry: ang });
  addRotCollider(cx, cz, len, 0.18, height, 'metal', ang, { kind: 'fence', occlude: false, bullet: false });
}
function addGraffiti(idx, x, y, z, w, h, ry) {
  addPlane(M.graffiti[idx % M.graffiti.length], x, y, z, w, h, { ry, uv: [1, 1] });
}
function addSignPlane(mat, x, y, z, w, h, ry) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.y = ry;
  scene.add(mesh);
  return mesh;
}

/* ---------------- 可引爆油桶 ---------------- */
function addExplosiveBarrel(x, z) {
  const g = new THREE.Group();
  const bodyGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.92, 14);
  const body = new THREE.Mesh(bodyGeo, M.explosiveBarrel);
  body.position.y = 0.46;
  g.add(body);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.05, 14), M.metalDark);
  lid.position.y = 0.94; g.add(lid);
  for (const yy of [0.24, 0.68]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.022, 5, 16), M.metalDark);
    ring.rotation.x = PI / 2; ring.position.y = yy; g.add(ring);
  }
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.337, 0.337, 0.14, 14, 1, true), M.barrelBand);
  band.position.y = 0.5; g.add(band);
  g.position.set(x, 0, z);
  scene.add(g);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const col = addCollider(x, z, 0.72, 0.72, 1.0, 'metal', { kind: 'barrel', occlude: false });
  const b = { group: g, x, z, alive: true, hp: 30, collider: col, exploded: false };
  col.ref = b;
  barrels.push(b);
  return b;
}
function addBurningDrum(x, z, scale = 1, kind = 'drum') {
  addCyl(M.rustDark, x, 0.46, z, 0.31, 0.3, 0.92, 12);
  addTorus(M.metalDark, x, 0.3, z, 0.315, 0.022, { rx: PI / 2 });
  addTorus(M.metalDark, x, 0.68, z, 0.315, 0.022, { rx: PI / 2 });
  addCyl(M.black, x, 0.93, z, 0.27, 0.27, 0.04, 12);
  addCollider(x, z, 0.7, 0.7, 1.0, 'metal', { kind: 'drum', occlude: false });
  fireSpots.push({ x, y: 1.05, z, scale, intensity: 26, dist: 16, kind, sound: true });
}

