// 场景搭建辅助：建筑朝向基向量、墙面定位、旋转碰撞盒、局部坐标转世界坐标
import { PI } from '../core/utils.js';
import { addCollider } from './collision.js';

export { faceBasis, wallPos, addRotCollider, local2World };

function faceBasis(face) {
  if (face === 0) return { nx: 0, nz: 1, tx: 1, tz: 0, ry: 0 };
  if (face === 1) return { nx: 0, nz: -1, tx: -1, tz: 0, ry: PI };
  if (face === 2) return { nx: 1, nz: 0, tx: 0, tz: -1, ry: PI / 2 };
  return { nx: -1, nz: 0, tx: 0, tz: 1, ry: -PI / 2 };
}
function wallPos(bx, bz, face, w, d, u, off) {
  const fb = faceBasis(face);
  const half = face < 2 ? d / 2 : w / 2;
  return { x: bx + fb.nx * (half + off) + fb.tx * u, z: bz + fb.nz * (half + off) + fb.tz * u, ry: fb.ry };
}
// 旋转后的近似 AABB 碰撞盒
function addRotCollider(cx, cz, w, d, h, mat, ry, opts = {}) {
  const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry));
  const ew = w * c + d * s, ed = w * s + d * c;
  return addCollider(cx, cz, ew, ed, h, mat, opts);
}
function local2World(x, z, ry, lx, lz) {
  return { x: x + lx * Math.cos(ry) + lz * Math.sin(ry), z: z - lx * Math.sin(ry) + lz * Math.cos(ry) };
}
