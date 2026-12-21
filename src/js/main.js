// 主入口：初始化流程（纹理 → 场景 → 特效 → 武器 → 敌人 → 后期 → HUD）、主循环、调试接口
import * as THREE from 'three';
import { $, clamp, tick } from './core/utils.js';
import { initI18n, t, onLangChange } from './core/i18n.js';
import { renderer, scene, camera, weaponScene, weaponCamera, gameTime, advanceGameTime, updaters } from './core/state.js';
import { gameState, quality, setGameState } from './core/appState.js';
import { mouse, keys, touchMode, pad, padMove } from './core/inputState.js';
import { buildTextures } from './textures/pbr.js';
import { buildCanvasTextures } from './textures/canvas.js';
import { initMaterials } from './materials.js';
import { buildWorld } from './world/buildWorld.js';
import { barrels } from './world/worldState.js';
import { PS_ADD, PS_SMOKE } from './fx/particles.js';
import { initParticleSystems, updateEffects } from './fx/effects.js';
import { initRenderer } from './render/renderer.js';
import { initSky } from './render/sky.js';
import { initFireLights } from './render/lights.js';
import { composer, initPost, renderFrame, setQuality, onWindowResize } from './render/post.js';
import { initWeapons, weapons, curWeapon, updateWeapons, fireWeapon, switchWeapon, startReload, startGrenadeThrow } from './weapons/weaponSystem.js';
import { buildNavGrid, findPath, findCoverPoint } from './ai/nav.js';
import { initEnemyMaterials } from './ai/enemyModel.js';
import { enemies, spawnEnemy, notifyEnemiesNoise, updateEnemies } from './ai/enemy.js';
import { audio } from './audio/audio.js';
import { game } from './gameplay/gameData.js';
import { player, playerForward, dead, respawnPlayer, updatePlayer, updateCamera } from './gameplay/player.js';
import { grenades, spawnPlayerGrenade, updateGrenades } from './gameplay/grenades.js';
import { explode, damageBarrel, updateDelayedCalls } from './gameplay/explosion.js';
import { addScoreForKill, callArtillery } from './gameplay/scoring.js';
import { startWave, updateWaves, resetGameState } from './gameplay/waves.js';
import { cacheHudEls, updateHUD, updateWeaponHUD, showHitmarker, _fpsValue } from './ui/hud.js';
import { startGame, pauseGame, resumeGame, restartGame } from './ui/menus.js';
import { initInput } from './ui/input.js';
import { syncSettingsUI } from './ui/settings.js';
import { initTouchControls } from './ui/touch.js';
import { initGamepad, updateGamepad, isGamepadConnected } from './ui/gamepad.js';
import { initPWA } from './ui/pwa.js';

function initHUD() {
  cacheHudEls();
  initInput();
  initGamepad();
  syncSettingsUI();
}

let menuAngle = 0.75;
let _lastFrame = 0;
const _menuFwd = new THREE.Vector3();
const _camUp = new THREE.Vector3();

function setLoading(pct, text) {
  const bar = $('loadingBar'), txt = $('loadingText');
  if (bar) bar.style.width = clamp(pct, 0, 100) + '%';
  if (txt && text) txt.textContent = text;
}

function updateMenuCamera(dt) {
  menuAngle += dt * 0.055;
  const cx = -4, cz = 0;
  const r = 14;
  camera.position.set(cx + Math.cos(menuAngle) * r, 3.9 + Math.sin(menuAngle * 0.7) * 0.6, cz + Math.sin(menuAngle) * r);
  camera.lookAt(-17, 1.7, 2.5);
  camera.updateMatrixWorld(true);
  camera.getWorldDirection(_menuFwd);
  playerForward.x = _menuFwd.x; playerForward.z = _menuFwd.z;
  const fl = Math.hypot(playerForward.x, playerForward.z) || 1;
  playerForward.x /= fl; playerForward.z /= fl;
}

function loop() {
  requestAnimationFrame(loop);
  const now = performance.now();
  let dt = (now - _lastFrame) / 1000;
  _lastFrame = now;
  if (!isFinite(dt) || dt <= 0) dt = 0.016;
  dt = Math.min(dt, 0.05); // 限制最大步长，防止切后台后物理爆炸
  if (gameState === 'loading') return;
  updateGamepad(dt);
  if (gameState === 'menu') {
    advanceGameTime(dt);
    updateMenuCamera(dt);
    for (let i = 0; i < updaters.length; i++) updaters[i](dt);
    updateEffects(dt);
    renderFrame(dt);
    return;
  }
  if (gameState === 'paused') {
    renderFrame(0);
    return;
  }
  // ---- 游戏中 ----
  updateGameplay(dt);
  renderFrame(dt);
}

// 一帧游戏逻辑更新（与渲染分离，便于调试 / 自动化测试逐帧推进）
function updateGameplay(dt) {
  advanceGameTime(dt);
  updatePlayer(dt);
  updateCamera(dt);
  updateWeapons(dt);
  updateGrenades(dt);
  updateEnemies(dt);
  updateWaves(dt);
  updateDelayedCalls();
  updateEffects(dt);
  for (let i = 0; i < updaters.length; i++) updaters[i](dt);
  // 音频监听器跟随相机
  if (audio.ready) {
    camera.getWorldDirection(_menuFwd);
    _camUp.setFromMatrixColumn(camera.matrixWorld, 1);
    audio.updateListener(camera.position, _menuFwd, _camUp);
    audio.update(dt);
  }
  updateHUD(dt);
}

async function init() {
  try {
    initI18n();
    setLoading(4, t('loading.renderer'));
    initRenderer();
    await tick();
    setLoading(9, t('loading.textures'));
    buildTextures();
    await tick();
    setLoading(15, t('loading.decals'));
    buildCanvasTextures();
    initMaterials();
    await tick();
    setLoading(19, t('loading.sky'));
    initSky();
    await tick();
    setLoading(26, t('loading.world'));
    buildWorld();
    await tick();
    setLoading(44, t('loading.fx'));
    initParticleSystems();
    await tick();
    setLoading(52, t('loading.lights'));
    initFireLights();
    await tick();
    setLoading(60, t('loading.weapons'));
    initWeapons();
    await tick();
    setLoading(70, t('loading.enemies'));
    initEnemyMaterials();
    buildNavGrid();
    await tick();
    setLoading(80, t('loading.post'));
    initPost();
    await tick();
    setLoading(88, t('loading.shaders'));
    // 预热：预编译场景与武器场景的着色器，避免首次进入游戏时卡顿
    try {
      renderer.compile(scene, camera);
      if (weaponScene) renderer.compile(weaponScene, weaponCamera);
    } catch (err) { console.warn('着色器预编译警告', err); }
    await tick();
    setLoading(94, t('loading.ui'));
    initHUD();
    initTouchControls();
    initPWA();
    // 切换语言后刷新动态 HUD 文案
    onLangChange(() => { updateWeaponHUD(); });
    // 触屏设备默认使用“低”画质以保证帧率，可在菜单中随时切换
    if (touchMode) setQuality('low');
    window.addEventListener('resize', onWindowResize);
    initParticleSystemsWarmup();
    setupMenuCamera();
    renderFrame(0.016);
    await tick();
    setLoading(100, t('loading.ready'));
    await new Promise((r) => setTimeout(r, 320));
    // 隐藏加载界面，进入主菜单
    const ld = $('loading');
    if (ld) {
      ld.style.opacity = '0';
      setTimeout(() => { ld.classList.add('hidden'); }, 650);
    }
    const mm = $('mainMenu');
    if (mm) mm.classList.remove('hidden');
    setGameState('menu');
    _lastFrame = performance.now();
    requestAnimationFrame(loop);
    console.log('[灰烬镇] 初始化完成');
  } catch (err) {
    console.error('初始化失败', err);
    const txt = $('loadingText');
    if (txt) txt.textContent = t('loading.failed') + (err && err.message ? err.message : err);
  }
}

// 菜单初始相机位置
function setupMenuCamera() {
  updateMenuCamera(0);
}
// 预热粒子系统（发射少量烟雾，让渲染管线先跑一遍）
function initParticleSystemsWarmup() {
  if (!PS_SMOKE) return;
  PS_SMOKE.spawn(0, 3, 0, 0, 0.5, 0, { life: 0.4, size0: 0.5, size1: 0.8, color0: [0.5, 0.5, 0.5], color1: [0.4, 0.4, 0.4], alpha0: 0.01, alpha1: 0 });
  if (PS_ADD) PS_ADD.spawn(0, 3, 0, 0, 0.5, 0, { life: 0.4, size0: 0.5, size1: 0.2, color0: [1, 0.8, 0.5], color1: [0.5, 0.2, 0.1], alpha0: 0.01, alpha1: 0 });
}

// 调试 / 自动化测试接口（不影响正常游玩）
window.__ashen = {
  get player() { return player; },
  get game() { return game; },
  get enemies() { return enemies; },
  get weapons() { return weapons; },
  get grenades() { return grenades; },
  get barrels() { return barrels; },
  get state() { return gameState; },
  get dead() { return dead; },
  get curWeapon() { return curWeapon; },
  get playerForward() { return playerForward; },
  get camera() { return camera; },
  get renderer() { return renderer; },
  get scene() { return scene; },
  get composer() { return composer; },
  get quality() { return quality; },
  get fps() { return _fpsValue; },
  get touchMode() { return touchMode; },
  get gamepadConnected() { return isGamepadConnected(); },
  mouse, keys, pad, padMove,
  tick: (dt = 1 / 60) => { if (gameState === 'playing') updateGameplay(dt); },
  updateGamepad,
  renderOnce: () => { if (gameState === 'menu') { updateMenuCamera(0.016); updateEffects(0.016); } renderFrame(0.016); },
  startGame, pauseGame, resumeGame, restartGame, respawnPlayer, setQuality,
  spawnEnemy, explode, damageBarrel, notifyEnemiesNoise, addScoreForKill, callArtillery, startWave, resetGameState,
  showHitmarker, fireWeapon: (...a) => fireWeapon(...a), switchWeapon, startReload, startGrenadeThrow, spawnPlayerGrenade,
  clearEnemies: () => {
    for (const e of enemies) { e.dead = true; e.removing = true; if (e.root.parent) e.root.parent.remove(e.root); }
    enemies.length = 0;
    for (const g of grenades) { if (g.mesh.parent) g.mesh.parent.remove(g.mesh); }
    grenades.length = 0;
  },
  findCoverPoint, findPath,
  audio,
};

init();

