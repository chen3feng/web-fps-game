// 枪口特效与命中特效：枪口火光/烟、按材质区分的弹着效果、血雾
import { PI, rand } from '../core/utils.js';
import { PS_ADD, PS_SMOKE } from './particles.js';
import { spawnBulletHole } from './decals.js';
import { audio } from '../audio/audio.js';

export { spawnMuzzleFlash, spawnMuzzleSmoke, spawnImpactEffects, spawnBlood };

/* ---------------- 特效生成函数 ---------------- */
function spawnMuzzleFlash(pos, dir, scale = 1) {
  PS_ADD.spawn(pos.x, pos.y, pos.z, dir.x * 2, dir.y * 2, dir.z * 2, {
    life: 0.055, size0: 0.75 * scale, size1: 0.3 * scale,
    color0: [2.3, 1.6, 0.65], color1: [1.5, 0.55, 0.12], alpha0: 1, alpha1: 0, rot: rand(0, PI * 2), drag: 2,
  });
  PS_ADD.spawn(pos.x + dir.x * 0.12, pos.y + dir.y * 0.12, pos.z + dir.z * 0.12, dir.x * 4, dir.y * 4, dir.z * 4, {
    life: 0.04, size0: 0.32 * scale, size1: 0.12 * scale,
    color0: [2.4, 1.9, 1.0], color1: [1.5, 0.7, 0.2], alpha0: 0.9, alpha1: 0, rot: rand(0, PI * 2), drag: 3,
  });
}
function spawnMuzzleSmoke(x, y, z, dx, dy, dz) {
  for (let i = 0; i < 2; i++) {
    PS_SMOKE.spawn(x, y, z, dx * rand(1, 2.2) + rand(-0.3, 0.3), dy * rand(1, 2) + rand(0.2, 0.6), dz * rand(1, 2.2) + rand(-0.3, 0.3), {
      life: rand(0.5, 0.9), size0: 0.15, size1: rand(0.5, 0.85),
      color0: [0.62, 0.6, 0.57], color1: [0.45, 0.44, 0.42], alpha0: 0.22, alpha1: 0, wind: 0.8, drag: 2.2,
    });
  }
}
// 命中不同材质的特效
function spawnImpactEffects(x, y, z, nx, ny, nz, mat, dirX = 0, dirY = 0, dirZ = 0) {
  if (mat === 'metal') {
    // 火花线 + 闪光 + 跳弹
    for (let i = 0; i < 9; i++) {
      const sp = rand(3, 9);
      PS_ADD.spawn(x, y, z, nx * sp + rand(-2.5, 2.5), ny * sp + rand(0.5, 3.5), nz * sp + rand(-2.5, 2.5), {
        life: rand(0.25, 0.55), size0: rand(0.09, 0.16), size1: 0.02,
        color0: [2.6, 1.9, 0.9], color1: [1.2, 0.35, 0.05], alpha0: 1, alpha1: 0, gravity: 14, bounce: true, drag: 0.4,
      });
    }
    PS_ADD.spawn(x + nx * 0.05, y + ny * 0.05, z + nz * 0.05, 0, 0, 0, {
      life: 0.07, size0: 0.65, size1: 0.3, color0: [2.2, 1.7, 0.9], color1: [1.2, 0.5, 0.1], alpha0: 0.9, alpha1: 0, rot: rand(0, 6),
    });
    PS_SMOKE.spawn(x, y, z, nx * 0.8, 0.6, nz * 0.8, {
      life: 0.7, size0: 0.18, size1: 0.65, color0: [0.45, 0.44, 0.43], color1: [0.35, 0.35, 0.35], alpha0: 0.25, alpha1: 0, wind: 0.5,
    });
    spawnBulletHole(x, y, z, nx, ny, nz, 0.16);
    audio.ricochet(x, y, z);
  } else if (mat === 'wood') {
    for (let i = 0; i < 7; i++) {
      PS_SMOKE.spawn(x, y, z, nx * rand(1, 3) + rand(-1.5, 1.5), rand(0.5, 2.5), nz * rand(1, 3) + rand(-1.5, 1.5), {
        life: rand(0.45, 0.85), size0: rand(0.08, 0.15), size1: 0.04,
        color0: [0.5, 0.34, 0.18], color1: [0.32, 0.22, 0.12], alpha0: 0.95, alpha1: 0.4, gravity: 12, bounce: true, drag: 0.5,
      });
    }
    PS_SMOKE.spawn(x, y, z, nx * 0.6, 0.4, nz * 0.6, {
      life: 0.9, size0: 0.2, size1: 0.75, color0: [0.55, 0.45, 0.32], color1: [0.42, 0.38, 0.32], alpha0: 0.3, alpha1: 0, wind: 0.5,
    });
    spawnBulletHole(x, y, z, nx, ny, nz, 0.2);
  } else if (mat === 'dirt' || mat === 'rubber') {
    for (let i = 0; i < 8; i++) {
      PS_SMOKE.spawn(x, y + 0.05, z, nx * rand(1, 2.5) + rand(-1.6, 1.6), rand(1, 3.2), nz * rand(1, 2.5) + rand(-1.6, 1.6), {
        life: rand(0.45, 0.9), size0: rand(0.14, 0.26), size1: rand(0.4, 0.7),
        color0: [0.4, 0.34, 0.25], color1: [0.46, 0.42, 0.36], alpha0: 0.55, alpha1: 0, gravity: 8, drag: 1.2, bounce: i < 3,
      });
    }
    if (mat === 'dirt') {
      PS_SMOKE.spawn(x, y + 0.06, z, nx * 0.8, 0.7, nz * 0.8, {
        life: 1.1, size0: 0.3, size1: 1.0, color0: [0.42, 0.36, 0.27], color1: [0.45, 0.42, 0.37], alpha0: 0.35, alpha1: 0, wind: 0.6,
      });
    }
  } else {
    // 混凝土 / 砖墙
    for (let i = 0; i < 6; i++) {
      PS_SMOKE.spawn(x, y, z, nx * rand(1.2, 3.2) + rand(-1.6, 1.6), rand(0.6, 2.8), nz * rand(1.2, 3.2) + rand(-1.6, 1.6), {
        life: rand(0.4, 0.8), size0: rand(0.08, 0.14), size1: 0.04,
        color0: [0.55, 0.52, 0.48], color1: [0.42, 0.4, 0.37], alpha0: 0.95, alpha1: 0.5, gravity: 13, bounce: true, drag: 0.5,
      });
    }
    for (let i = 0; i < 4; i++) {
      PS_SMOKE.spawn(x, y, z, nx * rand(0.8, 2.2) + rand(-0.8, 0.8), rand(0.4, 1.4), nz * rand(0.8, 2.2) + rand(-0.8, 0.8), {
        life: rand(0.8, 1.4), size0: 0.25, size1: rand(0.7, 1.1),
        color0: [0.56, 0.53, 0.49], color1: [0.5, 0.48, 0.45], alpha0: 0.38, alpha1: 0, wind: 0.6, drag: 1.6,
      });
    }
    PS_ADD.spawn(x + nx * 0.04, y + ny * 0.04, z + nz * 0.04, 0, 0, 0, {
      life: 0.05, size0: 0.35, size1: 0.15, color0: [1.6, 1.2, 0.7], color1: [1.0, 0.4, 0.1], alpha0: 0.7, alpha1: 0,
    });
    spawnBulletHole(x, y, z, nx, ny, nz, 0.22);
  }
}
function spawnBlood(x, y, z, dx, dy, dz, amount = 8) {
  for (let i = 0; i < amount; i++) {
    PS_SMOKE.spawn(x, y, z, dx * rand(0.6, 2.2) + rand(-1.5, 1.5), rand(0.2, 2.0), dz * rand(0.6, 2.2) + rand(-1.5, 1.5), {
      life: rand(0.35, 0.75), size0: rand(0.12, 0.24), size1: rand(0.35, 0.6),
      color0: [0.42, 0.02, 0.02], color1: [0.22, 0.01, 0.01], alpha0: 0.75, alpha1: 0, gravity: 4, drag: 1.4, wind: 0.2,
    });
  }
  for (let i = 0; i < 4; i++) {
    PS_SMOKE.spawn(x, y, z, dx * rand(1, 3) + rand(-1.2, 1.2), rand(0.5, 2.2), dz * rand(1, 3) + rand(-1.2, 1.2), {
      life: rand(0.3, 0.6), size0: 0.07, size1: 0.04, color0: [0.35, 0.02, 0.02], color1: [0.2, 0.01, 0.01],
      alpha0: 0.95, alpha1: 0.4, gravity: 14, bounce: true, drag: 0.4,
    });
  }
}
