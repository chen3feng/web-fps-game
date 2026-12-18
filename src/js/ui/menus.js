// 菜单流程：全屏、指针锁定、开始/暂停/继续/重开
import { renderer } from '../core/state.js';
import { gameState, setGameState } from '../core/appState.js';
import { mouse, keys, setPointerLocked } from '../core/inputState.js';
import { audio } from '../audio/audio.js';
import { _hudEls, hideDeathOverlay, resetHudState, updateWeaponHUD } from './hud.js';
import { resetGameState } from '../gameplay/waves.js';

export { toggleFullscreen, requestLock, startGame, pauseGame, resumeGame, restartGame };

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    const p = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
    if (p && p.catch) p.catch(() => {});
  } else if (document.exitFullscreen) {
    document.exitFullscreen().catch(() => {});
  }
}
function requestLock() {
  if (!renderer || !renderer.domElement) return;
  try {
    const p = renderer.domElement.requestPointerLock();
    if (p && p.catch) p.catch(() => {});
  } catch (err) { /* 忽略 */ }
}
function startGame() {
  if (gameState === 'playing' || gameState === 'paused') return;
  audio.init();
  hideDeathOverlay();
  if (_hudEls.mainMenu) _hudEls.mainMenu.classList.add('hidden');
  if (_hudEls.pauseMenu) _hudEls.pauseMenu.classList.add('hidden');
  if (_hudEls.hud) _hudEls.hud.classList.remove('hidden');
  setGameState('playing');
  resetHudState();
  resetGameState();
  requestLock();
  updateWeaponHUD();
}
function pauseGame() {
  if (gameState !== 'playing') return;
  setGameState('paused');
  mouse.left = false; mouse.right = false;
  for (const k in keys) keys[k] = false;
  if (_hudEls.pauseMenu) _hudEls.pauseMenu.classList.remove('hidden');
  setPointerLocked(false); // 立即失效，避免异步 pointerlockchange 误触发二次暂停
  if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (err) { /* 忽略 */ } }
}
function resumeGame() {
  if (gameState !== 'paused') return;
  audio.init();
  setGameState('playing');
  if (_hudEls.pauseMenu) _hudEls.pauseMenu.classList.add('hidden');
  requestLock();
}
function restartGame() {
  if (gameState !== 'paused' && gameState !== 'playing') return;
  audio.init();
  hideDeathOverlay();
  if (_hudEls.pauseMenu) _hudEls.pauseMenu.classList.add('hidden');
  if (_hudEls.mainMenu) _hudEls.mainMenu.classList.add('hidden');
  if (_hudEls.hud) _hudEls.hud.classList.remove('hidden');
  setGameState('playing');
  resetHudState();
  resetGameState();
  requestLock();
  updateWeaponHUD();
}
