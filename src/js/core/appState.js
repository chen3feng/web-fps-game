// 应用级状态：游戏流程状态与画质档位
export let gameState = 'loading'; // loading | menu | playing | paused | dead
export let quality = 'medium';

export function setGameState(s) { gameState = s; }
export function setQualityValue(q) { quality = q; }
