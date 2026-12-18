// 第一人称武器视图模型：材质、几何辅助函数、四把枪的多部件建模（含手臂）
import * as THREE from 'three';
import { PI } from '../core/utils.js';

export { WM, initWeaponMaterials, GUN_BUILDERS };

const WM = {};
function initWeaponMaterials() {
  WM.metal = new THREE.MeshStandardMaterial({ color: 0x23272d, metalness: 0.72, roughness: 0.44, envMapIntensity: 0.55 });
  WM.metalDark = new THREE.MeshStandardMaterial({ color: 0x101216, metalness: 0.6, roughness: 0.56, envMapIntensity: 0.5 });
  WM.polymer = new THREE.MeshStandardMaterial({ color: 0x181a1e, metalness: 0.1, roughness: 0.84, envMapIntensity: 0.5 });
  WM.tan = new THREE.MeshStandardMaterial({ color: 0x7d6d52, metalness: 0.08, roughness: 0.84, envMapIntensity: 0.5 });
  WM.accent = new THREE.MeshStandardMaterial({ color: 0x2f343b, metalness: 0.62, roughness: 0.5, envMapIntensity: 0.5 });
  WM.glove = new THREE.MeshStandardMaterial({ color: 0x25262a, metalness: 0.05, roughness: 0.92 });
  WM.sleeve = new THREE.MeshStandardMaterial({ color: 0x3a4234, metalness: 0.02, roughness: 0.96 });
  WM.cuff = new THREE.MeshStandardMaterial({ color: 0x2a2e28, metalness: 0.02, roughness: 0.95 });
  WM.lens = new THREE.MeshStandardMaterial({ color: 0x0b1622, metalness: 0.9, roughness: 0.06, transparent: true, opacity: 0.32, envMapIntensity: 1.6 });
  WM.lensRed = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.12, 0.08), fog: false });
  WM.lensGreen = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.15, 2.6, 1.1), fog: false });
  WM.scopeLens = new THREE.MeshStandardMaterial({ color: 0x0c1826, metalness: 1.0, roughness: 0.02, envMapIntensity: 2.2 });
  WM.brass = new THREE.MeshStandardMaterial({ color: 0xb8933f, metalness: 0.9, roughness: 0.3 });
}
function wBox(parent, mat, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz, 'YXZ');
  parent.add(m);
  return m;
}
function wCyl(parent, mat, r, len, x, y, z, axis = 'z', rot = [0, 0, 0], seg = 12, rTop) {
  const g = new THREE.CylinderGeometry(rTop ?? r, r, len, seg);
  if (axis === 'z') g.rotateX(PI / 2);
  else if (axis === 'x') g.rotateZ(PI / 2);
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y, z);
  m.rotation.set(rot[0], rot[1], rot[2], 'YXZ');
  parent.add(m);
  return m;
}
function wLimb(parent, mat, ax, ay, az, bx, by, bz, radius, rTop) {
  const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz);
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(rTop ?? radius, radius, len, 9);
  const m = new THREE.Mesh(g, mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(m);
  return m;
}
function wGlove(parent, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) {
  const g = new THREE.Group();
  const palm = wBox(g, WM.glove, 0.07 * s, 0.085 * s, 0.095 * s, 0, 0, 0);
  wBox(g, WM.glove, 0.065 * s, 0.03 * s, 0.06 * s, 0, 0.045 * s, -0.035 * s, -0.4);
  wBox(g, WM.cuff, 0.082 * s, 0.04 * s, 0.085 * s, 0, -0.05 * s, 0.035 * s);
  g.position.set(x, y, z); g.rotation.set(rx, ry, rz, 'YXZ');
  parent.add(g);
  return g;
}
function addArmsDefault(g, opts = {}) {
  const rh = opts.rh || [0.012, -0.185, 0.095];
  const lh = opts.lh || [-0.012, -0.155, -0.32];
  // 右臂
  wGlove(g, rh[0], rh[1], rh[2], 0.25, 0, 0.1, 1.0);
  wLimb(g, WM.sleeve, rh[0] + 0.03, rh[1] - 0.05, rh[2] + 0.08, rh[0] + 0.2, rh[1] - 0.2, rh[2] + 0.32, 0.045, 0.052);
  wLimb(g, WM.sleeve, rh[0] + 0.2, rh[1] - 0.2, rh[2] + 0.32, rh[0] + 0.34, rh[1] - 0.32, rh[2] + 0.62, 0.055, 0.065);
  // 左臂
  wGlove(g, lh[0], lh[1], lh[2], 0.1, 0.2, -0.25, 1.0);
  wLimb(g, WM.sleeve, lh[0] - 0.03, lh[1] - 0.04, lh[2] + 0.07, lh[0] - 0.2, lh[1] - 0.18, lh[2] + 0.26, 0.045, 0.052);
  wLimb(g, WM.sleeve, lh[0] - 0.2, lh[1] - 0.18, lh[2] + 0.26, lh[0] - 0.36, lh[1] - 0.3, lh[2] + 0.55, 0.055, 0.065);
}
const BORE_Y = -0.09;

function buildAR() {
  const g = new THREE.Group();
  wBox(g, WM.metal, 0.07, 0.095, 0.4, 0, -0.095, -0.03);
  wBox(g, WM.metalDark, 0.074, 0.022, 0.34, 0, -0.048, -0.06);
  wBox(g, WM.accent, 0.03, 0.018, 0.5, 0, -0.034, -0.12);
  for (let i = 0; i < 9; i++) wBox(g, WM.metalDark, 0.036, 0.008, 0.02, 0, -0.022, -0.32 + i * 0.045);
  // 护木与散热孔
  wBox(g, WM.polymer, 0.068, 0.08, 0.3, 0, -0.1, -0.36);
  for (let i = 0; i < 5; i++) {
    wBox(g, WM.metalDark, 0.072, 0.02, 0.032, 0, -0.1, -0.25 - i * 0.055);
    wBox(g, WM.metalDark, 0.02, 0.072, 0.032, 0, -0.1, -0.25 - i * 0.055);
  }
  wBox(g, WM.accent, 0.072, 0.012, 0.3, 0, -0.14, -0.36);
  wCyl(g, WM.metalDark, 0.013, 0.26, 0, BORE_Y, -0.62, 'z');
  wCyl(g, WM.metal, 0.024, 0.08, 0, BORE_Y, -0.76, 'z', [0, 0, 0], 10);
  for (let i = 0; i < 3; i++) wBox(g, WM.black, 0.052, 0.012, 0.01, 0, BORE_Y, -0.735 - i * 0.022);
  wBox(g, WM.metalDark, 0.03, 0.045, 0.04, 0, -0.07, -0.56);
  // 枪托
  wCyl(g, WM.metalDark, 0.018, 0.22, 0, -0.085, 0.26, 'z', [0, 0, 0], 8);
  wBox(g, WM.polymer, 0.052, 0.12, 0.2, 0, -0.105, 0.35);
  wBox(g, WM.polymer, 0.06, 0.145, 0.025, 0, -0.11, 0.455);
  wBox(g, WM.polymer, 0.042, 0.12, 0.055, 0, -0.185, 0.09, 0.32);
  wBox(g, WM.metalDark, 0.012, 0.012, 0.09, 0, -0.155, 0.01);
  wBox(g, WM.metalDark, 0.012, 0.035, 0.012, 0, -0.17, 0.035, 0.3);
  // 弹匣
  const mag = new THREE.Group();
  wBox(mag, WM.polymer, 0.045, 0.19, 0.085, 0, -0.08, 0, -0.13);
  wBox(mag, WM.metalDark, 0.05, 0.025, 0.095, 0, -0.175, 0.012, -0.13);
  mag.position.set(0, -0.2, -0.07);
  g.add(mag);
  // 拉机柄
  const bolt = new THREE.Group();
  wBox(bolt, WM.metal, 0.05, 0.022, 0.045, 0, 0, 0);
  wBox(bolt, WM.metal, 0.085, 0.016, 0.02, 0, 0, 0.025);
  bolt.position.set(0, -0.045, 0.17);
  g.add(bolt);
  // 红点镜
  wBox(g, WM.metalDark, 0.036, 0.018, 0.07, 0, -0.024, -0.06);
  const sx = 0.022, sh = 0.052, sz = -0.06, st = 0.007;
  wBox(g, WM.metalDark, st, sh, 0.03, -sx, 0, sz);
  wBox(g, WM.metalDark, st, sh, 0.03, sx, 0, sz);
  wBox(g, WM.metalDark, sx * 2 + st, st, 0.03, 0, sh / 2, sz);
  wBox(g, WM.metalDark, sx * 2 + st, st * 0.6, 0.03, 0, -sh / 2, sz);
  wBox(g, WM.lens, sx * 2 - 0.004, sh - 0.01, 0.004, 0, 0, sz);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 8, 6), WM.lensRed);
  dot.position.set(0, 0, sz - 0.02); g.add(dot);
  wBox(g, WM.metalDark, 0.018, 0.03, 0.02, 0, -0.02, -0.53);
  wBox(g, WM.accent, 0.02, 0.02, 0.03, 0.042, -0.1, 0.0);
  addArmsDefault(g);
  return { group: g, mag, bolt, pump: null, flashPos: new THREE.Vector3(0, BORE_Y, -0.82) };
}
function buildSMG() {
  const g = new THREE.Group();
  wBox(g, WM.metal, 0.064, 0.09, 0.32, 0, -0.095, -0.02);
  wBox(g, WM.metalDark, 0.07, 0.02, 0.28, 0, -0.047, -0.04);
  wBox(g, WM.accent, 0.026, 0.016, 0.34, 0, -0.033, -0.08);
  for (let i = 0; i < 6; i++) wBox(g, WM.metalDark, 0.03, 0.007, 0.018, 0, -0.022, -0.22 + i * 0.04);
  // 护木/枪管罩
  wBox(g, WM.polymer, 0.06, 0.065, 0.18, 0, -0.095, -0.26);
  for (let i = 0; i < 4; i++) wBox(g, WM.metalDark, 0.064, 0.016, 0.028, 0, -0.095, -0.2 - i * 0.04);
  wCyl(g, WM.metalDark, 0.012, 0.12, 0, BORE_Y, -0.4, 'z');
  wCyl(g, WM.metal, 0.019, 0.055, 0, BORE_Y, -0.46, 'z', [0, 0, 0], 10);
  // 骨架枪托
  wBox(g, WM.metalDark, 0.03, 0.026, 0.24, 0, -0.052, 0.26);
  wBox(g, WM.metalDark, 0.036, 0.13, 0.028, 0, -0.105, 0.38);
  wBox(g, WM.metalDark, 0.03, 0.022, 0.2, 0, -0.155, 0.3, 0.35);
  wBox(g, WM.polymer, 0.045, 0.11, 0.052, 0, -0.18, 0.075, 0.28);
  wBox(g, WM.metalDark, 0.012, 0.012, 0.08, 0, -0.152, 0.0);
  wBox(g, WM.metalDark, 0.012, 0.03, 0.012, 0, -0.165, 0.022, 0.3);
  // 垂直前握把
  wCyl(g, WM.polymer, 0.018, 0.11, 0, -0.175, -0.22, 'y', [0.15, 0, 0], 8);
  // 弹匣
  const mag = new THREE.Group();
  wBox(mag, WM.polymer, 0.04, 0.25, 0.065, 0, -0.12, 0);
  wBox(mag, WM.metalDark, 0.045, 0.025, 0.072, 0, -0.25, 0);
  mag.position.set(0, -0.17, -0.06);
  g.add(mag);
  // 侧面拉机柄
  const bolt = new THREE.Group();
  wCyl(bolt, WM.metal, 0.011, 0.05, 0, 0, 0, 'x', [0, 0, 0], 8);
  wBox(bolt, WM.metal, 0.022, 0.022, 0.022, 0.028, 0, 0);
  bolt.position.set(0.04, -0.065, 0.075);
  g.add(bolt);
  // 全息瞄准镜
  wBox(g, WM.metalDark, 0.04, 0.02, 0.08, 0, -0.028, -0.05);
  wBox(g, WM.metalDark, 0.048, 0.007, 0.045, 0, 0.028, -0.05);
  wBox(g, WM.metalDark, 0.007, 0.058, 0.045, -0.023, 0, -0.05);
  wBox(g, WM.metalDark, 0.007, 0.058, 0.045, 0.023, 0, -0.05);
  wBox(g, WM.metalDark, 0.05, 0.008, 0.045, 0, -0.03, -0.05);
  wBox(g, WM.lens, 0.038, 0.048, 0.003, 0, -0.001, -0.055);
  const reticle = new THREE.Mesh(new THREE.TorusGeometry(0.0065, 0.0009, 5, 20), WM.lensGreen);
  reticle.position.set(0, 0, -0.045); g.add(reticle);
  const rdot = new THREE.Mesh(new THREE.SphereGeometry(0.0013, 6, 5), WM.lensGreen);
  rdot.position.set(0, 0, -0.045); g.add(rdot);
  addArmsDefault(g, { rh: [0.01, -0.18, 0.08], lh: [-0.01, -0.175, -0.22] });
  return { group: g, mag, bolt, pump: null, flashPos: new THREE.Vector3(0, BORE_Y, -0.51) };
}
function buildShotgun() {
  const g = new THREE.Group();
  wBox(g, WM.metal, 0.064, 0.095, 0.32, 0, -0.095, 0.03);
  wBox(g, WM.metalDark, 0.068, 0.02, 0.28, 0, -0.045, 0.0);
  // 枪管 + 弹仓管
  wCyl(g, WM.metalDark, 0.015, 0.64, 0, BORE_Y, -0.44, 'z', [0, 0, 0], 12);
  wCyl(g, WM.metal, 0.0135, 0.52, 0, -0.128, -0.37, 'z', [0, 0, 0], 10);
  wCyl(g, WM.metalDark, 0.018, 0.03, 0, -0.128, -0.64, 'z', [0, 0, 0], 10);
  // 散热肋条
  wBox(g, WM.metalDark, 0.014, 0.014, 0.6, 0, -0.066, -0.43);
  // 准星（原点处，保证 ADS 精确对准屏幕中心）
  wBox(g, WM.metalDark, 0.02, 0.045, 0.035, 0, -0.035, -0.735);
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 6), WM.brass);
  bead.position.set(0, 0, -0.74); g.add(bead);
  // 抛壳口
  wBox(g, WM.black, 0.012, 0.038, 0.1, 0.034, -0.075, 0.03);
  // 木质枪托
  wBox(g, WM.tan, 0.052, 0.105, 0.3, 0, -0.11, 0.34, -0.1);
  wBox(g, WM.polymer, 0.058, 0.13, 0.025, 0, -0.135, 0.49);
  wBox(g, WM.polymer, 0.044, 0.11, 0.052, 0, -0.18, 0.1, 0.35);
  wBox(g, WM.metalDark, 0.012, 0.012, 0.085, 0, -0.155, 0.015);
  wBox(g, WM.metalDark, 0.012, 0.032, 0.012, 0, -0.168, 0.04, 0.3);
  // 弹匣（霰弹枪无弹匣，占位空组）
  const mag = new THREE.Group();
  g.add(mag);
  const bolt = new THREE.Group(); g.add(bolt);
  // 泵动护木（独立）
  const pump = new THREE.Group();
  wBox(pump, WM.tan, 0.058, 0.052, 0.18, 0, -0.118, -0.33);
  for (let i = 0; i < 5; i++) wBox(pump, WM.woodDark || WM.tan, 0.064, 0.012, 0.018, 0, -0.118, -0.4 + i * 0.035);
  wBox(pump, WM.metalDark, 0.02, 0.02, 0.3, -0.028, -0.12, -0.2);
  wBox(pump, WM.metalDark, 0.02, 0.02, 0.3, 0.028, -0.12, -0.2);
  g.add(pump);
  // 右臂
  wGlove(g, 0.012, -0.185, 0.115, 0.3, 0, 0.1, 1.0);
  wLimb(g, WM.sleeve, 0.04, -0.23, 0.19, 0.21, -0.38, 0.43, 0.045, 0.052);
  wLimb(g, WM.sleeve, 0.21, -0.38, 0.43, 0.35, -0.5, 0.72, 0.055, 0.065);
  // 左臂随泵动护木移动
  wGlove(pump, -0.012, -0.155, -0.33, 0.1, 0.2, -0.25, 1.0);
  wLimb(pump, WM.sleeve, -0.04, -0.2, -0.26, -0.21, -0.34, -0.07, 0.045, 0.052);
  wLimb(pump, WM.sleeve, -0.21, -0.34, -0.07, -0.36, -0.45, 0.24, 0.055, 0.065);
  return { group: g, mag, bolt, pump, flashPos: new THREE.Vector3(0, BORE_Y, -0.82) };
}
function buildDMR() {
  const g = new THREE.Group();
  wBox(g, WM.metal, 0.064, 0.095, 0.42, 0, -0.095, 0.0);
  wBox(g, WM.metalDark, 0.068, 0.02, 0.38, 0, -0.045, -0.02);
  // 护木
  wBox(g, WM.polymer, 0.062, 0.075, 0.34, 0, -0.095, -0.37);
  for (let i = 0; i < 5; i++) {
    wBox(g, WM.metalDark, 0.066, 0.022, 0.04, 0, -0.095, -0.24 - i * 0.06);
    wBox(g, WM.metalDark, 0.024, 0.07, 0.04, 0, -0.095, -0.24 - i * 0.06);
  }
  // 枪管 + 制退器
  wCyl(g, WM.metalDark, 0.0145, 0.58, 0, BORE_Y, -0.62, 'z', [0, 0, 0], 12);
  wCyl(g, WM.metal, 0.024, 0.095, 0, BORE_Y, -0.92, 'z', [0, 0, 0], 10);
  for (let i = 0; i < 3; i++) wBox(g, WM.black, 0.052, 0.014, 0.012, 0, BORE_Y, -0.885 - i * 0.028);
  // 精确枪托
  wBox(g, WM.polymer, 0.052, 0.11, 0.36, 0, -0.105, 0.36);
  wBox(g, WM.polymer, 0.056, 0.035, 0.2, 0, -0.04, 0.34);
  wBox(g, WM.polymer, 0.06, 0.15, 0.025, 0, -0.115, 0.545);
  wBox(g, WM.polymer, 0.03, 0.05, 0.16, 0, -0.185, 0.42, 0.35);
  wBox(g, WM.polymer, 0.044, 0.115, 0.052, 0, -0.185, 0.1, 0.3);
  wBox(g, WM.metalDark, 0.012, 0.012, 0.09, 0, -0.155, 0.015);
  wBox(g, WM.metalDark, 0.012, 0.032, 0.012, 0, -0.168, 0.04, 0.3);
  // 弹匣
  const mag = new THREE.Group();
  wBox(mag, WM.metalDark, 0.045, 0.17, 0.09, 0, -0.075, 0, -0.08);
  wBox(mag, WM.metal, 0.05, 0.022, 0.098, 0, -0.165, 0.007, -0.08);
  mag.position.set(0, -0.2, -0.03);
  g.add(mag);
  // 拉机柄
  const bolt = new THREE.Group();
  wCyl(bolt, WM.metal, 0.011, 0.055, 0, 0, 0, 'x', [0, 0, 0], 8);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 6), WM.metal);
  knob.position.set(0.035, 0, 0); bolt.add(knob);
  bolt.position.set(0.042, -0.07, 0.09);
  g.add(bolt);
  // 瞄准镜（光轴位于原点）
  wBox(g, WM.metalDark, 0.03, 0.025, 0.32, 0, -0.045, -0.06);
  wCyl(g, WM.metalDark, 0.024, 0.3, 0, 0, -0.06, 'z', [0, 0, 0], 16);
  wCyl(g, WM.metalDark, 0.033, 0.09, 0, 0, -0.245, 'z', [0, 0, 0], 16);
  wCyl(g, WM.metalDark, 0.028, 0.06, 0, 0, 0.085, 'z', [0, 0, 0], 16);
  wCyl(g, WM.metalDark, 0.02, 0.075, 0, 0, 0.125, 'z', [0, 0, 0], 16);
  // 镜片
  wCyl(g, WM.scopeLens, 0.03, 0.004, 0, 0, -0.29, 'z', [0, 0, 0], 16);
  wCyl(g, WM.scopeLens, 0.024, 0.004, 0, 0, 0.16, 'z', [0, 0, 0], 16);
  // 调节旋钮
  wCyl(g, WM.metalDark, 0.013, 0.03, 0, 0.034, -0.06, 'y', [0, 0, 0], 10);
  wCyl(g, WM.metalDark, 0.013, 0.03, 0.034, 0, -0.06, 'x', [0, 0, 0], 10);
  wBox(g, WM.accent, 0.03, 0.012, 0.03, 0, -0.032, -0.17);
  wBox(g, WM.accent, 0.03, 0.012, 0.03, 0, -0.032, 0.02);
  addArmsDefault(g, { rh: [0.01, -0.185, 0.105], lh: [-0.01, -0.155, -0.34] });
  return { group: g, mag, bolt, pump: null, flashPos: new THREE.Vector3(0, BORE_Y, -0.98) };
}
const GUN_BUILDERS = { ar: buildAR, smg: buildSMG, shotgun: buildShotgun, dmr: buildDMR };
