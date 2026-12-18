// 可复现的伪随机数（用于世界生成，保证每次场景布局一致）
export { mulberry32, wrng, wrand, wchoice };

// 可复现的伪随机数（用于世界生成）
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const wrng = mulberry32(20261217);
const wrand = (a = 1, b) => b === undefined ? wrng() * a : a + wrng() * (b - a);
const wchoice = (arr) => arr[Math.floor(wrng() * arr.length)];
