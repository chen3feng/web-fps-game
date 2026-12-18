// 计分与连杀奖励：击杀/爆头/爆炸/多杀计分、弹药补给、炮火覆盖支援
import { rand, randInt } from '../core/utils.js';
import { gameTime, delayedCalls } from '../core/state.js';
import { game } from './gameData.js';
import { player } from './player.js';
import { weapons } from '../weapons/weaponSystem.js';
import { audio } from '../audio/audio.js';
import { enemies } from '../ai/enemy.js';
import { explode } from './explosion.js';
import { PS_ADD } from '../fx/particles.js';
import { updateWeaponHUD, addScorePopup, addKillFeed, showStreakBanner } from '../ui/hud.js';

export { refillReserveAmmo, refillAllAmmo, addScoreForKill, callArtillery };

/* ---------------- 计分 / 连杀奖励 / 炮击 ---------------- */
function refillReserveAmmo() {
  for (const w of weapons) w.reserve = w.def.reserveMax;
  updateWeaponHUD();
}
function refillAllAmmo() {
  for (const w of weapons) { w.mag = w.def.magSize; w.reserve = w.def.reserveMax; }
  updateWeaponHUD();
}
function addScoreForKill(enemy, info = {}) {
  if (!enemy || enemy.scoreGiven) return;
  enemy.scoreGiven = true;
  const cfg = enemy.cfg;
  let pts = cfg.score;
  let label = '击杀 ' + cfg.name;
  if (info.head) { pts += Math.round(cfg.score * 0.5); label = '爆头击杀 ' + cfg.name; }
  if (info.explosive) {
    pts += Math.round(cfg.score * 0.3);
    label = (info.head ? '爆头' : '') + '爆炸击杀 ' + cfg.name;
  }
  // 多杀判定（2.6 秒内连续击杀）
  if (gameTime - game.lastKillTime < 2.6) game.multiKill++; else game.multiKill = 1;
  game.lastKillTime = gameTime;
  let multiLabel = '';
  if (game.multiKill === 2) { pts += 150; multiLabel = '双杀'; }
  else if (game.multiKill === 3) { pts += 300; multiLabel = '三杀'; }
  else if (game.multiKill >= 4) { pts += 500; multiLabel = game.multiKill === 4 ? '四杀' : '狂暴连杀'; }
  game.score += pts;
  game.kills++;
  game.waveKilled++;
  addScorePopup(pts, label, !!info.head);
  addKillFeed(label + (multiLabel ? ' · ' + multiLabel : ''), info.head, info.explosive);
  if (multiLabel) showStreakBanner(multiLabel, '+' + pts + ' 分');
  // 玩家连杀里程碑（每条命一次）
  player.killStreak++;
  const ks = player.killStreak;
  if (ks === 3 && !player.streak3) {
    player.streak3 = true;
    refillReserveAmmo();
    game.score += 100;
    showStreakBanner('三连杀', '备弹已补满 · +100');
    audio.sfxStreak();
  } else if (ks === 5 && !player.streak5) {
    player.streak5 = true;
    player.health = player.maxHealth;
    player.grenades = Math.min(player.maxGrenades, player.grenades + 2);
    game.score += 200;
    showStreakBanner('五连杀', '生命回满 · 手雷 +2 · +200');
    audio.sfxStreak();
    updateWeaponHUD();
  } else if (ks === 7 && !player.streak7) {
    player.streak7 = true;
    game.score += 300;
    callArtillery();
    showStreakBanner('七连杀', '炮击支援已呼叫 · +300');
    audio.sfxStreak();
  } else if (ks === 10 && !player.streak10) {
    player.streak10 = true;
    refillAllAmmo();
    game.score += 500;
    showStreakBanner('十连杀', '全部武器弹药补满 · +500');
    audio.sfxStreak();
  }
}
function callArtillery() {
  const alive = [];
  for (const e of enemies) if (!e.dead && !e.removing) alive.push(e);
  const shells = [];
  if (alive.length === 0) {
    shells.push({ x: player.pos.x + rand(-8, 8), z: player.pos.z + rand(-8, 8), t: rand(1.4, 2.0) });
    shells.push({ x: player.pos.x + rand(-10, 10), z: player.pos.z + rand(-10, 10), t: rand(2.2, 3.2) });
  } else {
    for (const e of alive) {
      shells.push({ x: e.pos.x + rand(-2, 2), z: e.pos.z + rand(-2, 2), t: rand(1.5, 2.2) });
      shells.push({ x: e.pos.x + rand(-3.5, 3.5), z: e.pos.z + rand(-3.5, 3.5), t: rand(2.4, 3.5) });
    }
  }
  // 若敌人太多，限制炮弹数量
  while (shells.length > 14) shells.splice(randInt(0, shells.length - 1), 1);
  audio.sfxWhistle(0.15, 1.5);
  game.artilleryCount++;
  for (const s of shells) {
    const at = gameTime + s.t;
    delayedCalls.push({ t: at - 0.95, fn: () => { audio.sfxWhistle(0, 0.9); } });
    delayedCalls.push({
      t: at, fn: () => {
        // 落点从高空砸下
        PS_ADD.spawn(s.x, 26, s.z, 0, -40, 0, { life: 0.65, size0: 0.5, size1: 0.15, color0: [2.6, 1.8, 0.9], color1: [1.2, 0.4, 0.1], alpha0: 0.9, alpha1: 0.2, trail: 'fire' });
        explode(s.x, 0.8, s.z, { radius: 8.5, damage: 230, owner: 'artillery' });
      },
    });
  }
}
