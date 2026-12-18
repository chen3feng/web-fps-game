// 曳光弹（循环复用池）
import * as THREE from 'three';
import { scene, noAOObjects } from '../core/state.js';

export { tracers, initTracers, spawnTracer };

/* ---------------- 曳光弹 / 弹壳 / 冲击波 ---------------- */
const tracers = [];
let tracerCursor = 0;
function initTracers() {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  for (let i = 0; i < 22; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffcf8a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending,
      depthWrite: false, fog: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 9;
    scene.add(mesh); noAOObjects.push(mesh);
    tracers.push({ mesh, life: 0, maxLife: 0.06, baseOpacity: 0.9 });
  }
}
const _tracerDir = new THREE.Vector3();
function spawnTracer(sx, sy, sz, ex, ey, ez, opts = {}) {
  const dx = ex - sx, dy = ey - sy, dz = ez - sz;
  const len = Math.hypot(dx, dy, dz);
  if (len < 0.6) return;
  const tr = tracers[tracerCursor++ % tracers.length];
  tr.mesh.position.set((sx + ex) / 2, (sy + ey) / 2, (sz + ez) / 2);
  _tracerDir.set(dx / len, dy / len, dz / len);
  tr.mesh.quaternion.setFromUnitVectors(_tracerZ, _tracerDir);
  const th = opts.thickness ?? 0.032;
  tr.mesh.scale.set(th, th, len);
  tr.mesh.material.color.setRGB(opts.r ?? 2.0, opts.g ?? 1.35, opts.b ?? 0.55);
  tr.mesh.material.opacity = 0.9;
  tr.mesh.visible = true;
  tr.life = tr.maxLife = opts.life ?? 0.055;
  tr.baseOpacity = 0.9;
}

const _tracerZ = new THREE.Vector3(0, 0, 1);
