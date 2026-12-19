// 波次系统：敌人生成队列、兵种配置升级、波次清空奖励、整局重置
import { rand, shuffle } from '../core/utils.js';
import { t } from '../core/i18n.js';
import { PLAYER_RADIUS } from '../core/config.js';
import { scene, gameTime, delayedCalls } from '../core/state.js';
import { circleFree, segmentBlocked } from '../world/collision.js';
import { game, setWave, spawnPoints } from './gameData.js';
import { enemies, spawnEnemy, flyingHelmets } from '../ai/enemy.js';
import { findPath, randomWalkablePoint } from '../ai/nav.js';
import { grenades } from './grenades.js';
import { barrels } from '../world/worldState.js';
import { player, dead, setDead, setLastFireTime, camShake } from './player.js';
import { weapons, resetWeaponState } from '../weapons/weaponSystem.js';
import { updateWeaponHUD, showWaveBanner, showStreakBanner } from '../ui/hud.js';
import { audio } from '../audio/audio.js';

export { findEnemySpawnPoint, startWave, updateWaves, resetGameState };

/* ---------------- 波次系统 ---------------- */
function findEnemySpawnPoint() {
  let best = null, bestScore = -1e9;
  for (let k = 0; k < 90; k++) {
    const x = rand(-68, 68), z = rand(-68, 68);
    if (!circleFree(x, z, 0.85)) continue;
    const d = Math.hypot(x - player.pos.x, z - player.pos.z);
    if (d < 22) continue;
    let score = d * 0.6 + rand(0, 12);
    if (d > 30 && segmentBlocked(player.pos.x, 1.6, player.pos.z, x, 1.5, z)) score += 28;
    if (score > bestScore) { bestScore = score; best = { x, z }; }
  }
  if (!best) {
    const p = randomWalkablePoint(player.pos.x, player.pos.z, 26, 60);
    best = p || { x: -60, z: 60 };
  }
  return best;
}
function startWave(n) {
  game.wave = n;
  setWave(n);
  game.waveState = 'active';
  game.waveClearedT = 0;
  const count = Math.min(20, 4 + n * 2);
  const heavyN = n >= 3 ? Math.min(5, Math.floor((n - 1) / 2)) : 0;
  const rusherN = n >= 2 ? Math.min(9, Math.floor(n * 0.8) + 1) : 0;
  const rifleN = Math.max(1, count - heavyN - rusherN);
  const types = [];
  for (let i = 0; i < rifleN; i++) types.push('rifleman');
  for (let i = 0; i < rusherN; i++) types.push('rusher');
  for (let i = 0; i < heavyN; i++) types.push('heavy');
  shuffle(types);
  game.spawnQueue = types;
  game.waveTotal = types.length;
  game.waveKilled = 0;
  game.spawnTimer = 0.6;
  // 波次开始小补给
  if (!dead) {
    player.grenades = Math.min(player.maxGrenades, player.grenades + 1);
    updateWeaponHUD();
  }
  const sub = n === 1 ? t('wave.sub1', { n: types.length })
    : (n === 3 ? t('wave.sub3') : t('wave.subN', { n: types.length }));
  showWaveBanner(t('wave.banner', { n }), sub);
  audio.sfxWaveStart();
  // 清理上一波残留的尸体，避免场景中堆积
  for (const e of enemies) {
    if (e.dead && !e.removing) { e.deathT = Math.max(e.deathT, 6.6); }
  }
}
function updateWaves(dt) {
  if (game.waveState === 'idle') return;
  const alive = [];
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e.dead && !e.removing) alive.push(e);
  }
  if (game.waveState === 'active') {
    if (game.spawnQueue.length > 0) {
      game.spawnTimer -= dt;
      const maxAlive = 5 + Math.min(4, game.wave);
      if (game.spawnTimer <= 0 && alive.length < maxAlive && !dead) {
        const type = game.spawnQueue.shift();
        const sp = findEnemySpawnPoint();
        const e = spawnEnemy(type, sp.x, sp.z);
        e.yaw = Math.atan2(-(player.pos.x - sp.x), -(player.pos.z - sp.z));
        if (Math.random() < 0.7) {
          e.alerted = true; e.state = 'chase';
          e.lastKnown.set(player.pos.x, 0, player.pos.z);
          e.path = findPath(sp.x, sp.z, player.pos.x, player.pos.z); e.pathIdx = 0; e.repathT = 0.8;
        }
        game.spawnTimer = rand(0.7, 1.6);
      }
    }
    if (game.spawnQueue.length === 0 && alive.length === 0 && !dead) {
      game.waveState = 'cleared';
      game.waveClearedT = 6.0;
      const bonus = 400 + game.wave * 150;
      game.score += bonus;
      player.health = Math.min(player.maxHealth, player.health + 45);
      player.grenades = Math.min(player.maxGrenades, player.grenades + 2);
      for (const w of weapons) w.reserve = Math.max(w.reserve, Math.min(w.def.reserveMax, Math.ceil(w.def.reserveMax * 0.75)));
      updateWeaponHUD();
      showWaveBanner(t('wave.clearedTitle', { n: game.wave }), t('wave.clearedSub', { bonus }));
      showStreakBanner(t('wave.clearedStreakTitle'), t('wave.clearedStreakSub'));
      audio.sfxStreak();
    }
  } else if (game.waveState === 'cleared') {
    game.waveClearedT -= dt;
    if (game.waveClearedT <= 0) startWave(game.wave + 1);
  }
}

/* ---------------- 重置整局游戏 ---------------- */
function resetGameState() {
  for (const e of enemies) scene.remove(e.root);
  enemies.length = 0;
  for (const h of flyingHelmets) scene.remove(h.obj);
  flyingHelmets.length = 0;
  for (const g of grenades) scene.remove(g.mesh);
  grenades.length = 0;
  delayedCalls.length = 0;
  for (const b of barrels) {
    b.alive = true; b.exploded = false; b.hp = 30;
    b.group.visible = true;
    b.collider.solid = true; b.collider.bullet = true; b.collider.occlude = false;
  }
  setDead(false); player.dead = false; player.deathT = 0; player.respawnT = 0;
  player.hurtFlash = 0; player.hbT = 0; player.stepPhase = 0; player.bobT = 0;
  player.health = player.maxHealth; player.grenades = 3; player.invuln = 2.0;
  player.killStreak = 0;
  player.streak3 = player.streak5 = player.streak7 = player.streak10 = false;
  player.vel.set(0, 0, 0); player.pos.y = 0; player.pitch = 0; player.grounded = true;
  player.lastDamageTime = -100;
  let sp = spawnPoints[0];
  for (const s of spawnPoints) { if (circleFree(s.x, s.z, PLAYER_RADIUS + 0.2)) { sp = s; break; } }
  player.pos.x = sp.x; player.pos.z = sp.z;
  player.yaw = Math.atan2(sp.x, sp.z);
  resetWeaponState();
  game.score = 0; game.kills = 0; game.wave = 0; setWave(1); game.waveState = 'idle';
  game.waveTotal = 0; game.waveKilled = 0;
  game.spawnQueue = []; game.spawnTimer = 0; game.waveClearedT = 0;
  game.multiKill = 0; game.lastKillTime = -100; game.artilleryCount = 0;
  setLastFireTime(-100);
  camShake.t = 0; camShake.amp = 0;
  delayedCalls.push({ t: gameTime + 2.4, fn: () => { if (game.waveState === 'idle') startWave(1); } });
}
