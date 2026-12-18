// 输入状态：键盘、鼠标按键、视角增量、指针锁定
export const keys = {};
export const mouse = { left: false, right: false };
export const lookDelta = { x: 0, y: 0 };
export let pointerLocked = false;

export function setPointerLocked(v) { pointerLocked = v; }
