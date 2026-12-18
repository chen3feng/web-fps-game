// 火焰闪烁点光源、爆炸闪光灯池、太阳阴影跟随玩家（纹素对齐防抖动）
import * as THREE from 'three';
import { clamp01 } from '../core/utils.js';
import { scene, camera, gameTime } from '../core/state.js';
import { fireSpots } from '../world/worldState.js';
import { sunLight, sunDir } from './sky.js';
import { playerForward } from '../gameplay/player.js';

export { explosionLights, initFireLights, updateLights, updateSunShadow };

const explosionLights = []; // 4 盏复用的爆炸闪光灯

/* ---------------- 火焰 / 爆炸 点光源（固定数量） ---------------- */
function initFireLights() {
  for (const f of fireSpots) {
    const L = new THREE.PointLight(0xff7a30, f.intensity, f.dist, 1.7);
    L.position.set(f.x, f.y + 0.55, f.z);
    L.userData.base = f.intensity;
    L.userData.seed = Math.random() * 100;
    scene.add(L);
    f.light = L;
  }
  for (let i = 0; i < 4; i++) {
    const L = new THREE.PointLight(0xffb060, 0, 34, 1.8);
    L.position.set(0, -60, 0);
    L.userData.timer = 0;
    L.userData.maxIntensity = 0;
    scene.add(L);
    explosionLights.push(L);
  }
}
function updateLights(dt) {
  const t = gameTime;
  for (let i = 0; i < fireSpots.length; i++) {
    const f = fireSpots[i];
    if (!f.light) continue;
    const s = f.light.userData.seed;
    const fl = 0.78 + 0.15 * Math.sin(t * 11 + s) + 0.1 * Math.sin(t * 23.7 + s * 2) + 0.06 * Math.sin(t * 41.3 + s * 3);
    f.light.intensity = f.light.userData.base * Math.max(0.45, fl);
  }
  for (let i = 0; i < explosionLights.length; i++) {
    const L = explosionLights[i];
    if (L.userData.timer > 0) {
      L.userData.timer -= dt;
      const k = clamp01(L.userData.timer / 0.22);
      L.intensity = L.userData.maxIntensity * k * k;
      if (L.userData.timer <= 0) L.intensity = 0;
    }
  }
}

/* ---------------- 阴影跟随玩家 + 纹素对齐（texel snapping） ---------------- */
const _sunEye = new THREE.Vector3();
const _sunFocus = new THREE.Vector3();
const _sunRot = new THREE.Matrix4();
const _sunInv = new THREE.Matrix4();
const _sunUp = new THREE.Vector3(0, 1, 0);
function updateSunShadow() {
  if (!sunLight) return;
  const size = sunLight.shadow.mapSize.x;
  const cam = sunLight.shadow.camera;
  const texelX = (cam.right - cam.left) / size;
  const texelY = (cam.top - cam.bottom) / size;
  // 焦点放在玩家前方，覆盖主要可视区域
  const fx = camera.position.x + playerForward.x * 16;
  const fz = camera.position.z + playerForward.z * 16;
  _sunFocus.set(fx, 0, fz);
  const D = 110;
  _sunEye.copy(_sunFocus).addScaledVector(sunDir, D);
  _sunRot.lookAt(_sunEye, _sunFocus, _sunUp);
  _sunInv.copy(_sunRot).invert();
  const e = _sunRot.elements;
  const lx = e[0] * fx + e[8] * fz;
  const ly = e[1] * fx + e[9] * fz;
  const lz = e[2] * fx + e[10] * fz;
  const sx = Math.round(lx / texelX) * texelX;
  const sy = Math.round(ly / texelY) * texelY;
  const ie = _sunInv.elements;
  const wx = ie[0] * sx + ie[4] * sy + ie[8] * lz;
  const wy = ie[1] * sx + ie[5] * sy + ie[9] * lz;
  const wz = ie[2] * sx + ie[6] * sy + ie[10] * lz;
  sunLight.target.position.set(wx, wy, wz);
  sunLight.position.set(wx + sunDir.x * D, wy + sunDir.y * D, wz + sunDir.z * D);
  sunLight.target.updateMatrixWorld();
  sunLight.updateMatrixWorld();
}
