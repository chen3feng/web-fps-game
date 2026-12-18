// 场景动态实体列表与电线材质
import * as THREE from 'three';

export const fireSpots = [];   // 持续燃烧点（动态火焰 + 点光源 + 火焰声）
export const smokeStacks = []; // 持续冒烟点
export const barrels = [];     // 可引爆油桶

export const wireMat = new THREE.LineBasicMaterial({ color: 0x14161a });
export const wireMat2 = new THREE.LineBasicMaterial({ color: 0x1c1f24 });
