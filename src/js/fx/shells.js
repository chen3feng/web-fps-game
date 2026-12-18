// 抛出的弹壳（物理弹跳 + 落地叮当声）
import * as THREE from 'three';
import { rand } from '../core/utils.js';
import { scene } from '../core/state.js';

export { shells, initShells, ejectShell };

const shells = [];
let shellCursor = 0;
function initShells() {
  const geo = new THREE.CylinderGeometry(0.013, 0.013, 0.06, 6);
  const mat = new THREE.MeshStandardMaterial({ color: 0xc9a14a, metalness: 0.92, roughness: 0.3 });
  for (let i = 0; i < 30; i++) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false; mesh.castShadow = false; mesh.receiveShadow = false;
    scene.add(mesh);
    shells.push({ mesh, active: false, vel: new THREE.Vector3(), spin: new THREE.Vector3(), life: 0, bounces: 0, age: 0 });
  }
}
function ejectShell(x, y, z, vx, vy, vz) {
  const s = shells[shellCursor++ % shells.length];
  s.active = true; s.age = 0; s.life = 4.5; s.bounces = 0;
  s.mesh.visible = true;
  s.mesh.position.set(x, y, z);
  s.mesh.rotation.set(rand(0, 6), rand(0, 6), rand(0, 6));
  s.vel.set(vx, vy, vz);
  s.spin.set(rand(-18, 18), rand(-18, 18), rand(-18, 18));
}
