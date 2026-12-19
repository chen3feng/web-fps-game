// HUD 更新：血条/弹药/准星/命中标记/击杀播报/飘分/波次横幅/受伤方向/死亡界面
import { $, PI, clamp, clamp01, lerp, rand } from '../core/utils.js';
import { t } from '../core/i18n.js';
import { gameState } from '../core/appState.js';
import { keys, mouse, touchMode } from '../core/inputState.js';
import { player, dead } from '../gameplay/player.js';
import { weapons, curWeapon, adsT, bloom, reloading, switching, throwT } from '../weapons/weaponSystem.js';
import { game } from '../gameplay/gameData.js';
import { enemies } from '../ai/enemy.js';
import { grenades } from '../gameplay/grenades.js';

export {
  _hudEls, _fpsValue, cacheHudEls, updateWeaponHUD, showHitmarker, addKillFeed, addScorePopup,
  showWaveBanner, showStreakBanner, addDamageIndicator, onPlayerDeath, hideDeathOverlay,
  updateHUD, resetHudState,
};

let hitmarkerT = 0;
const HITMARKER_DUR = 0.26;
let _waveBannerTimer = 0, _streakBannerTimer = 0;
const damageIndicators = [];
let _fpsFrames = 0, _fpsTimer = 0, _fpsValue = 60;
let healthDelayVal = 100;
let _hudAcc = 0;
const _hudEls = {};

function cacheHudEls() {
  const ids = ['hud', 'healthNum', 'healthFill', 'healthDelay', 'grenadeTag', 'weaponTag', 'weaponName', 'ammoMag', 'ammoReserve', 'ammoType',
    'scoreNum', 'killsNum', 'waveNum', 'fps', 'objSub', 'streakInfo', 'crosshair', 'hitmarker', 'damageDirs', 'reloadHint', 'grenadeWarn',
    'invulnTag', 'scopeOverlay', 'waveBanner', 'wbMain', 'wbSub', 'streakBanner', 'sbMain', 'sbSub', 'scorePopups', 'killFeed',
    'deathOverlay', 'dsKills', 'dsScore', 'dsWave', 'respawnTimer', 'mainMenu', 'pauseMenu', 'loading', 'loadingBar', 'loadingText'];
  for (const id of ids) _hudEls[id] = $(id);
}

/* ---------------- 武器 HUD（弹药 / 槽位 / 名称） ---------------- */
function updateWeaponHUD() {
  if (!weapons.length) return;
  const w = weapons[curWeapon], def = w.def;
  if (_hudEls.weaponName) _hudEls.weaponName.textContent = def.name;
  if (_hudEls.ammoMag) {
    _hudEls.ammoMag.textContent = w.mag;
    _hudEls.ammoMag.classList.toggle('low', w.mag <= Math.max(1, Math.floor(def.magSize * 0.25)));
  }
  if (_hudEls.ammoReserve) _hudEls.ammoReserve.textContent = '/ ' + w.reserve;
  if (_hudEls.ammoType) _hudEls.ammoType.textContent = def.typeLabel || '';
  if (_hudEls.weaponTag) _hudEls.weaponTag.textContent = def.name;
  const slots = document.querySelectorAll('.wslot');
  slots.forEach((el) => { el.classList.toggle('active', Number(el.dataset.slot) === curWeapon); });
}

/* ---------------- 命中标记 / 击杀信息 / 飘分 / 横幅 ---------------- */
function showHitmarker(kind) {
  const hm = _hudEls.hitmarker;
  if (!hm) return;
  hm.classList.remove('head', 'kill');
  if (kind === 'head') hm.classList.add('head');
  else if (kind === 'kill') hm.classList.add('kill');
  hitmarkerT = HITMARKER_DUR;
}
function addKillFeed(text, head, explosive) {
  const feed = _hudEls.killFeed;
  if (!feed) return;
  const div = document.createElement('div');
  div.className = 'kf-item' + (head ? ' head' : '') + (explosive ? ' explode' : '');
  div.textContent = text;
  feed.appendChild(div);
  while (feed.children.length > 6) feed.removeChild(feed.firstChild);
  setTimeout(() => { div.style.opacity = '0'; setTimeout(() => { if (div.parentNode) div.parentNode.removeChild(div); }, 420); }, 3600);
}
function addScorePopup(pts, label, head) {
  const box = _hudEls.scorePopups;
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'score-pop' + (head ? ' head' : '');
  el.textContent = label + '  +' + pts;
  el.style.left = (50 + rand(-7, 7)).toFixed(1) + '%';
  el.style.top = (40 + rand(-4, 4)).toFixed(1) + '%';
  box.appendChild(el);
  setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 1250);
}
function showWaveBanner(main, sub) {
  if (!_hudEls.waveBanner) return;
  _hudEls.wbMain.textContent = main;
  _hudEls.wbSub.textContent = sub;
  _hudEls.waveBanner.classList.add('show');
  clearTimeout(_waveBannerTimer);
  _waveBannerTimer = setTimeout(() => { if (_hudEls.waveBanner) _hudEls.waveBanner.classList.remove('show'); }, 3400);
}
function showStreakBanner(main, sub) {
  if (!_hudEls.streakBanner) return;
  _hudEls.sbMain.textContent = main;
  _hudEls.sbSub.textContent = sub;
  _hudEls.streakBanner.classList.add('show');
  clearTimeout(_streakBannerTimer);
  _streakBannerTimer = setTimeout(() => { if (_hudEls.streakBanner) _hudEls.streakBanner.classList.remove('show'); }, 2900);
}
function addDamageIndicator(srcX, srcZ, amount) {
  const box = _hudEls.damageDirs;
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'dmg-ind';
  box.appendChild(el);
  damageIndicators.push({ el, srcX, srcZ, t: 1.35, dur: 1.35, amount: clamp(amount / 30, 0.5, 1) });
  while (damageIndicators.length > 6) {
    const old = damageIndicators.shift();
    if (old.el.parentNode) old.el.parentNode.removeChild(old.el);
  }
}

/* ---------------- 死亡界面 ---------------- */
function onPlayerDeath() {
  if (_hudEls.dsKills) _hudEls.dsKills.textContent = game.kills;
  if (_hudEls.dsScore) _hudEls.dsScore.textContent = game.score;
  if (_hudEls.dsWave) _hudEls.dsWave.textContent = Math.max(1, game.wave);
  if (_hudEls.deathOverlay) _hudEls.deathOverlay.classList.remove('hidden');
  for (const k in keys) keys[k] = false;
  mouse.left = false; mouse.right = false;
}
function hideDeathOverlay() {
  if (_hudEls.deathOverlay) _hudEls.deathOverlay.classList.add('hidden');
}

/* ---------------- 每帧 HUD 更新 ---------------- */
function updateHUD(dt) {
  if (!_hudEls.hud || gameState !== 'playing') return;
  // FPS
  _fpsFrames++; _fpsTimer += dt;
  if (_fpsTimer >= 0.5) {
    _fpsValue = _fpsFrames / _fpsTimer;
    _fpsFrames = 0; _fpsTimer = 0;
    if (_hudEls.fps) _hudEls.fps.textContent = Math.round(_fpsValue) + ' FPS';
  }
  // 生命值
  const hp = Math.max(0, Math.ceil(player.health));
  if (_hudEls.healthNum) _hudEls.healthNum.textContent = hp;
  if (_hudEls.healthFill) {
    _hudEls.healthFill.style.width = clamp01(player.health / player.maxHealth) * 100 + '%';
    _hudEls.healthFill.classList.toggle('low', player.health < 35);
  }
  if (hp > healthDelayVal) healthDelayVal = hp;
  else healthDelayVal = Math.max(hp, healthDelayVal - dt * 26);
  if (_hudEls.healthDelay) _hudEls.healthDelay.style.width = clamp01(healthDelayVal / player.maxHealth) * 100 + '%';
  if (_hudEls.grenadeTag) {
    _hudEls.grenadeTag.textContent = t('hud.grenadeCount', { n: player.grenades });
    _hudEls.grenadeTag.style.color = player.grenades <= 0 ? '#ff6a5a' : '';
  }
  // 右上统计
  if (_hudEls.scoreNum) _hudEls.scoreNum.textContent = game.score;
  if (_hudEls.killsNum) _hudEls.killsNum.textContent = game.kills;
  if (_hudEls.waveNum) _hudEls.waveNum.textContent = Math.max(1, game.wave);
  // 左上目标
  if (_hudEls.objSub) {
    let alive = 0;
    for (const e of enemies) if (!e.dead && !e.removing) alive++;
    if (game.waveState === 'active') {
      _hudEls.objSub.textContent = t('hud.enemiesCount', { alive: alive + game.spawnQueue.length, total: game.waveTotal })
        + (game.spawnQueue.length ? t('hud.enemiesReinforce', { n: game.spawnQueue.length }) : '');
    } else if (game.waveState === 'cleared') {
      _hudEls.objSub.textContent = t('hud.areaClear');
    } else {
      _hudEls.objSub.textContent = t('hud.getReady');
    }
  }
  if (_hudEls.streakInfo) {
    if (player.killStreak >= 2 && !dead) {
      let next = '';
      if (player.killStreak < 3) next = t('hud.toAmmo', { n: 3 - player.killStreak });
      else if (player.killStreak < 5) next = t('hud.toHeal', { n: 5 - player.killStreak });
      else if (player.killStreak < 7) next = t('hud.toArtillery', { n: 7 - player.killStreak });
      else if (player.killStreak < 10) next = t('hud.toFullAmmo', { n: 10 - player.killStreak });
      _hudEls.streakInfo.textContent = t('hud.streak', { n: player.killStreak }) + next;
    } else _hudEls.streakInfo.textContent = '';
  }
  // 准星（动态扩散 / 开镜隐藏）
  const w = weapons[curWeapon], def = w.def;
  if (_hudEls.crosshair) {
    const speed = Math.hypot(player.vel.x, player.vel.z);
    const moveF = clamp(speed / 7.5, 0, 1);
    let spread = lerp(def.spreadHip, def.spreadAds, adsT) + moveF * def.spreadMove * (1 - adsT * 0.6) + bloom * (1 - adsT * 0.35);
    if (!player.grounded) spread += 1.4;
    if (player.sprinting) spread += 1.6;
    const gap = clamp(4.5 + spread * 7.0, 4.5, 44);
    _hudEls.crosshair.style.setProperty('--gap', gap.toFixed(1) + 'px');
    _hudEls.crosshair.style.setProperty('--len', (6.5 + Math.min(5, spread * 1.1)).toFixed(1) + 'px');
    const showCh = !dead && adsT < 0.4 && !switching && throwT <= 0;
    _hudEls.crosshair.style.opacity = showCh ? '1' : '0';
  }
  // 瞄准镜遮罩（DMR）
  if (_hudEls.scopeOverlay) {
    const scopeOp = (!dead && def.scope) ? clamp01((adsT - 0.5) / 0.38) : 0;
    _hudEls.scopeOverlay.style.opacity = scopeOp.toFixed(3);
  }
  // 命中标记
  if (_hudEls.hitmarker) {
    if (hitmarkerT > 0) {
      hitmarkerT = Math.max(0, hitmarkerT - dt);
      const k = hitmarkerT / HITMARKER_DUR;
      const op = clamp01(k / 0.55);
      const sc = 1 + (1 - k) * 0.35;
      _hudEls.hitmarker.style.opacity = op.toFixed(3);
      _hudEls.hitmarker.style.transform = 'rotate(45deg) scale(' + sc.toFixed(3) + ')';
    } else if (_hudEls.hitmarker.style.opacity !== '0') {
      _hudEls.hitmarker.style.opacity = '0';
    }
  }
  // 受伤方向指示
  for (let i = damageIndicators.length - 1; i >= 0; i--) {
    const d = damageIndicators[i];
    d.t -= dt;
    if (d.t <= 0) {
      if (d.el.parentNode) d.el.parentNode.removeChild(d.el);
      damageIndicators.splice(i, 1);
      continue;
    }
    const dx = d.srcX - player.pos.x, dz = d.srcZ - player.pos.z;
    const cy = Math.cos(player.yaw), sy = Math.sin(player.yaw);
    const relRight = dx * cy - dz * sy;
    const relFwd = -(dx * sy + dz * cy);
    const ang = Math.atan2(relRight, relFwd);
    d.el.style.transform = 'rotate(' + (ang * 180 / PI).toFixed(1) + 'deg)';
    d.el.style.opacity = (clamp01(d.t / d.dur) * d.amount).toFixed(3);
  }
  // 换弹提示
  if (_hudEls.reloadHint) {
    let hint = '';
    if (!dead) {
      const reloadTip = touchMode ? t('hud.reloadTouch') : t('hud.reloadKey');
      if (reloading) hint = def.shellReload ? t('hud.reloadingShell') : t('hud.reloading');
      else if (w.mag === 0) hint = w.reserve > 0 ? reloadTip : t('hud.noAmmo');
      else if (w.mag <= Math.floor(def.magSize * 0.25) && w.reserve > 0 && !switching) hint = reloadTip;
    }
    _hudEls.reloadHint.style.opacity = hint ? '1' : '0';
    if (hint) _hudEls.reloadHint.textContent = hint;
  }
  // 手雷警告
  if (_hudEls.grenadeWarn) {
    let near = null, nd = 99;
    for (const g of grenades) {
      if (!g.active || g.owner !== 'enemy') continue;
      const d = Math.hypot(g.pos.x - player.pos.x, g.pos.z - player.pos.z);
      if (d < nd) { nd = d; near = g; }
    }
    if (near && nd < 9.5 && !dead) {
      _hudEls.grenadeWarn.classList.add('show');
      _hudEls.grenadeWarn.textContent = t('hud.grenadeIncoming', { d: nd.toFixed(0), t: Math.max(0, near.fuse).toFixed(1) });
    } else _hudEls.grenadeWarn.classList.remove('show');
  }
  // 无敌提示
  if (_hudEls.invulnTag) {
    const show = player.invuln > 0 && !dead;
    _hudEls.invulnTag.style.opacity = show ? Math.min(1, player.invuln * 1.5).toFixed(2) : '0';
    if (show) _hudEls.invulnTag.textContent = t('hud.invuln', { t: player.invuln.toFixed(1) });
  }
  // 死亡倒计时
  if (dead && _hudEls.respawnTimer) {
    _hudEls.respawnTimer.textContent = t('hud.respawnIn', { t: Math.max(0, player.respawnT).toFixed(1) });
  }
}

function resetHudState() {
  healthDelayVal = 100;
  hitmarkerT = 0;
}
