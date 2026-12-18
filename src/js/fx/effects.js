// 特效池初始化与每帧更新：粒子、曳光弹、弹壳、冲击波、持续火焰、烟囱、漂浮尘埃
import { PI, clamp, clamp01, lerp, rand } from '../core/utils.js';
import { camera } from '../core/state.js';
import { PS_ADD, PS_SMOKE, WIND, createParticleSystems } from './particles.js';
import { initDecals } from './decals.js';
import { tracers, initTracers } from './tracers.js';
import { shells, initShells } from './shells.js';
import { shockRings, initShockRings } from './shockRings.js';
import { fireSpots, smokeStacks } from '../world/worldState.js';
import { audio } from '../audio/audio.js';

export { initParticleSystems, updateEffects };

/* ---------------- 初始化所有粒子与特效池 ---------------- */
function initParticleSystems() {
  createParticleSystems();
  initDecals();
  initTracers();
  initShells();
  initShockRings();
  // 火源、烟囱累积器
  for (const f of fireSpots) { f.acc = 0; f.smokeAcc = 0; f.sparkAcc = 0; }
  for (const s of smokeStacks) { s.acc = 0; }
}

/* ---------------- 每帧更新特效 ---------------- */
let _dustAcc = 0;
function updateEffects(dt) {
  if (PS_ADD) PS_ADD.update(dt);
  if (PS_SMOKE) PS_SMOKE.update(dt);
  // 曳光弹
  for (const tr of tracers) {
    if (!tr.mesh.visible) continue;
    tr.life -= dt;
    if (tr.life <= 0) { tr.mesh.visible = false; continue; }
    tr.mesh.material.opacity = tr.baseOpacity * (tr.life / tr.maxLife);
  }
  // 弹壳
  for (const s of shells) {
    if (!s.active) continue;
    s.age += dt;
    s.vel.y -= 20 * dt;
    s.mesh.position.addScaledVector(s.vel, dt);
    if (s.mesh.position.y < 0.03) {
      s.mesh.position.y = 0.03;
      if (s.vel.y < -1.2) {
        audio.shellClink(s.mesh.position.x, s.mesh.position.y, s.mesh.position.z, clamp(-s.vel.y * 0.06, 0.08, 0.5));
        s.vel.y = -s.vel.y * 0.36;
        s.vel.x *= 0.62; s.vel.z *= 0.62;
        s.spin.multiplyScalar(0.6);
        s.bounces++;
      } else {
        s.vel.set(0, 0, 0); s.spin.multiplyScalar(0.8);
      }
    }
    s.mesh.rotation.x += s.spin.x * dt;
    s.mesh.rotation.y += s.spin.y * dt;
    s.mesh.rotation.z += s.spin.z * dt;
    if (s.age > s.life) { s.active = false; s.mesh.visible = false; }
  }
  // 冲击波环
  for (const r of shockRings) {
    if (!r.active) continue;
    r.t += dt;
    const k = clamp01(r.t / r.dur);
    const e = 1 - Math.pow(1 - k, 2.2);
    const sc = lerp(0.5, r.maxR, e);
    r.mesh.scale.set(sc, sc, 1);
    r.mesh.material.opacity = (1 - k) * r.baseOp;
    if (k >= 1) { r.active = false; r.mesh.visible = false; }
  }
  // 持续火焰
  for (const f of fireSpots) {
    const sc = f.scale;
    f.acc += dt * (16 + 8 * sc);
    while (f.acc >= 1) {
      f.acc -= 1;
      const ox = rand(-0.22, 0.22) * sc, oz = rand(-0.22, 0.22) * sc;
      PS_ADD.spawn(f.x + ox, f.y + rand(-0.15, 0.2), f.z + oz,
        rand(-0.4, 0.4) + WIND.x * 0.25, rand(1.4, 3.0) * (0.7 + 0.3 * sc), rand(-0.4, 0.4) + WIND.z * 0.25, {
          life: rand(0.4, 0.78), size0: rand(0.35, 0.62) * sc, size1: rand(0.08, 0.2) * sc,
          color0: [2.1, 1.05, 0.32], color1: [0.75, 0.13, 0.02], alpha0: 0.8, alpha1: 0,
          drag: 0.6, gravity: -1.2, rot: rand(0, 6), rotVel: rand(-1.5, 1.5),
        });
    }
    f.smokeAcc += dt * (4.5 + 2.5 * sc);
    while (f.smokeAcc >= 1) {
      f.smokeAcc -= 1;
      PS_SMOKE.spawn(f.x + rand(-0.2, 0.2) * sc, f.y + 0.5 * sc + rand(0, 0.4), f.z + rand(-0.2, 0.2) * sc,
        rand(-0.3, 0.3), rand(1.2, 2.4), rand(-0.3, 0.3), {
          life: rand(2.0, 3.6), size0: 0.35 * sc, size1: rand(1.6, 2.8) * sc,
          color0: [0.1, 0.09, 0.085], color1: [0.3, 0.29, 0.28], alpha0: 0.4, alpha1: 0, wind: 1.1, drag: 0.5,
          rot: rand(0, 6), rotVel: rand(-0.4, 0.4),
        });
    }
    f.sparkAcc += dt * (2.5 + 1.5 * sc);
    while (f.sparkAcc >= 1) {
      f.sparkAcc -= 1;
      PS_ADD.spawn(f.x + rand(-0.25, 0.25) * sc, f.y + rand(0.1, 0.5), f.z + rand(-0.25, 0.25) * sc,
        rand(-1.2, 1.2) + WIND.x * 0.3, rand(1.5, 4.0), rand(-1.2, 1.2) + WIND.z * 0.3, {
          life: rand(0.5, 1.1), size0: rand(0.05, 0.1), size1: 0.015,
          color0: [2.5, 1.7, 0.7], color1: [1.0, 0.25, 0.04], alpha0: 1, alpha1: 0, gravity: 3, bounce: true, wind: 0.8, drag: 0.3,
        });
    }
  }
  // 烟囱 / 远处烟柱
  for (const s of smokeStacks) {
    s.acc += dt / s.rate;
    while (s.acc >= 1) {
      s.acc -= 1;
      if (s.far) {
        PS_SMOKE.spawn(s.x + rand(-3, 3), s.y + rand(0, 4), s.z + rand(-3, 3), rand(-1, 1) + 2.0, rand(2.5, 4.5), rand(-1, 1) + 0.8, {
          life: rand(10, 16), size0: s.size * rand(0.5, 0.8), size1: s.size * rand(1.8, 2.6),
          color0: [0.08, 0.08, 0.085], color1: [0.24, 0.23, 0.22], alpha0: 0.5, alpha1: 0, wind: 1.6, drag: 0.08,
          rot: rand(0, 6), rotVel: rand(-0.15, 0.15),
        });
      } else {
        PS_SMOKE.spawn(s.x + rand(-0.35, 0.35), s.y + rand(-0.2, 0.3), s.z + rand(-0.35, 0.35),
          rand(-0.3, 0.3) + 0.6, rand(1.8, 2.8), rand(-0.3, 0.3) + 0.25, {
            life: rand(6, 9.5), size0: s.size * rand(0.55, 0.8), size1: s.size * rand(2.4, 3.4),
            color0: [0.14, 0.13, 0.12], color1: [0.34, 0.32, 0.3], alpha0: 0.52, alpha1: 0, wind: 1.35, drag: 0.12,
            rot: rand(0, 6), rotVel: rand(-0.3, 0.3), fadeIn: 0.4,
          });
      }
    }
  }
  // 空气中漂浮的尘埃（围绕玩家）
  if (camera) {
    _dustAcc += dt * 9;
    while (_dustAcc >= 1) {
      _dustAcc -= 1;
      const px = camera.position.x + rand(-9, 9);
      const py = clamp(camera.position.y + rand(-1.5, 2.5), 0.3, 5);
      const pz = camera.position.z + rand(-9, 9);
      PS_ADD.spawn(px, py, pz, rand(-0.1, 0.1) + WIND.x * 0.12, rand(-0.05, 0.08), rand(-0.1, 0.1) + WIND.z * 0.12, {
        life: rand(4, 7), size0: rand(0.025, 0.06), size1: rand(0.02, 0.045),
        color0: [0.85, 0.72, 0.5], color1: [0.7, 0.62, 0.48], alpha0: 0.22, alpha1: 0.0, fadeIn: 1.2, wind: 0.15,
      });
    }
  }
}
