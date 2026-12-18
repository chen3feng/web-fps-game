// 对局数据：得分/击杀/波次统计、当前波次、玩家出生点
export { game, wave, setWave, spawnPoints };

const game = {
  score: 0, kills: 0, wave: 0, waveState: 'idle', waveTotal: 0, waveKilled: 0,
  spawnQueue: [], spawnTimer: 0, waveClearedT: 0,
  multiKill: 0, lastKillTime: -100, artilleryCount: 0,
  startDelay: 0, shotsFired: 0,
};
let wave = 1; // 供敌人 AI 读取的当前波次（与 game.wave 同步）
function setWave(n) { wave = n; }

const spawnPoints = [
  { x: 12, z: 19 }, { x: -18, z: 8 }, { x: 12, z: 12 }, { x: -8, z: 34 },
  { x: 34, z: 4 }, { x: 18, z: -12 }, { x: -44, z: 4 }, { x: 46, z: 34 },
  { x: -4, z: -26 }, { x: 58, z: 4 }, { x: -30, z: 16 }, { x: 30, z: 46 },
  { x: -60, z: 40 }, { x: 10, z: 62 }, { x: -10, z: -6 }, { x: 40, z: -6 },
];
