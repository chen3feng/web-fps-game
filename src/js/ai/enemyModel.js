// 敌人模型与骨骼层级：材质、人形建模（骨盆/躯干/头/四肢/头盔/枪）、两骨手臂 IK
import * as THREE from 'three';
import { PI, clamp } from '../core/utils.js';
import { pbrMat } from '../materials.js';
import { TEX } from '../textures/pbr.js';
import { ENEMY_TYPES } from './enemyTypes.js';

export { ENEMY_MATS, initEnemyMaterials, buildEnemyModel, solveArmIK };

const ENEMY_MATS = {};

function initEnemyMaterials() {
  for (const type in ENEMY_TYPES) {
    const cfg = ENEMY_TYPES[type];
    ENEMY_MATS[type] = {
      cloth: pbrMat(TEX.fabric, { color: cfg.cloth, tile: 0.9, roughness: 1 }),
      vest: pbrMat(TEX.fabric, { color: cfg.vest, tile: 1.0, roughness: 1 }),
      helmet: pbrMat(TEX.metalPaint, { color: cfg.helmet, tile: 1.4, metalness: 0.35 }),
      skin: new THREE.MeshStandardMaterial({ color: 0x8a6f5c, roughness: 0.85 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.82, metalness: 0.15 }),
      gun: new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.5, metalness: 0.65 }),
      goggle: cfg.heavy
        ? new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.16, 0.08), fog: false })
        : new THREE.MeshStandardMaterial({ color: 0x0d1218, metalness: 0.85, roughness: 0.15 }),
    };
  }
}
function buildEnemyModel(type) {
  const cfg = ENEMY_TYPES[type];
  const base = ENEMY_MATS[type];
  const mats = {
    cloth: base.cloth.clone(), vest: base.vest.clone(), helmet: base.helmet.clone(),
    skin: base.skin.clone(), dark: base.dark.clone(), gun: base.gun.clone(), goggle: base.goggle,
  };
  const mk = (geo, mat, x, y, z, parent) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
    parent.add(m); return m;
  };
  const root = new THREE.Group();
  const fallPivot = new THREE.Group(); root.add(fallPivot);
  const body = new THREE.Group(); fallPivot.add(body);
  mk(new THREE.BoxGeometry(0.34, 0.22, 0.23), mats.cloth, 0, 0.98, 0, body);
  // 腿
  const makeLeg = (sx) => {
    const leg = new THREE.Group(); leg.position.set(sx * 0.11, 0.94, 0); body.add(leg);
    mk(new THREE.BoxGeometry(0.155, 0.45, 0.17), mats.cloth, 0, -0.22, 0, leg);
    const knee = new THREE.Group(); knee.position.set(0, -0.45, 0); leg.add(knee);
    mk(new THREE.BoxGeometry(0.125, 0.42, 0.135), mats.cloth, 0, -0.21, 0, knee);
    mk(new THREE.BoxGeometry(0.135, 0.115, 0.27), mats.dark, 0, -0.44, -0.045, knee);
    mk(new THREE.BoxGeometry(0.14, 0.12, 0.05), mats.vest, 0, -0.05, -0.08, knee);
    return { leg, knee };
  };
  const L = makeLeg(-1), R = makeLeg(1);
  // 躯干
  const torsoPivot = new THREE.Group(); torsoPivot.position.set(0, 1.06, 0); body.add(torsoPivot);
  mk(new THREE.BoxGeometry(0.4, 0.54, 0.24), mats.cloth, 0, 0.3, 0, torsoPivot);
  mk(new THREE.BoxGeometry(0.44, 0.4, 0.29), mats.vest, 0, 0.32, 0, torsoPivot);
  for (const px of [-0.14, 0, 0.14]) mk(new THREE.BoxGeometry(0.1, 0.13, 0.06), mats.dark, px, 0.19, -0.16, torsoPivot);
  mk(new THREE.BoxGeometry(0.12, 0.16, 0.07), mats.dark, 0.2, 0.36, -0.1, torsoPivot);
  if (cfg.heavy) {
    mk(new THREE.BoxGeometry(0.5, 0.34, 0.34), mats.vest, 0, 0.34, 0, torsoPivot);
    mk(new THREE.BoxGeometry(0.16, 0.16, 0.08), mats.helmet, -0.22, 0.5, 0, torsoPivot);
    mk(new THREE.BoxGeometry(0.16, 0.16, 0.08), mats.helmet, 0.22, 0.5, 0, torsoPivot);
  }
  // 头部 + 头盔 + 护目镜
  const headPivot = new THREE.Group(); headPivot.position.set(0, 0.62, 0); torsoPivot.add(headPivot);
  mk(new THREE.BoxGeometry(0.22, 0.24, 0.22), mats.skin, 0, 0.12, 0, headPivot);
  mk(new THREE.BoxGeometry(0.235, 0.1, 0.235), mats.dark, 0, 0.06, 0, headPivot);
  const helmetGroup = new THREE.Group(); headPivot.add(helmetGroup);
  mk(new THREE.BoxGeometry(0.27, 0.13, 0.28), mats.helmet, 0, 0.235, 0.01, helmetGroup);
  const dome = mk(new THREE.SphereGeometry(0.145, 10, 7, 0, PI * 2, 0, PI * 0.55), mats.helmet, 0, 0.23, 0.01, helmetGroup);
  dome.scale.set(1, 0.95, 1.08);
  mk(new THREE.BoxGeometry(0.215, 0.07, 0.045), mats.goggle, 0, 0.14, -0.115, helmetGroup);
  mk(new THREE.BoxGeometry(0.28, 0.035, 0.05), mats.dark, 0, 0.14, -0.09, helmetGroup);
  if (cfg.heavy) mk(new THREE.BoxGeometry(0.1, 0.2, 0.12), mats.helmet, 0.15, 0.18, 0, helmetGroup);
  // 手臂
  const makeArm = (sx) => {
    const arm = new THREE.Group(); arm.position.set(sx * 0.265, 0.48, 0); torsoPivot.add(arm);
    mk(new THREE.BoxGeometry(0.115, 0.3, 0.12), mats.cloth, 0, -0.15, 0, arm);
    mk(new THREE.BoxGeometry(0.13, 0.11, 0.14), mats.vest, 0, 0, 0, arm);
    const elbow = new THREE.Group(); elbow.position.set(0, -0.3, 0); arm.add(elbow);
    mk(new THREE.BoxGeometry(0.095, 0.28, 0.1), mats.cloth, 0, -0.14, 0, elbow);
    mk(new THREE.BoxGeometry(0.09, 0.09, 0.1), mats.dark, 0, -0.3, 0, elbow);
    return { arm, elbow };
  };
  const AL = makeArm(-1), AR = makeArm(1);
  // 手持步枪
  const gunGroup = new THREE.Group(); torsoPivot.add(gunGroup);
  mk(new THREE.BoxGeometry(0.055, 0.08, 0.46), mats.gun, 0, 0, -0.1, gunGroup);
  const barrel = mk(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 8), mats.dark, 0, 0.005, -0.48, gunGroup);
  barrel.rotation.x = PI / 2;
  mk(new THREE.BoxGeometry(0.04, 0.14, 0.07), mats.dark, 0, -0.09, -0.12, gunGroup);
  mk(new THREE.BoxGeometry(0.045, 0.09, 0.2), mats.gun, 0, -0.015, 0.22, gunGroup);
  mk(new THREE.BoxGeometry(0.03, 0.07, 0.04), mats.dark, 0, -0.06, 0.08, gunGroup);
  mk(new THREE.BoxGeometry(0.03, 0.04, 0.08), mats.gun, 0, 0.06, -0.06, gunGroup);
  gunGroup.position.set(0.13, 0.42, -0.27);
  root.scale.setScalar(cfg.scale);
  return {
    root, fallPivot, body, torsoPivot, headPivot, helmetGroup,
    armL: AL.arm, elbowL: AL.elbow, armR: AR.arm, elbowR: AR.elbow,
    legL: L.leg, kneeL: L.knee, legR: R.leg, kneeR: R.knee,
    gunGroup, mats, muzzleLocal: new THREE.Vector3(0, 0.005, -0.66),
  };
}

// 两骨 IK（在 torsoPivot 局部空间求解）
const _ikShoulder = new THREE.Vector3(), _ikToT = new THREE.Vector3(), _ikDir = new THREE.Vector3();
const _ikPole = new THREE.Vector3(), _ikElbow = new THREE.Vector3(), _ikUpper = new THREE.Vector3();
const _ikFore = new THREE.Vector3(), _ikDown = new THREE.Vector3(0, -1, 0), _ikInvQ = new THREE.Quaternion();
function solveArmIK(armPivot, elbowPivot, target, poleX, poleY, poleZ) {
  const L1 = 0.3, L2 = 0.3;
  _ikShoulder.copy(armPivot.position);
  _ikToT.subVectors(target, _ikShoulder);
  let d = _ikToT.length();
  if (d < 0.001) return;
  _ikDir.copy(_ikToT).multiplyScalar(1 / d);
  d = clamp(d, 0.08, L1 + L2 - 0.01);
  const cosA = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  _ikPole.set(poleX, poleY, poleZ);
  _ikPole.addScaledVector(_ikDir, -_ikPole.dot(_ikDir));
  if (_ikPole.lengthSq() < 1e-6) _ikPole.set(0, -1, 0);
  _ikPole.normalize();
  _ikElbow.copy(_ikShoulder).addScaledVector(_ikDir, L1 * cosA).addScaledVector(_ikPole, L1 * sinA);
  _ikUpper.subVectors(_ikElbow, _ikShoulder).normalize();
  armPivot.quaternion.setFromUnitVectors(_ikDown, _ikUpper);
  _ikFore.copy(_ikShoulder).addScaledVector(_ikDir, d).sub(_ikElbow).normalize();
  _ikInvQ.copy(armPivot.quaternion).invert();
  _ikFore.applyQuaternion(_ikInvQ);
  elbowPivot.quaternion.setFromUnitVectors(_ikDown, _ikFore);
}
