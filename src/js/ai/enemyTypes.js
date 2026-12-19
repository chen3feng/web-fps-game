// 敌人类型配置：步枪兵、突击手、重装兵
import { t } from '../core/i18n.js';

export { ENEMY_TYPES };

const ENEMY_TYPES = {
  rifleman: {
    get name() { return t('enemy.rifleman.name'); }, hp: 100, speed: 3.1, sprintSpeed: 4.9, acc: 0.4,
    burstMin: 3, burstMax: 5, burstInterval: 0.115, burstCooldown: [1.1, 2.0], damage: 9,
    preferMin: 10, preferMax: 20, react: 0.55, fov: 0.32, score: 100,
    grenade: true, melee: false, scale: 1.0, gunSound: 'ar', cloth: 0x565c44, vest: 0x30342a, helmet: 0x363b31,
  },
  rusher: {
    get name() { return t('enemy.rusher.name'); }, hp: 78, speed: 4.7, sprintSpeed: 6.9, acc: 0.32,
    burstMin: 4, burstMax: 7, burstInterval: 0.085, burstCooldown: [0.8, 1.5], damage: 7,
    preferMin: 2.5, preferMax: 6, react: 0.32, fov: 0.38, score: 80,
    grenade: false, melee: true, scale: 0.96, gunSound: 'smg', cloth: 0x5a2c28, vest: 0x2a1d1b, helmet: 0x231a18,
  },
  heavy: {
    get name() { return t('enemy.heavy.name'); }, hp: 290, speed: 2.2, sprintSpeed: 2.9, acc: 0.4,
    burstMin: 9, burstMax: 14, burstInterval: 0.1, burstCooldown: [1.6, 2.6], damage: 8,
    preferMin: 8, preferMax: 15, react: 0.7, fov: 0.32, score: 200,
    grenade: true, melee: false, scale: 1.16, heavy: true, gunSound: 'ar', cloth: 0x2c3038, vest: 0x1b1e23, helmet: 0x1f2228,
  },
};
