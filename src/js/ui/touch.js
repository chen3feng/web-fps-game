// 触屏操作层：触屏模式检测与切换、虚拟摇杆移动、拖动屏幕转动视角、触屏动作按钮
import { $, clamp } from '../core/utils.js';
import { t } from '../core/i18n.js';
import { gameState } from '../core/appState.js';
import { renderer, updaters } from '../core/state.js';
import { keys, mouse, lookDelta, touchMove, touchMode, setTouchMode, setTouchDevice } from '../core/inputState.js';
import { player, dead } from '../gameplay/player.js';
import { weapons, curWeapon, switchWeapon, startReload, startGrenadeThrow } from '../weapons/weaponSystem.js';
import { sensitivity } from './settings.js';
import { pauseGame } from './menus.js';

export { touchPref, initTouchControls, syncTouchUI, resetTouchInput, detectTouchDevice, resolveTouchMode, setTouchPref };

const TOUCH_PREF_KEY = 'ashen_touch_mode'; // 菜单中的“触屏操作”偏好：auto | on | off
const LOOK_BASE = 0.0032;                  // 触屏视角系数（弧度 / CSS 像素），再乘以灵敏度设置
const STICK_DEADZONE = 0.12;               // 摇杆死区

let touchPref = 'auto';
let _inited = false;
const el = {}; // 触屏控件 DOM 引用
const look = { id: null, x: 0, y: 0 };                    // 当前用于转动视角的手指
const stick = { id: null, cx: 0, cy: 0, maxR: 40 };       // 当前按住摇杆的手指与摇杆圆心

/* ---------------- 触屏模式检测与偏好 ---------------- */
function detectTouchDevice() {
  const mq = window.matchMedia;
  if (mq && mq('(pointer: coarse)').matches) return true;
  if (mq && mq('(pointer: fine)').matches) return false;
  return (navigator.maxTouchPoints || 0) > 0 || 'ontouchstart' in window;
}
function loadPref() {
  try {
    const p = localStorage.getItem(TOUCH_PREF_KEY);
    if (p === 'auto' || p === 'on' || p === 'off') return p;
  } catch (err) { /* 忽略存储不可用 */ }
  return 'auto';
}
function savePref(p) {
  try { localStorage.setItem(TOUCH_PREF_KEY, p); } catch (err) { /* 忽略存储不可用 */ }
}
function resolveTouchMode() {
  // URL 参数 ?touch=1 / ?touch=0 可强制开关（便于调试与混合设备）
  const q = new URLSearchParams(location.search).get('touch');
  if (q === '1' || q === 'true') return true;
  if (q === '0' || q === 'false') return false;
  if (touchPref === 'on') return true;
  if (touchPref === 'off') return false;
  return detectTouchDevice();
}
function setTouchPref(p) {
  if (p !== 'auto' && p !== 'on' && p !== 'off') return;
  touchPref = p;
  savePref(p);
  applyTouchMode();
}
function applyTouchMode() {
  const on = resolveTouchMode();
  setTouchDevice(detectTouchDevice());
  setTouchMode(on);
  document.body.classList.toggle('touch-mode', on);
  document.querySelectorAll('[data-role="touch"] .qbtn').forEach((b) => {
    b.classList.toggle('active', b.dataset.touch === touchPref);
  });
  document.querySelectorAll('[data-role="sens-label"]').forEach((s) => {
    const key = on ? 'settings.sensTouch' : 'settings.sensMouse';
    s.dataset.i18n = key;
    s.textContent = t(key);
  });
  // iOS Safari 等不支持全屏 API 的环境隐藏“进入全屏”按钮
  const root = document.documentElement;
  const noFs = on && !root.requestFullscreen && !root.webkitRequestFullscreen;
  for (const id of ['btnFsMenu', 'btnFsPause']) {
    const b = $(id);
    if (b) b.classList.toggle('hidden', noFs);
  }
  syncTouchUI();
  // 从触屏切到键鼠时，若指针锁定丢失导致“看起来暂停”，交给用户点继续即可
}

/* ---------------- 控件显隐（仅在触摸模式 + 游戏中显示） ---------------- */
function syncTouchUI() {
  const ui = el.ui;
  if (ui) {
    const show = touchMode && gameState === 'playing';
    ui.classList.toggle('hidden', !show);
    if (!show) resetTouchInput();
  }
  syncOrientationHint();
}
function syncOrientationHint() {
  const hint = el.rotateHint;
  if (!hint) return;
  const portrait = window.innerHeight > window.innerWidth;
  hint.classList.toggle('hidden', !(touchMode && gameState === 'playing' && portrait));
}

/* ---------------- 清空触屏输入（暂停 / 死亡 / 失焦时调用） ---------------- */
function resetTouchInput() {
  look.id = null;
  stick.id = null;
  touchMove.x = 0; touchMove.y = 0; touchMove.sprint = false;
  mouse.left = false; mouse.right = false;
  keys['Space'] = false;
  if (el.fire) el.fire.classList.remove('pressed');
  if (el.jump) el.jump.classList.remove('pressed');
  if (el.reload) el.reload.classList.remove('pressed');
  if (el.grenade) el.grenade.classList.remove('pressed');
  if (el.switch) el.switch.classList.remove('pressed');
  if (el.ads) { el.ads.classList.remove('pressed'); el.ads.classList.remove('active'); }
  if (el.stick) el.stick.classList.remove('active');
  if (el.knob) el.knob.style.transform = 'translate(-50%, -50%)';
}

/* ---------------- 虚拟摇杆 ---------------- */
function applyStickPointer(e) {
  const dx = e.clientX - stick.cx, dy = e.clientY - stick.cy;
  const len = Math.hypot(dx, dy);
  const maxR = Math.max(1, stick.maxR);
  let nx = 0, ny = 0;
  if (len > 0.001) {
    const k = Math.min(1, len / maxR);
    nx = (dx / len) * k; ny = (dy / len) * k;
  }
  const mag = Math.hypot(nx, ny);
  let outMag = 0;
  if (mag > STICK_DEADZONE) {
    outMag = clamp((mag - STICK_DEADZONE) / (1 - STICK_DEADZONE), 0, 1);
    const ox = (nx / mag) * outMag, oy = (ny / mag) * outMag;
    touchMove.x = ox;
    touchMove.y = -oy; // 屏幕向上为前进
  } else {
    touchMove.x = 0; touchMove.y = 0;
  }
  touchMove.sprint = outMag > 0.92 && touchMove.y > 0.55;
  if (el.knob) {
    el.knob.style.transform = 'translate(calc(-50% + ' + (nx * maxR).toFixed(1) + 'px), calc(-50% + ' + (ny * maxR).toFixed(1) + 'px))';
  }
}
function bindStick() {
  const area = el.stick, base = el.stickBase;
  if (!area || !base) return;
  area.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (gameState !== 'playing' || dead || stick.id !== null) return;
    stick.id = e.pointerId;
    const rect = base.getBoundingClientRect();
    stick.cx = rect.left + rect.width / 2;
    stick.cy = rect.top + rect.height / 2;
    stick.maxR = rect.width * 0.30;
    try { area.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
    area.classList.add('active');
    applyStickPointer(e);
  });
  area.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stick.id) return;
    e.preventDefault();
    applyStickPointer(e);
  });
  const end = (e) => {
    if (e.pointerId !== stick.id) return;
    stick.id = null;
    touchMove.x = 0; touchMove.y = 0; touchMove.sprint = false;
    area.classList.remove('active');
    if (el.knob) el.knob.style.transform = 'translate(-50%, -50%)';
  };
  area.addEventListener('pointerup', end);
  area.addEventListener('pointercancel', end);
  area.addEventListener('lostpointercapture', end);
}

/* ---------------- 拖动屏幕转动视角 ---------------- */
function bindLook() {
  const canvas = renderer && renderer.domElement;
  if (!canvas) return;
  canvas.addEventListener('pointerdown', (e) => {
    if (!touchMode || gameState !== 'playing' || dead || look.id !== null) return;
    look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== look.id) return;
    if (!touchMode || gameState !== 'playing' || dead) { look.id = null; return; }
    const dx = e.clientX - look.x, dy = e.clientY - look.y;
    look.x = e.clientX; look.y = e.clientY;
    const sens = LOOK_BASE * sensitivity;
    player.yaw -= dx * sens;
    player.pitch = clamp(player.pitch - dy * sens, -1.45, 1.45);
    lookDelta.x += dx; lookDelta.y += dy;
    e.preventDefault();
  });
  const end = (e) => { if (e.pointerId === look.id) look.id = null; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('lostpointercapture', end);
}

/* ---------------- 动作按钮 ---------------- */
// 按住类按钮：按下触发 down，松开/取消/失焦触发 up
function bindHoldButton(btn, down, up) {
  if (!btn) return;
  let activeId = null;
  const release = (e) => {
    if (e && activeId !== null && e.pointerId !== activeId) return;
    activeId = null;
    btn.classList.remove('pressed');
    if (up) up();
  };
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (gameState !== 'playing') return;
    activeId = e.pointerId;
    try { btn.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
    btn.classList.add('pressed');
    if (down) down(e);
  });
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('lostpointercapture', release);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}
// 点按类按钮：按下立即触发一次，松开只做视觉反馈
function bindTapButton(btn, action) {
  if (!btn) return;
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (gameState !== 'playing') return;
    btn.classList.add('pressed');
    action(e);
  });
  const release = (e) => {
    e.preventDefault(); e.stopPropagation();
    btn.classList.remove('pressed');
  };
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('pointerleave', release);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}
function bindButtons() {
  // 开火：按住持续射击（自动武器连发，半自动武器受 semiLatch 限制只打一发）
  bindHoldButton(el.fire, () => { if (!dead) mouse.left = true; }, () => { mouse.left = false; });
  // 跳跃：按住 Space，由 player.jumpLatch 控制每次落地只跳一次
  bindHoldButton(el.jump, () => { if (!dead) keys['Space'] = true; }, () => { keys['Space'] = false; });
  // 瞄准 / 开镜：点按切换
  if (el.ads) {
    el.ads.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (gameState !== 'playing' || dead) return;
      mouse.right = !mouse.right;
      el.ads.classList.toggle('active', mouse.right);
      el.ads.classList.toggle('pressed', mouse.right);
    });
    const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
    el.ads.addEventListener('pointerup', stop);
    el.ads.addEventListener('pointercancel', stop);
    el.ads.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  bindTapButton(el.reload, () => { if (!dead) startReload(); });
  bindTapButton(el.grenade, () => { if (!dead) startGrenadeThrow(); });
  bindTapButton(el.switch, () => { if (!dead && weapons.length) switchWeapon((curWeapon + 1) % weapons.length); });
  // 暂停：直接调用 pauseGame，随后由 syncTouchUI 隐藏控件并清空输入
  if (el.pause) {
    el.pause.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (gameState !== 'playing') return;
      el.pause.classList.add('pressed');
      pauseGame();
    });
    const release = (e) => { e.preventDefault(); e.stopPropagation(); el.pause.classList.remove('pressed'); };
    el.pause.addEventListener('pointerup', release);
    el.pause.addEventListener('pointercancel', release);
    el.pause.addEventListener('contextmenu', (e) => e.preventDefault());
  }
}

/* ---------------- 初始化 ---------------- */
function initTouchControls() {
  if (_inited) return;
  _inited = true;
  touchPref = loadPref();
  el.ui = $('touchUI');
  el.rotateHint = $('rotateHint');
  el.stick = $('touchStick');
  el.stickBase = $('touchStickBase');
  el.knob = $('touchStickKnob');
  el.fire = $('tbtnFire');
  el.ads = $('tbtnAds');
  el.jump = $('tbtnJump');
  el.reload = $('tbtnReload');
  el.grenade = $('tbtnGrenade');
  el.switch = $('tbtnSwitch');
  el.pause = $('tbtnPause');
  bindStick();
  bindLook();
  bindButtons();
  // 菜单中的“触屏操作”按钮
  document.querySelectorAll('[data-role="touch"] .qbtn').forEach((b) => {
    b.addEventListener('click', () => setTouchPref(b.dataset.touch));
  });
  // 窗口尺寸 / 方向变化：更新竖屏提示（渲染尺寸由 main.js 的 resize 处理）
  window.addEventListener('resize', syncOrientationHint);
  window.addEventListener('orientationchange', () => setTimeout(syncOrientationHint, 120));
  // 失焦 / 切后台时清空触屏输入，避免卡住摇杆或按钮
  window.addEventListener('blur', () => { if (touchMode) resetTouchInput(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && touchMode) resetTouchInput(); });
  // 角色死亡时清空触屏输入
  updaters.push(() => {
    if (!dead || !touchMode) return;
    if (touchMove.x || touchMove.y || mouse.left || mouse.right || keys['Space'] || stick.id !== null || look.id !== null) resetTouchInput();
  });
  applyTouchMode();
}
