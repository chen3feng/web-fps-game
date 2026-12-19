// 输入控制：指针锁定、鼠标视角、键盘/滚轮/点击事件、菜单与设置按钮绑定
import { $, clamp } from '../core/utils.js';
import { t } from '../core/i18n.js';
import { renderer } from '../core/state.js';
import { gameState, setGameState } from '../core/appState.js';
import { keys, mouse, lookDelta, pointerLocked, setPointerLocked, touchMode } from '../core/inputState.js';
import { player, dead, respawnPlayer } from '../gameplay/player.js';
import { weapons, curWeapon, switching, switchWeapon, startReload, startGrenadeThrow } from '../weapons/weaponSystem.js';
import { toggleFullscreen, requestLock, startGame, pauseGame, resumeGame, restartGame } from './menus.js';
import { sensitivity, setSensitivity, syncSettingsUI } from './settings.js';
import { setQuality } from '../render/post.js';
import { _hudEls } from './hud.js';

export { initInput };

/* ---------------- 输入事件 ---------------- */
function initInput() {
  const canvas = renderer.domElement;
  document.addEventListener('pointerlockchange', () => {
    const was = pointerLocked;
    setPointerLocked(document.pointerLockElement === canvas);
    if (!pointerLocked) {
      mouse.left = false; mouse.right = false;
      if (!touchMode) for (const k in keys) keys[k] = false;
      // 触屏模式不依赖指针锁定，解锁事件不会触发暂停
      if (was && gameState === 'playing' && !touchMode) pauseGame();
    }
  });
  document.addEventListener('pointerlockerror', () => { setPointerLocked(false); });
  document.addEventListener('mousemove', (e) => {
    if (touchMode || gameState !== 'playing' || !pointerLocked || dead) return;
    const sens = 0.0022 * sensitivity;
    player.yaw -= e.movementX * sens;
    player.pitch = clamp(player.pitch - e.movementY * sens, -1.45, 1.45);
    lookDelta.x += e.movementX;
    lookDelta.y += e.movementY;
  });
  canvas.addEventListener('mousedown', (e) => {
    if (touchMode) return; // 触屏模式由 touch.js 处理指针事件
    if (gameState !== 'playing') return;
    if (!pointerLocked) { requestLock(); return; }
    if (dead) { respawnPlayer(); return; }
    if (e.button === 0) mouse.left = true;
    else if (e.button === 2) mouse.right = true;
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) mouse.left = false;
    else if (e.button === 2) mouse.right = false;
  });
  window.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('wheel', (e) => {
    if (gameState !== 'playing' || dead || switching) return;
    if (e.deltaY === 0) return;
    const dir = e.deltaY > 0 ? 1 : -1;
    switchWeapon((curWeapon + dir + weapons.length) % weapons.length);
  }, { passive: true });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'F11') return;
    if (e.code === 'KeyF') {
      if (gameState === 'playing' || gameState === 'paused' || gameState === 'menu') toggleFullscreen();
      e.preventDefault();
      return;
    }
    if (e.code === 'Escape') {
      if (gameState === 'playing') {
        if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (err) { /* 忽略 */ } }
        else pauseGame();
      } else if (gameState === 'paused') resumeGame();
      return;
    }
    if (gameState !== 'playing') return;
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    keys[e.code] = true;
    if (dead) {
      if (e.code === 'Space' || e.code === 'Enter') { respawnPlayer(); requestLock(); }
      return;
    }
    if (e.repeat) return;
    switch (e.code) {
      case 'KeyR': startReload(); break;
      case 'KeyG': startGrenadeThrow(); break;
      case 'Digit1': switchWeapon(0); break;
      case 'Digit2': switchWeapon(1); break;
      case 'Digit3': switchWeapon(2); break;
      case 'Digit4': switchWeapon(3); break;
    }
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  window.addEventListener('blur', () => {
    for (const k in keys) keys[k] = false;
    mouse.left = false; mouse.right = false;
  });
  document.addEventListener('fullscreenchange', () => {
    const key = document.fullscreenElement ? 'btn.exitFullscreen' : 'btn.fullscreen';
    const a = $('btnFsMenu'), b = $('btnFsPause');
    if (a) { a.dataset.i18n = key; a.textContent = t(key); }
    if (b) { b.dataset.i18n = key; b.textContent = t(key); }
  });
  // 菜单按钮
  const on = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', fn); };
  on('btnStart', () => startGame());
  on('btnResume', () => resumeGame());
  on('btnRestart', () => restartGame());
  on('btnFsMenu', () => toggleFullscreen());
  on('btnFsPause', () => toggleFullscreen());
  on('btnRespawn', () => { if (gameState === 'playing' || gameState === 'paused') { if (gameState === 'paused') { setGameState('playing'); if (_hudEls.pauseMenu) _hudEls.pauseMenu.classList.add('hidden'); } respawnPlayer(); requestLock(); } });
  document.querySelectorAll('.qbtns[data-role="quality"] .qbtn').forEach((b) => {
    b.addEventListener('click', () => setQuality(b.dataset.q));
  });
  document.querySelectorAll('input[data-role="sens"]').forEach((inp) => {
    inp.addEventListener('input', () => {
      setSensitivity(clamp(parseFloat(inp.value) || 1, 0.2, 3));
      syncSettingsUI();
    });
  });
  syncSettingsUI();
}
