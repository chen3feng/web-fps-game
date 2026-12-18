// 爆炸：范围伤害 + 遮挡衰减、油桶连锁殉爆与重生、延迟调用队列
import { clamp, clamp01, rand } from '../core/utils.js';
import { camera, gameTime, delayedCalls } from '../core/state.js';
import { segmentBlocked } from '../world/collision.js';
import { spawnExplosionFX } from '../fx/explosionFx.js';
import { PS_ADD } from '../fx/particles.js';
import { audio } from '../audio/audio.js';
import { player, dead, damagePlayer, addCameraShake } from './player.js';
import { enemies, notifyEnemiesNoise } from '../ai/enemy.js';
import { barrels } from '../world/worldState.js';
import { addScoreForKill } from './scoring.js';

export { explode, damageBarrel, respawnBarrel, updateDelayedCalls };

/* ---------------- 爆炸：范围伤害 + 遮挡衰减 + 油桶连锁 ---------------- */
function explode(x, y, z, opts = {}) {
  const radius = opts.radius ?? 7;
  const damage = opts.damage ?? 150;
  const owner = opts.owner || 'grenade';
  spawnExplosionFX(x, Math.max(0.4, y), z, radius);
  audio.sfxExplosion(x, y, z, clamp(radius / 7, 0.7, 1.4));
  const camD = Math.hypot(camera.position.x - x, camera.position.y - y, camera.position.z - z);
  const shakeAmp = clamp(1 - camD / (radius * 5.5), 0, 1) * 0.085;
  if (shakeAmp > 0.002) addCameraShake(shakeAmp, 0.5);
  notifyEnemiesNoise(x, y, z, 55);
  // 玩家
  if (!dead) {
    const pd = Math.hypot(player.pos.x - x, player.pos.y + 0.9 - y, player.pos.z - z);
    const maxD = radius * 1.35;
    if (pd < maxD) {
      let f = clamp01(1 - pd / maxD);
      f = f * f * 0.9 + f * 0.1;
      const blocked = pd > 1.6 && segmentBlocked(x, y + 0.5, z, player.pos.x, 1.2, player.pos.z);
      const mult = blocked ? 0.28 : 1;
      const selfMul = owner === 'player' ? 0.7 : 1;
      const dmg = damage * f * mult * selfMul;
      if (dmg > 1) {
        damagePlayer(dmg, x, z, 'explosion');
        const dx = player.pos.x - x, dz = player.pos.z - z;
        const dl = Math.hypot(dx, dz) || 1;
        player.vel.x += (dx / dl) * 6 * f;
        player.vel.z += (dz / dl) * 6 * f;
        if (player.grounded && f > 0.35) { player.vel.y += 2.6 * f; player.grounded = false; }
      }
    }
  }
  // 敌人
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.dead || e.removing) continue;
    const ed = Math.hypot(e.pos.x - x, e.pos.y + 1.0 - y, e.pos.z - z);
    const maxD = radius * 1.5;
    if (ed > maxD) continue;
    let f = clamp01(1 - ed / maxD);
    f = f * f * 0.9 + f * 0.1;
    const blocked = ed > 1.8 && segmentBlocked(x, y + 0.5, z, e.pos.x, 1.1, e.pos.z);
    const dmg = damage * f * (blocked ? 0.3 : 1);
    if (dmg < 1) continue;
    const dx = e.pos.x - x, dz = e.pos.z - z;
    const dl = Math.hypot(dx, dz) || 1;
    const killed = e.takeDamage(dmg, x, y, z, dx / dl, 0.3, dz / dl, false, 'explosion');
    if (killed) addScoreForKill(e, { head: false, explosive: true });
  }
  // 油桶连锁
  for (let i = 0; i < barrels.length; i++) {
    const b = barrels[i];
    if (!b.alive) continue;
    const bd = Math.hypot(b.x - x, 0.5 - y, b.z - z);
    if (bd < radius * 1.25) damageBarrel(b, 999, b.x, 0.5, b.z, 0, 1, 0);
  }
}
function damageBarrel(b, dmg, hx, hy, hz, dx, dy, dz) {
  if (!b || !b.alive || b.exploded) return;
  b.hp -= dmg;
  if (b.hp <= 0) {
    b.alive = false; b.exploded = true;
    b.collider.solid = false; b.collider.bullet = false; b.collider.occlude = false;
    b.group.visible = false;
    // 短暂延迟后爆炸（形成连锁节奏）
    delayedCalls.push({
      t: gameTime + 0.07, fn: () => {
        explode(b.x, 0.6, b.z, { radius: 8.5, damage: 190, owner: 'barrel' });
        delayedCalls.push({ t: gameTime + 22, fn: () => respawnBarrel(b) });
      },
    });
  } else if (PS_ADD) {
    for (let i = 0; i < 5; i++) {
      PS_ADD.spawn(hx, hy, hz, rand(-1.5, 1.5), rand(1, 3.5), rand(-1.5, 1.5), {
        life: 0.28, size0: 0.1, size1: 0.02, color0: [2.5, 1.6, 0.6], color1: [1, 0.3, 0.05], alpha0: 1, alpha1: 0, gravity: 9,
      });
    }
  }
}
function respawnBarrel(b) {
  if (dead || Math.hypot(player.pos.x - b.x, player.pos.z - b.z) < 3.5) {
    delayedCalls.push({ t: gameTime + 2, fn: () => respawnBarrel(b) });
    return;
  }
  b.alive = true; b.exploded = false; b.hp = 30;
  b.collider.solid = true; b.collider.bullet = true; b.collider.occlude = false;
  b.group.visible = true;
}

/* ---------------- 延迟调用 ---------------- */
function updateDelayedCalls() {
  for (let i = delayedCalls.length - 1; i >= 0; i--) {
    if (gameTime >= delayedCalls[i].t) {
      const c = delayedCalls[i];
      delayedCalls.splice(i, 1);
      try { c.fn(); } catch (err) { console.error(err); }
    }
  }
}
