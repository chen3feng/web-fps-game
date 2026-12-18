// 静态几何合批器：按“材质 + 空间分区”合并静态网格以减少 draw call
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MAP_HALF } from '../core/config.js';
import { PI, clamp } from '../core/utils.js';

export let SB = null;
export function beginBatch() { SB = new StaticBatch(); }

export { UNIT, mat4, StaticBatch, tile, addBox, addCyl, addPlane, addSphere, addCone, addTorus };

/* ---------------- 静态几何合批器（按 材质 + 空间分区 合并） ---------------- */
const UNIT = {
  box: new THREE.BoxGeometry(1, 1, 1),
  plane: new THREE.PlaneGeometry(1, 1),
  sphere: new THREE.SphereGeometry(1, 12, 8),
  cone: new THREE.ConeGeometry(1, 1, 12),
  torus: new THREE.TorusGeometry(1, 0.12, 6, 16),
};
function mat4(x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
  m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
  return m;
}
class StaticBatch {
  constructor() { this.map = new Map(); }
  add(geom, mat, matrix, uvScale) {
    let g;
    if (geom.index) g = geom.toNonIndexed(); else g = geom.clone();
    // 只保留 position / normal / uv
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    if (matrix) g.applyMatrix4(matrix);
    if (uvScale) {
      const uv = g.attributes.uv;
      const su = uvScale[0], sv = uvScale[1];
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    }
    g.morphAttributes = {};
    const wx = matrix ? matrix.elements[12] : 0;
    const wz = matrix ? matrix.elements[14] : 0;
    const sx = clamp(Math.floor((wx + MAP_HALF) / 37.5), 0, 3);
    const sz = clamp(Math.floor((wz + MAP_HALF) / 37.5), 0, 3);
    const key = mat.uuid + '_' + sx + '_' + sz;
    let bucket = this.map.get(key);
    if (!bucket) { bucket = { mat, list: [] }; this.map.set(key, bucket); }
    bucket.list.push(g);
  }
  finalize(parent) {
    let count = 0;
    for (const bucket of this.map.values()) {
      const list = bucket.list;
      let merged;
      try {
        merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
      } catch (e) { merged = null; }
      if (!merged) { console.warn('几何合并失败', bucket.mat.name); continue; }
      const mesh = new THREE.Mesh(merged, bucket.mat);
      const noShadow = !!bucket.mat.userData.noShadow;
      mesh.castShadow = !noShadow;
      mesh.receiveShadow = !noShadow;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      parent.add(mesh);
      count++;
    }
    this.map.clear();
    return count;
  }
}
// 静态几何添加辅助
function tile(mat) { return mat.userData.tile ?? 0.3; }
function addBox(mat, x, y, z, w, h, d, opts = {}) {
  const m = mat4(x, y, z, w, h, d, opts.rx || 0, opts.ry || 0, opts.rz || 0);
  const t = tile(mat);
  const u = opts.uv || [Math.max(w, d) * t, Math.max(h, Math.max(w, d) * 0.6) * t];
  SB.add(UNIT.box, mat, m, u);
}
function addCyl(mat, x, y, z, rTop, rBot, h, seg = 10, opts = {}) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, !!opts.open);
  const m = mat4(x, y, z, 1, 1, 1, opts.rx || 0, opts.ry || 0, opts.rz || 0);
  const t = tile(mat);
  const u = opts.uv || [Math.max(rTop, rBot) * 2 * PI * t, h * t];
  SB.add(g, mat, m, u);
}
function addPlane(mat, x, y, z, w, h, opts = {}) {
  const m = mat4(x, y, z, w, h, 1, opts.rx || 0, opts.ry || 0, opts.rz || 0);
  const t = tile(mat);
  const u = opts.uv || [w * t, h * t];
  SB.add(UNIT.plane, mat, m, u);
}
function addSphere(mat, x, y, z, r, opts = {}) {
  const m = mat4(x, y, z, r * (opts.sx || 1), r * (opts.sy || 1), r * (opts.sz || 1), opts.rx || 0, opts.ry || 0, opts.rz || 0);
  SB.add(UNIT.sphere, mat, m, opts.uv || [r * 4, r * 4]);
}
function addCone(mat, x, y, z, r, h, opts = {}) {
  const m = mat4(x, y, z, r, h, r, opts.rx || 0, opts.ry || 0, opts.rz || 0);
  SB.add(UNIT.cone, mat, m, opts.uv || [r * 4, h * 2]);
}
function addTorus(mat, x, y, z, R, tube, opts = {}) {
  const g = new THREE.TorusGeometry(R, tube, 6, 16);
  const m = mat4(x, y, z, 1, 1, 1, opts.rx || 0, opts.ry || 0, opts.rz || 0);
  SB.add(g, mat, m, opts.uv || [R * 4, R * 4]);
}

