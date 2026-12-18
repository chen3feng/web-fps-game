// 引擎运行时全局状态（跨模块共享的可变引用）
export let maxAniso = 4;
export let renderer = null;
export let scene = null;
export let camera = null;
export let weaponScene = null;
export let weaponCamera = null;
export let gameTime = 0;

export const noAOObjects = [];   // 不参与 GTAO 遮蔽计算的物体（粒子、贴花、alphaTest 植被等）
export const updaters = [];      // 每帧更新回调
export const delayedCalls = [];  // 延迟调用（游戏时间）

export function setMaxAniso(v) { maxAniso = v; }
export function setRenderer(r) { renderer = r; }
export function setScene(s) { scene = s; }
export function setCamera(c) { camera = c; }
export function setWeaponScene(s, c) { weaponScene = s; weaponCamera = c; }
export function advanceGameTime(dt) { gameTime += dt; }
