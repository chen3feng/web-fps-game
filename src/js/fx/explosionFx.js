// 爆炸视觉特效：火球、冲击波、火花、燃烧碎片、扬尘环、黑烟柱、焦痕、瞬时强光
import { PI, rand } from '../core/utils.js';
import { PS_ADD, PS_SMOKE } from './particles.js';
import { spawnShockRing } from './shockRings.js';
import { spawnScorch } from './decals.js';
import { explosionLights } from '../render/lights.js';

export { spawnExplosionFX };

// 爆炸视觉（火球 + 冲击波 + 火花 + 燃烧碎片 + 扬尘环 + 黑烟柱 + 焦痕 + 瞬时强光）
function spawnExplosionFX(x, y, z, radius = 7) {
  const R = radius;
  // 火球核心
  PS_ADD.spawn(x, y + 0.3, z, 0, 0.5, 0, { life: 0.16, size0: R * 0.75, size1: R * 0.35, color0: [2.2, 1.7, 0.9], color1: [1.4, 0.6, 0.15], alpha0: 0.95, alpha1: 0, rot: rand(0, 6) });
  for (let i = 0; i < 24; i++) {
    const a = rand(0, PI * 2), el = rand(-0.2, 1.2), sp = rand(1.5, 6.5);
    PS_ADD.spawn(x + Math.cos(a) * rand(0, 0.7), y + rand(0.2, 1.0), z + Math.sin(a) * rand(0, 0.7),
      Math.cos(a) * Math.cos(el) * sp, Math.sin(el) * sp + 1.5, Math.sin(a) * Math.cos(el) * sp, {
        life: rand(0.3, 0.7), size0: rand(0.9, 2.0) * (R / 7), size1: rand(0.2, 0.5),
        color0: [2.2, 1.15, 0.35], color1: [0.7, 0.12, 0.02], alpha0: 0.85, alpha1: 0, drag: 2.0, gravity: -1.5,
        rot: rand(0, 6), rotVel: rand(-2, 2),
      });
  }
  // 火花
  for (let i = 0; i < 36; i++) {
    const a = rand(0, PI * 2), el = rand(-0.1, 1.35), sp = rand(6, 17);
    PS_ADD.spawn(x, y + 0.4, z, Math.cos(a) * Math.cos(el) * sp, Math.sin(el) * sp, Math.sin(a) * Math.cos(el) * sp, {
      life: rand(0.45, 1.1), size0: rand(0.07, 0.14), size1: 0.02,
      color0: [2.5, 1.8, 0.8], color1: [1.1, 0.28, 0.04], alpha0: 1, alpha1: 0, gravity: 15, bounce: true, drag: 0.35,
    });
  }
  // 燃烧碎片（带拖尾）
  for (let i = 0; i < 9; i++) {
    const a = rand(0, PI * 2), sp = rand(3, 8.5);
    PS_ADD.spawn(x, y + 0.5, z, Math.cos(a) * sp, rand(3, 7), Math.sin(a) * sp, {
      life: rand(1.3, 2.2), size0: rand(0.22, 0.36), size1: 0.1,
      color0: [2.1, 0.95, 0.25], color1: [0.7, 0.12, 0.02], alpha0: 1, alpha1: 0.4,
      gravity: 13, bounce: true, floor: 0.06, drag: 0.15, trail: 'fire',
    });
  }
  // 扬尘环
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * PI * 2 + rand(-0.1, 0.1), sp = rand(5.5, 10);
    PS_SMOKE.spawn(x + Math.cos(a) * 0.6, 0.28, z + Math.sin(a) * 0.6, Math.cos(a) * sp, rand(0.3, 1.0), Math.sin(a) * sp, {
      life: rand(1.0, 1.7), size0: rand(0.5, 0.8), size1: rand(1.3, 2.0),
      color0: [0.46, 0.41, 0.34], color1: [0.5, 0.47, 0.42], alpha0: 0.42, alpha1: 0, drag: 2.6, wind: 0.4,
    });
  }
  // 浓黑烟柱（持续数秒）
  for (let i = 0; i < 26; i++) {
    const delay = i < 8 ? rand(0, 0.25) : rand(0.2, 1.8);
    PS_SMOKE.spawn(x + rand(-0.7, 0.7), y + rand(0.3, 1.4), z + rand(-0.7, 0.7),
      rand(-1.2, 1.2), rand(1.8, 4.8), rand(-1.2, 1.2), {
        life: rand(2.6, 5.0), delay, size0: rand(1.0, 1.8), size1: rand(3.8, 6.5),
        color0: [0.09, 0.085, 0.08], color1: [0.26, 0.25, 0.24], alpha0: 0.62, alpha1: 0, drag: 0.9, wind: 1.1, gravity: -0.4,
        rot: rand(0, 6), rotVel: rand(-0.5, 0.5),
      });
  }
  // 冲击波环（贴近爆心、短促，避免大范围叠加过曝）
  spawnShockRing(x, Math.max(0.25, y), z, R * 0.95, 0.3, [1.15, 0.7, 0.32], 0.42);
  spawnShockRing(x, Math.max(0.3, y + 0.1), z, R * 0.6, 0.2, [1.1, 0.85, 0.5], 0.3);
  // 地面焦痕
  if (y < 3.0) spawnScorch(x, z, R * 1.75);
  // 瞬时强点光源（短促）
  if (explosionLights.length) {
    const L = explosionLights[_explosionLightCursor++ % explosionLights.length];
    L.position.set(x, Math.max(1.2, y + 0.8), z);
    L.intensity = 120 * (R / 7);
    L.userData.timer = 0.22;
    L.userData.maxIntensity = L.intensity;
  }
}
let _explosionLightCursor = 0;
