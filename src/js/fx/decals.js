// 弹孔与爆炸焦痕贴花（循环复用的贴花池）
import * as THREE from 'three';
import { PI, rand } from '../core/utils.js';
import { scene, noAOObjects } from '../core/state.js';
import { CTEX } from '../textures/canvas.js';

export { decalPool, initDecals, spawnBulletHole, spawnScorch };

/* ---------------- 贴花 ---------------- */
const decalPool = { holes: [], scorch: [] };
const _decalNormal = new THREE.Vector3();
const _decalZ = new THREE.Vector3(0, 0, 1);
let holeCursor = 0, scorchCursor = 0;
function initDecals() {
  const geo = new THREE.PlaneGeometry(1, 1);
  const holeMat = new THREE.MeshBasicMaterial({
    map: CTEX.hole, transparent: true, depthWrite: false, color: 0xffffff,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
  for (let i = 0; i < 60; i++) {
    const m = new THREE.Mesh(geo, holeMat);
    m.visible = false; m.renderOrder = 4; m.frustumCulled = false;
    scene.add(m); noAOObjects.push(m); decalPool.holes.push(m);
  }
  const scorchMat = new THREE.MeshBasicMaterial({
    map: CTEX.scorch, transparent: true, depthWrite: false, opacity: 0.95,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  });
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(geo, scorchMat);
    m.visible = false; m.renderOrder = 3; m.frustumCulled = false;
    scene.add(m); noAOObjects.push(m); decalPool.scorch.push(m);
  }
}
function placeDecal(mesh, x, y, z, nx, ny, nz, size, rot) {
  mesh.position.set(x + nx * 0.014, y + ny * 0.014, z + nz * 0.014);
  _decalNormal.set(nx, ny, nz);
  mesh.quaternion.setFromUnitVectors(_decalZ, _decalNormal);
  mesh.rotateZ(rot);
  mesh.scale.set(size, size, 1);
  mesh.visible = true;
}
function spawnBulletHole(x, y, z, nx, ny, nz, size = 0.2) {
  const m = decalPool.holes[holeCursor++ % decalPool.holes.length];
  placeDecal(m, x, y, z, nx, ny, nz, size * rand(0.8, 1.2), rand(0, PI * 2));
}
function spawnScorch(x, z, size) {
  const m = decalPool.scorch[scorchCursor++ % decalPool.scorch.length];
  placeDecal(m, x, 0.028, z, 0, 1, 0, size, rand(0, PI * 2));
}
