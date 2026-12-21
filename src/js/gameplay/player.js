// 玩家：输入移动、跳跃重力、碰撞、生命恢复、受伤与死亡重生、相机（摇晃/摆动/死亡镜头）
import * as THREE from 'three';
import { clamp, clamp01, lerp, damp, rand } from '../core/utils.js';
import { EYE_HEIGHT, PLAYER_RADIUS, GRAVITY } from '../core/config.js';
import { camera, gameTime } from '../core/state.js';
import { keys, mouse, touchMove, padMove, pad } from '../core/inputState.js';
import { resolveCircle, circleFree } from '../world/collision.js';
import { audio } from '../audio/audio.js';
import { adsT, reloading, throwT, switching, landDip, applyLandingImpact, resetWeaponState } from '../weapons/weaponSystem.js';
import { enemies } from '../ai/enemy.js';
import { spawnPoints } from './gameData.js';
import { onPlayerDeath, hideDeathOverlay, addDamageIndicator } from '../ui/hud.js';

export {
  dead, lastFireTime, playerForward, player, camShake, setDead, setLastFireTime,
  addCameraShake, damagePlayer, playerDie, respawnPlayer, updatePlayer, updateCamera,
};

let dead = false;
let lastFireTime = -100;
const playerForward = { x: 0, z: -1 };

const player = {
  pos: new THREE.Vector3(8, 0, 16),
  vel: new THREE.Vector3(),
  yaw: 0, pitch: 0,
  health: 100, maxHealth: 100,
  grenades: 3, maxGrenades: 4,
  grounded: true, sprinting: false, jumpLatch: false,
  invuln: 0, lastDamageTime: -100, dead: false,
  deathT: 0, deathRoll: 0.45, respawnT: 0,
  hurtFlash: 0, bobT: 0, stepPhase: 0, hbT: 0,
  killStreak: 0, streak3: false, streak5: false, streak7: false, streak10: false,
};
const camShake = { t: 0, dur: 0.01, amp: 0 };
function addCameraShake(amp, dur) {
  const cur = camShake.dur > 0 ? camShake.amp * clamp01(camShake.t / camShake.dur) : 0;
  if (amp >= cur) { camShake.amp = amp; camShake.dur = dur; camShake.t = dur; }
}


/* ---------------- 玩家伤害与死亡 ---------------- */
function damagePlayer(amount, srcX, srcZ, kind) {
  if (dead || player.invuln > 0 || amount <= 0) return;
  player.health -= amount;
  player.lastDamageTime = gameTime;
  player.hurtFlash = Math.min(1, (player.hurtFlash || 0) + 0.5 + amount * 0.01);
  audio.sfxHurt();
  addCameraShake(clamp(amount * 0.0022, 0.004, 0.03), 0.18);
  addDamageIndicator(srcX, srcZ, amount);
  if (player.health <= 0) {
    player.health = 0;
    playerDie();
  }
}
function playerDie() {
  if (dead) return;
  dead = true; player.dead = true;
  player.deathT = 0; player.respawnT = 4.0;
  player.deathRoll = (Math.random() < 0.5 ? -1 : 1) * rand(0.4, 0.7);
  mouse.left = false; mouse.right = false;
  addCameraShake(0.05, 0.4);
  onPlayerDeath();
}
function respawnPlayer() {
  let best = spawnPoints[0], bestScore = -1;
  for (const sp of spawnPoints) {
    if (!circleFree(sp.x, sp.z, PLAYER_RADIUS + 0.15)) continue;
    let minD = 999;
    for (const e of enemies) {
      if (e.dead || e.removing) continue;
      const d = Math.hypot(e.pos.x - sp.x, e.pos.z - sp.z);
      if (d < minD) minD = d;
    }
    const score = Math.min(minD, 60) + rand(0, 4);
    if (score > bestScore) { bestScore = score; best = sp; }
  }
  player.pos.set(best.x, 0, best.z);
  player.vel.set(0, 0, 0);
  player.yaw = Math.atan2(best.x, best.z); // 面向地图中心
  player.pitch = 0;
  player.health = player.maxHealth;
  player.invuln = 3.0;
  player.grounded = true;
  player.lastDamageTime = gameTime;
  player.grenades = Math.max(player.grenades, 2);
  player.killStreak = 0;
  player.streak3 = player.streak5 = player.streak7 = player.streak10 = false;
  player.hurtFlash = 0; player.hbT = 0; player.stepPhase = 0;
  dead = false; player.dead = false; player.deathT = 0; player.respawnT = 0;
  resetWeaponState();
  hideDeathOverlay();
  // 清掉敌人对玩家的即时锁定，给玩家一点喘息
  for (const e of enemies) {
    if (e.dead || e.removing) continue;
    if (e.state === 'engage') { e.state = 'search'; e.stateT = 0; e.searchLookT = 0; e.burstLeft = 0; e.lastKnown.set(best.x, 0, best.z); e.path = []; e.repathT = 0; }
  }
}

/* ---------------- 玩家每帧更新 ---------------- */
function updatePlayer(dt) {
  if (dead) {
    player.deathT += dt;
    player.respawnT -= dt;
    if (player.respawnT <= 0) respawnPlayer();
    return;
  }
  player.invuln = Math.max(0, player.invuln - dt);
  // 键盘为 -1/0/1，触屏虚拟摇杆与手柄左摇杆为 -1..1 的模拟量，叠加后限制在 [-1, 1]
  const fwdIn = clamp((keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0) + touchMove.y + padMove.y, -1, 1);
  const strafeIn = clamp((keys['KeyD'] ? 1 : 0) - (keys['KeyA'] ? 1 : 0) + touchMove.x + padMove.x, -1, 1);
  const shift = !!(keys['ShiftLeft'] || keys['ShiftRight'] || touchMove.sprint || padMove.sprint);
  const wantSprint = shift && fwdIn > 0 && !mouse.right && !mouse.left && !pad.ads && !pad.fire && adsT < 0.2 && !reloading && throwT <= 0 && !switching;
  player.sprinting = wantSprint && player.grounded;
  const fwdX = -Math.sin(player.yaw), fwdZ = -Math.cos(player.yaw);
  const rightX = Math.cos(player.yaw), rightZ = -Math.sin(player.yaw);
  let mx = fwdX * fwdIn + rightX * strafeIn;
  let mz = fwdZ * fwdIn + rightZ * strafeIn;
  const ml = Math.hypot(mx, mz);
  const moveMag = Math.min(1, ml); // 摇杆推得越轻移速越慢；键盘满量输入时始终为 1
  if (ml > 0.01) { mx /= ml; mz /= ml; }
  let speed = (player.sprinting ? 7.4 : 4.6) * moveMag;
  if (adsT > 0.3) speed *= lerp(1, 0.62, adsT);
  if (reloading) speed *= 0.85;
  player.vel.x = damp(player.vel.x, mx * speed, player.grounded ? 13 : 2.6, dt);
  player.vel.z = damp(player.vel.z, mz * speed, player.grounded ? 13 : 2.6, dt);
  // 跳跃（空格或手柄 A）
  const jumpHeld = !!(keys['Space'] || pad.jump);
  if (jumpHeld && player.grounded && !player.jumpLatch) {
    player.vel.y = 7.6; player.grounded = false; player.jumpLatch = true;
    audio.sfxJump();
  }
  if (!jumpHeld) player.jumpLatch = false;
  // 重力
  if (!player.grounded || player.vel.y > 0) {
    player.vel.y -= GRAVITY * dt;
    player.pos.y += player.vel.y * dt;
    if (player.pos.y <= 0) {
      const impact = -player.vel.y;
      player.pos.y = 0; player.vel.y = 0;
      if (!player.grounded) {
        player.grounded = true;
        applyLandingImpact(impact);
        audio.sfxLand(clamp(impact / 9, 0.3, 1));
        addCameraShake(clamp(impact * 0.002, 0, 0.02), 0.12);
      }
    }
  }
  // 水平移动
  player.pos.x += player.vel.x * dt;
  player.pos.z += player.vel.z * dt;
  // 与敌人保持距离
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.dead) continue;
    const dx = player.pos.x - e.pos.x, dz = player.pos.z - e.pos.z;
    const d = Math.hypot(dx, dz);
    const minD = 0.84;
    if (d < minD && d > 0.001) {
      player.pos.x += (dx / d) * (minD - d);
      player.pos.z += (dz / d) * (minD - d);
    }
  }
  resolveCircle(player.pos, PLAYER_RADIUS);
  // 脚步声
  const hSpeed = Math.hypot(player.vel.x, player.vel.z);
  if (player.grounded && hSpeed > 1.2) {
    player.stepPhase += dt * hSpeed * (player.sprinting ? 0.3 : 0.38);
    if (player.stepPhase > 1) {
      player.stepPhase = 0;
      audio.sfxFootstep(player.sprinting, player.sprinting ? 1 : 0.7);
    }
  } else player.stepPhase = Math.min(player.stepPhase, 0.85);
  // 脱战回血
  if (gameTime - player.lastDamageTime > 5 && player.health < player.maxHealth) {
    player.health = Math.min(player.maxHealth, player.health + 9 * dt);
  }
  // 低血量心跳
  if (player.health < 35 && player.health > 0) {
    player.hbT -= dt;
    if (player.hbT <= 0) { player.hbT = 1.15; audio.sfxHeartbeat(); }
  } else player.hbT = 0;
}

/* ---------------- 相机（摇晃 / 摆动 / 死亡镜头） ---------------- */
const _camFwd = new THREE.Vector3();
function updateCamera(dt) {
  const cam = camera;
  if (dead) {
    const k = clamp01(player.deathT / 1.1);
    const e = 1 - Math.pow(1 - k, 3);
    cam.position.set(player.pos.x, lerp(player.pos.y + EYE_HEIGHT, player.pos.y + 0.42, e), player.pos.z);
    cam.rotation.order = 'YXZ';
    cam.rotation.set(lerp(player.pitch, -0.16, e), player.yaw, lerp(0, player.deathRoll || 0.45, e));
    cam.updateMatrixWorld(true);
    return;
  }
  const speed = Math.hypot(player.vel.x, player.vel.z);
  const moveK = clamp(speed / 5.0, 0, 1.3) * (player.grounded ? 1 : 0.2);
  player.bobT += dt * (player.sprinting ? 11.5 : 8.2) * (speed > 0.5 ? 1 : 0);
  const bobY = Math.sin(player.bobT * 2) * 0.022 * moveK;
  const bobX = Math.cos(player.bobT) * 0.018 * moveK;
  const dip = landDip * 1.3;
  const rightX = Math.cos(player.yaw), rightZ = -Math.sin(player.yaw);
  let sx = 0, sy = 0, sr = 0;
  if (camShake.t > 0) {
    camShake.t -= dt;
    const k = clamp01(camShake.t / camShake.dur);
    const s = camShake.amp * k * k;
    const t = gameTime * 1000;
    sx = (Math.sin(t * 0.13 + 1.3) * 0.6 + Math.sin(t * 0.31) * 0.4) * s;
    sy = (Math.sin(t * 0.17) * 0.6 + Math.sin(t * 0.41 + 2.1) * 0.4) * s;
    sr = Math.sin(t * 0.23) * s * 0.8;
  }
  cam.position.set(
    player.pos.x + rightX * (bobX + sx * 0.3),
    player.pos.y + EYE_HEIGHT + bobY + dip + sy * 0.25,
    player.pos.z + rightZ * (bobX + sx * 0.3)
  );
  cam.rotation.order = 'YXZ';
  cam.rotation.set(player.pitch + sy, player.yaw + sx, bobX * 0.6 + sr);
  cam.updateMatrixWorld(true);
  camera.getWorldDirection(_camFwd);
  playerForward.x = _camFwd.x; playerForward.z = _camFwd.z;
  const fl = Math.hypot(playerForward.x, playerForward.z) || 1;
  playerForward.x /= fl; playerForward.z /= fl;
  player.hurtFlash = damp(player.hurtFlash || 0, 0, 4, dt);
}


function setDead(v) { dead = v; }
function setLastFireTime(v) { lastFireTime = v; }
