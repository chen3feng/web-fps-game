// 冲击波光环（爆炸 / 炮击）
import * as THREE from 'three';
import { PI } from '../core/utils.js';
import { scene, noAOObjects } from '../core/state.js';

export { shockRings, initShockRings, spawnShockRing };

const shockRings = [];

function initShockRings() {
  const geo = new THREE.RingGeometry(0.72, 1.0, 44);
  for (let i = 0; i < 8; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffc27a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, fog: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -PI / 2;
    mesh.visible = false; mesh.renderOrder = 8; mesh.frustumCulled = false;
    scene.add(mesh); noAOObjects.push(mesh);
    shockRings.push({ mesh, active: false, t: 0, dur: 0.4, maxR: 6, baseOp: 0.8 });
  }
}
let ringCursor = 0;
function spawnShockRing(x, y, z, maxR, dur = 0.42, color = [2.2, 1.4, 0.7], baseOp = 0.85) {
  const r = shockRings[ringCursor++ % shockRings.length];
  r.active = true; r.t = 0; r.dur = dur; r.maxR = maxR; r.baseOp = baseOp;
  r.mesh.position.set(x, y, z);
  r.mesh.visible = true;
  r.mesh.material.color.setRGB(color[0], color[1], color[2]);
}

