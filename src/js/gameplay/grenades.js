// 手雷：抛物线投掷、与场景碰撞反弹、滚动减速、引信倒计时、爆炸触发
import * as THREE from 'three';
import { clamp, rand } from '../core/utils.js';
import { GRAVITY, GRENADE_FUSE, MAP_HALF } from '../core/config.js';
import { scene, camera } from '../core/state.js';
import { colliders } from '../world/collision.js';
import { PS_SMOKE } from '../fx/particles.js';
import { audio } from '../audio/audio.js';
import { player, dead } from './player.js';
import { explode } from './explosion.js';
import { updateWeaponHUD } from '../ui/hud.js';

export { grenades, spawnGrenade, spawnPlayerGrenade, throwEnemyGrenade, updateGrenades };

/* ---------------- 手雷 ---------------- */
const grenades = [];
const _gv1 = new THREE.Vector3(), _gv2 = new THREE.Vector3();
let _grenadeMat = null, _grenadeLeverMat = null;
function spawnGrenade(owner, x, y, z, vx, vy, vz, fuse) {
  if (!_grenadeMat) {
    _grenadeMat = new THREE.MeshStandardMaterial({ color: 0x3a4434, roughness: 0.55, metalness: 0.5 });
    _grenadeLeverMat = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, roughness: 0.4, metalness: 0.75 });
  }
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), _grenadeMat);
  body.scale.set(1, 1.25, 1); body.castShadow = true; g.add(body);
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.02), _grenadeLeverMat);
  lever.position.set(0.045, 0.05, 0); g.add(lever);
  g.position.set(x, y, z);
  scene.add(g);
  const gr = {
    owner, mesh: g,
    pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(vx, vy, vz),
    fuse, active: true, exploded: false, trailT: 0,
    spinAxis: new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(),
    spinRate: rand(6, 14),
  };
  grenades.push(gr);
  return gr;
}
function spawnPlayerGrenade() {
  if (player.grenades <= 0 || dead) return;
  player.grenades--;
  const camPos = camera.position;
  camera.getWorldDirection(_gv1);
  _gv2.setFromMatrixColumn(camera.matrixWorld, 0);
  const sx = camPos.x + _gv1.x * 0.55 + _gv2.x * 0.22;
  const sy = camPos.y + _gv1.y * 0.55 - 0.1;
  const sz = camPos.z + _gv1.z * 0.55 + _gv2.z * 0.22;
  const speed = 16.5;
  spawnGrenade('player', sx, sy, sz,
    _gv1.x * speed + player.vel.x * 0.5,
    _gv1.y * speed + 3.2 + player.vel.y * 0.3,
    _gv1.z * speed + player.vel.z * 0.5,
    GRENADE_FUSE);
  audio.sfxPin();
  updateWeaponHUD();
}
function throwEnemyGrenade(e, px, pz) {
  const sx = e.pos.x, sy = 1.55 * e.cfg.scale, sz = e.pos.z;
  const dx0 = px - sx, dz0 = pz - sz;
  const d = Math.hypot(dx0, dz0) || 1;
  let t = clamp(d / 11.5, 0.75, 1.7) + rand(-0.1, 0.15);
  t = Math.min(t, GRENADE_FUSE - 0.6);
  const tx = px + player.vel.x * t * 0.55, tz = pz + player.vel.z * t * 0.55;
  const ddx = tx - sx, ddz = tz - sz;
  const vx = ddx / t, vz = ddz / t;
  const vy = (0.12 - sy + 0.5 * GRAVITY * t * t) / t;
  spawnGrenade('enemy', sx + (dx0 / d) * 0.5, sy, sz + (dz0 / d) * 0.5,
    vx + rand(-0.6, 0.6), vy, vz + rand(-0.6, 0.6), 2.6);
  audio.sfxPin();
}
function updateGrenades(dt) {
  for (let i = grenades.length - 1; i >= 0; i--) {
    const g = grenades[i];
    if (!g.active) {
      scene.remove(g.mesh);
      grenades.splice(i, 1);
      continue;
    }
    g.fuse -= dt;
    // 物理：重力 + 移动
    g.vel.y -= GRAVITY * dt;
    g.pos.addScaledVector(g.vel, dt);
    // 地面碰撞
    if (g.pos.y < 0.075) {
      g.pos.y = 0.075;
      if (g.vel.y < -1.3) {
        const impact = -g.vel.y;
        g.vel.y = impact * 0.38;
        g.vel.x *= 0.7; g.vel.z *= 0.7;
        audio.sfxBounce(g.pos.x, g.pos.y, g.pos.z, clamp(impact * 0.06, 0.15, 0.55));
        g.spinRate *= 0.7;
      } else {
        g.vel.y = 0;
        const fr = Math.exp(-3.2 * dt);
        g.vel.x *= fr; g.vel.z *= fr;
        g.spinRate *= Math.exp(-1.5 * dt);
      }
    }
    // 与静态碰撞盒（圆 vs AABB）
    const r = 0.09;
    for (let ci = 0; ci < colliders.length; ci++) {
      const c = colliders[ci];
      if (!c.solid) continue;
      if (g.pos.y > c.maxY + 0.05 || g.pos.y < c.minY - 0.05) continue;
      const nx = clamp(g.pos.x, c.minX, c.maxX), nz = clamp(g.pos.z, c.minZ, c.maxZ);
      const dx = g.pos.x - nx, dz = g.pos.z - nz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      let px, pz;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2); px = dx / d; pz = dz / d;
        const push = r - d; g.pos.x += px * push; g.pos.z += pz * push;
      } else {
        const pl = g.pos.x - c.minX, pr = c.maxX - g.pos.x, pb = g.pos.z - c.minZ, pf = c.maxZ - g.pos.z;
        const m = Math.min(pl, pr, pb, pf);
        if (m === pl) { px = -1; pz = 0; g.pos.x = c.minX - r; }
        else if (m === pr) { px = 1; pz = 0; g.pos.x = c.maxX + r; }
        else if (m === pb) { px = 0; pz = -1; g.pos.z = c.minZ - r; }
        else { px = 0; pz = 1; g.pos.z = c.maxZ + r; }
      }
      const vn = g.vel.x * px + g.vel.z * pz;
      if (vn < 0) {
        g.vel.x -= 1.42 * vn * px;
        g.vel.z -= 1.42 * vn * pz;
        if (vn < -1.2) audio.sfxBounce(g.pos.x, g.pos.y, g.pos.z, clamp(-vn * 0.05, 0.12, 0.4));
      }
    }
    g.pos.x = clamp(g.pos.x, -MAP_HALF + 1.5, MAP_HALF - 1.5);
    g.pos.z = clamp(g.pos.z, -MAP_HALF + 1.5, MAP_HALF - 1.5);
    // 视觉
    g.mesh.position.copy(g.pos);
    g.mesh.rotateOnWorldAxis(g.spinAxis, g.spinRate * dt);
    // 烟雾拖尾
    g.trailT -= dt;
    if (g.trailT <= 0 && g.fuse > 0.05) {
      g.trailT = 0.05;
      PS_SMOKE.spawn(g.pos.x, g.pos.y, g.pos.z, rand(-0.2, 0.2), rand(0.1, 0.5), rand(-0.2, 0.2), {
        life: 0.5, size0: 0.07, size1: 0.28, color0: [0.55, 0.55, 0.55], color1: [0.4, 0.4, 0.4], alpha0: 0.25, alpha1: 0, drag: 1.5, wind: 0.4,
      });
    }
    // 引爆
    if (g.fuse <= 0) {
      g.active = false; g.exploded = true;
      const ex = g.pos.x, ey = Math.max(0.25, g.pos.y), ez = g.pos.z;
      scene.remove(g.mesh);
      explode(ex, ey, ez, {
        radius: g.owner === 'player' ? 7.5 : 7.0,
        damage: g.owner === 'player' ? 150 : 120,
        owner: g.owner,
      });
    }
  }
}
