// 武器配置：四把虚构枪械的独立参数（射速、伤害、衰减、扩散、后坐力、弹药、瞄具）
import { t } from '../core/i18n.js';

export { WEAPON_DEFS };

const WEAPON_DEFS = [
  {
    id: 'ar', get name() { return t('weapon.ar.name'); }, get typeLabel() { return t('weapon.ar.type'); }, auto: true,
    rpm: 620, damage: 26, headMult: 2.2, falloffStart: 28, falloffEnd: 70, falloffMin: 0.55,
    spreadHip: 1.35, spreadAds: 0.22, spreadMove: 0.7, bloomPerShot: 0.32, bloomMax: 2.2, bloomDecay: 5.5,
    recoilPitch: 0.62, recoilYaw: 0.24, recoilKickPos: 0.045, recoilKickRot: 0.055,
    magSize: 30, reserveMax: 210, reloadTime: 2.15,
    pellets: 1, sight: 'reddot', adsFov: 48, adsZ: -0.2, noise: 46, flashScale: 0.36,
  },
  {
    id: 'smg', get name() { return t('weapon.smg.name'); }, get typeLabel() { return t('weapon.smg.type'); }, auto: true,
    rpm: 920, damage: 17, headMult: 1.9, falloffStart: 18, falloffEnd: 45, falloffMin: 0.45,
    spreadHip: 1.05, spreadAds: 0.3, spreadMove: 0.45, bloomPerShot: 0.2, bloomMax: 1.9, bloomDecay: 6.0,
    recoilPitch: 0.42, recoilYaw: 0.26, recoilKickPos: 0.035, recoilKickRot: 0.045,
    magSize: 32, reserveMax: 256, reloadTime: 1.95,
    pellets: 1, sight: 'holo', adsFov: 56, adsZ: -0.18, noise: 40, flashScale: 0.3,
  },
  {
    id: 'shotgun', get name() { return t('weapon.shotgun.name'); }, get typeLabel() { return t('weapon.shotgun.type'); }, auto: false, pump: true, shellReload: true,
    rpm: 70, damage: 13, headMult: 1.5, falloffStart: 10, falloffEnd: 32, falloffMin: 0.22,
    spreadHip: 4.2, spreadAds: 2.8, spreadMove: 0.6, bloomPerShot: 0.8, bloomMax: 2.5, bloomDecay: 4.0,
    recoilPitch: 1.9, recoilYaw: 0.5, recoilKickPos: 0.075, recoilKickRot: 0.09,
    magSize: 6, reserveMax: 48, reloadTime: 2.0, shellTime: 0.52, pumpTime: 0.62,
    pellets: 9, sight: 'bead', adsFov: 58, adsZ: -0.24, noise: 60, flashScale: 0.58,
  },
  {
    id: 'dmr', get name() { return t('weapon.dmr.name'); }, get typeLabel() { return t('weapon.dmr.type'); }, auto: false, scope: true,
    rpm: 210, damage: 68, headMult: 2.6, falloffStart: 55, falloffEnd: 120, falloffMin: 0.7,
    spreadHip: 2.2, spreadAds: 0.04, spreadMove: 1.0, bloomPerShot: 0.55, bloomMax: 1.6, bloomDecay: 4.5,
    recoilPitch: 1.25, recoilYaw: 0.3, recoilKickPos: 0.065, recoilKickRot: 0.075,
    magSize: 10, reserveMax: 80, reloadTime: 2.45,
    pellets: 1, sight: 'scope', adsFov: 20, adsZ: -0.16, noise: 65, flashScale: 0.42,
  },
];
