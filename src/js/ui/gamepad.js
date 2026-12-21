// 手柄支持：轮询 Gamepad API（标准映射），映射为移动、视角、射击、瞄准、跳跃与动作按键
// 手柄无需指针锁定；连接 / 断开时自动切换输入状态并更新菜单中的手柄按键提示。
import { clamp } from '../core/utils.js';
import { gameState } from '../core/appState.js';
import { lookDelta, padMove, pad, setPadConnected } from '../core/inputState.js';
import { player, dead, respawnPlayer } from '../gameplay/player.js';
import { weapons, curWeapon, switchWeapon, startReload, startGrenadeThrow } from '../weapons/weaponSystem.js';
import { sensitivity } from './settings.js';
import { startGame, pauseGame, resumeGame } from './menus.js';

export { initGamepad, updateGamepad, isGamepadConnected };

const DEADZONE = 0.18;          // 摇杆径向死区
const TRIGGER_THRESHOLD = 0.35; // 扳机按下阈值（模拟量）
const LOOK_YAW_SPEED = 2.6;     // 灵敏度为 1 时右摇杆满偏的偏航角速度（弧度 / 秒）
const LOOK_PITCH_SPEED = 1.9;   // 灵敏度为 1 时右摇杆满偏的俯仰角速度（弧度 / 秒）

let _inited = false;
let _connected = false;
let prevPressed = [];

/* ---------------- 连接检测 ---------------- */
function getGamepads() {
  if (!navigator.getGamepads) return [];
  const list = navigator.getGamepads();
  const out = [];
  for (let i = 0; i < list.length; i++) {
    if (list[i] && list[i].connected) out.push(list[i]);
  }
  return out;
}
function isGamepadConnected() { return _connected; }
function setConnected(on) {
  if (on === _connected) return;
  _connected = on;
  setPadConnected(on);
  document.body.classList.toggle('gamepad-connected', on);
  if (!on) clearPadState();
}
function clearPadState() {
  padMove.x = 0; padMove.y = 0; padMove.sprint = false;
  pad.fire = false; pad.ads = false; pad.jump = false;
  prevPressed = [];
}
function initGamepad() {
  if (_inited) return;
  _inited = true;
  window.addEventListener('gamepadconnected', (e) => {
    setConnected(true);
    console.log('[灰烬镇] 手柄已连接:', e.gamepad && e.gamepad.id);
  });
  window.addEventListener('gamepaddisconnected', () => {
    const pads = getGamepads();
    if (!pads.length) {
      setConnected(false);
      console.log('[灰烬镇] 手柄已断开');
    }
  });
  setConnected(getGamepads().length > 0);
}

/* ---------------- 摇杆处理 ---------------- */
// 返回径向死区归一化后的方向与模长：x/y 为 -1..1（已含模长），mag 为 0..1
function readStick(gp, xAxis, yAxis) {
  const axes = gp.axes || [];
  const x = axes[xAxis] || 0;
  const y = axes[yAxis] || 0;
  const len = Math.hypot(x, y);
  if (len <= DEADZONE) return { x: 0, y: 0, mag: 0 };
  const mag = clamp((len - DEADZONE) / (1 - DEADZONE), 0, 1);
  return { x: (x / len) * mag, y: (y / len) * mag, mag };
}

/* ---------------- 每帧更新（由主循环调用） ---------------- */
function updateGamepad(dt) {
  if (!_inited) return;
  const pads = getGamepads();
  if (!pads.length) {
    if (_connected) setConnected(false);
    else clearPadState();
    return;
  }
  if (!_connected) setConnected(true);

  const gp = pads[0];
  const buttons = gp.buttons || [];
  const cur = [];
  for (let i = 0; i < buttons.length; i++) {
    const b = buttons[i];
    cur[i] = !!(b && (b.pressed || b.value > 0.5));
  }
  const edge = (i) => !!cur[i] && !prevPressed[i];
  const val = (i) => (buttons[i] ? (buttons[i].value || 0) : 0);
  const finish = () => { prevPressed = cur; };
  const releaseInputs = () => {
    padMove.x = 0; padMove.y = 0; padMove.sprint = false;
    pad.fire = false; pad.ads = false; pad.jump = false;
  };

  // Start / Menu：主菜单开始、游戏中暂停、暂停中继续
  if (edge(9)) {
    if (gameState === 'playing') pauseGame();
    else if (gameState === 'paused') resumeGame();
    else if (gameState === 'menu') startGame();
    releaseInputs();
    finish();
    return;
  }
  if (gameState === 'menu') {
    // 主菜单按 A 也可开始游戏
    if (edge(0)) startGame();
    releaseInputs();
    finish();
    return;
  }
  if (gameState !== 'playing') {
    releaseInputs();
    finish();
    return;
  }
  if (dead) {
    releaseInputs();
    if (edge(0)) respawnPlayer(); // 阵亡时按 A 立即重生
    finish();
    return;
  }

  // 左摇杆：移动（上为负，取反为前进）；推到底或按下 L3 自动奔跑
  const ls = readStick(gp, 0, 1);
  padMove.x = ls.x;
  padMove.y = -ls.y;
  padMove.sprint = (ls.mag > 0.92 && padMove.y > 0.55) || !!cur[10];

  // 右摇杆：视角（轻微曲线，小幅偏移更精细）
  const rs = readStick(gp, 2, 3);
  if (rs.mag > 0) {
    const k = Math.pow(rs.mag, 0.7);
    const lx = rs.x * k, ly = rs.y * k;
    const sens = sensitivity;
    player.yaw -= lx * LOOK_YAW_SPEED * sens * dt;
    player.pitch = clamp(player.pitch - ly * LOOK_PITCH_SPEED * sens * dt, -1.45, 1.45);
    // 供武器惯性摆动使用（与鼠标位移同单位换算）
    lookDelta.x += lx * 240 * dt;
    lookDelta.y += ly * 240 * dt;
  }

  // 扳机：RT 开火、LT 瞄准（模拟量 + 数字按键都支持）
  pad.fire = val(7) > TRIGGER_THRESHOLD || !!cur[7];
  pad.ads = val(6) > TRIGGER_THRESHOLD || !!cur[6];
  // A 跳跃（按住，由 player.jumpLatch 控制每次落地只跳一次）
  pad.jump = !!cur[0];

  // 动作按键（按下沿触发）
  if (edge(1)) startGrenadeThrow();            // B / ○：手雷
  if (edge(2)) startReload();                  // X / □：换弹
  if (edge(3) || edge(5) || edge(15)) {        // Y / △、RB、十字键右：下一把武器
    if (weapons.length) switchWeapon((curWeapon + 1) % weapons.length);
  }
  if (edge(4) || edge(14)) {                   // LB、十字键左：上一把武器
    if (weapons.length) switchWeapon((curWeapon - 1 + weapons.length) % weapons.length);
  }

  finish();
}
