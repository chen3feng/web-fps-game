// 通用工具函数：数学、随机、DOM 查询、帧率无关插值
export { $, PI, DEG, clamp, clamp01, lerp, smoothstep, damp, rand, randInt, choice, shuffle, tick, lerpAngle, dist2D };

const $ = (id) => document.getElementById(id);
const PI = Math.PI;
const DEG = PI / 180;
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const clamp01 = (v) => v < 0 ? 0 : (v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// 帧率无关的指数平滑
const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const choice = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
const tick = () => new Promise((r) => setTimeout(r, 0));
const lerpAngle = (a, b, t) => { let d = ((b - a + PI) % (PI * 2)) - PI; if (d < -PI) d += PI * 2; return a + d * t; };
const dist2D = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
