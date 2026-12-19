// 输入状态：键盘、鼠标按键、视角增量、指针锁定、触屏虚拟输入
export const keys = {};
export const mouse = { left: false, right: false };
export const lookDelta = { x: 0, y: 0 };
export let pointerLocked = false;
export let touchDevice = false; // 设备是否具备触摸输入能力
export let touchMode = false;   // 是否启用触屏操作层（虚拟摇杆与触屏按钮）
// 虚拟摇杆输出：x 右为正、y 前为正，模长 0..1；sprint 表示摇杆推到底自动奔跑
export const touchMove = { x: 0, y: 0, sprint: false };

export function setPointerLocked(v) { pointerLocked = v; }
export function setTouchDevice(v) { touchDevice = !!v; }
export function setTouchMode(v) { touchMode = !!v; }
