// 材质库：基于程序化 PBR 纹理创建全部场景材质
import * as THREE from 'three';
import { TEX } from './textures/pbr.js';
import { CTEX } from './textures/canvas.js';

export { M, pbrMat, initMaterials };

/* ============================================================================
 *  三、材质
 * ========================================================================== */
const M = {};
function pbrMat(tex, opts = {}) {
  const m = new THREE.MeshStandardMaterial({
    map: tex.map, normalMap: tex.normalMap, roughnessMap: tex.roughnessMap,
    color: opts.color ?? 0xffffff,
    roughness: opts.roughness ?? 1.0,
    metalness: opts.metalness ?? 0.0,
    envMapIntensity: opts.envMapIntensity ?? 1.0,
    side: opts.side ?? THREE.FrontSide,
  });
  if (opts.normalScale) m.normalScale.set(opts.normalScale, opts.normalScale);
  m.userData.tile = opts.tile ?? 0.3;
  if (opts.name) m.name = opts.name;
  return m;
}
function initMaterials() {
  M.concrete = pbrMat(TEX.concrete, { color: 0xd6d2ca, tile: 0.22, name: 'concrete' });
  M.concreteDark = pbrMat(TEX.concrete, { color: 0x8d8a84, tile: 0.22, name: 'concreteDark' });
  M.sidewalk = pbrMat(TEX.concrete, { color: 0xb9b5ad, tile: 0.34, name: 'sidewalk' });
  M.brick = pbrMat(TEX.brick, { color: 0xffffff, tile: 0.34, name: 'brick' });
  M.brickDark = pbrMat(TEX.brick, { color: 0x9c8b85, tile: 0.34, name: 'brickDark' });
  M.plaster = pbrMat(TEX.plaster, { color: 0xf0ece4, tile: 0.2, name: 'plaster' });
  M.plasterWarm = pbrMat(TEX.plaster, { color: 0xe8c9a2, tile: 0.2, name: 'plasterWarm' });
  M.plasterGrey = pbrMat(TEX.plaster, { color: 0xa9a9a4, tile: 0.2, name: 'plasterGrey' });
  M.asphalt = pbrMat(TEX.asphalt, { color: 0xffffff, tile: 0.15, name: 'asphalt' });
  M.dirt = pbrMat(TEX.dirt, { color: 0xffffff, tile: 0.11, name: 'dirt' });
  M.rust = pbrMat(TEX.metalRust, { color: 0xb0a89e, tile: 0.38, metalness: 0.35, name: 'rust' });
  M.rustDark = pbrMat(TEX.metalRust, { color: 0x6a625a, tile: 0.38, metalness: 0.4, name: 'rustDark' });
  M.metal = pbrMat(TEX.metalPaint, { color: 0x6a7078, tile: 0.4, metalness: 0.72, name: 'metal' });
  M.metalDark = pbrMat(TEX.metalPaint, { color: 0x2b2e33, tile: 0.4, metalness: 0.78, name: 'metalDark' });
  M.metalLight = pbrMat(TEX.metalPaint, { color: 0x9aa0a6, tile: 0.4, metalness: 0.65, name: 'metalLight' });
  M.corrugated = pbrMat(TEX.corrugated, { color: 0xffffff, tile: 0.32, metalness: 0.45, name: 'corrugated' });
  M.corrugatedRust = pbrMat(TEX.corrugated, { color: 0xc08a66, tile: 0.32, metalness: 0.3, name: 'corrugatedRust' });
  M.corrugatedBlue = pbrMat(TEX.corrugated, { color: 0x7f9cb4, tile: 0.32, metalness: 0.4, name: 'corrugatedBlue' });
  M.wood = pbrMat(TEX.wood, { color: 0xffffff, tile: 0.55, name: 'wood' });
  M.woodDark = pbrMat(TEX.wood, { color: 0x8f6c4a, tile: 0.55, name: 'woodDark' });
  M.sandbag = pbrMat(TEX.sandbag, { color: 0xffffff, tile: 0.85, name: 'sandbag' });
  M.roof = pbrMat(TEX.roof, { color: 0xffffff, tile: 0.24, name: 'roof' });
  M.rubber = pbrMat(TEX.rubber, { color: 0xffffff, tile: 0.6, name: 'rubber' });
  M.fabric = pbrMat(TEX.fabric, { color: 0xffffff, tile: 0.5, name: 'fabric' });
  M.glass = new THREE.MeshStandardMaterial({ color: 0x1c2a38, metalness: 0.95, roughness: 0.05, envMapIntensity: 1.8, name: 'glass' });
  M.glassWarm = new THREE.MeshStandardMaterial({ color: 0x3a2c1c, metalness: 0.9, roughness: 0.08, envMapIntensity: 1.5, name: 'glassWarm' });
  M.glassDark = new THREE.MeshStandardMaterial({ color: 0x05070a, metalness: 0.1, roughness: 0.75, name: 'glassDark' });
  M.whiteLine = new THREE.MeshStandardMaterial({ color: 0xd9d2c0, roughness: 0.82, name: 'whiteLine' });
  M.yellowLine = new THREE.MeshStandardMaterial({ color: 0xc99a2e, roughness: 0.82, name: 'yellowLine' });
  M.black = new THREE.MeshStandardMaterial({ color: 0x0a0b0c, roughness: 0.95, name: 'black' });
  M.blackMetal = new THREE.MeshStandardMaterial({ color: 0x17191c, metalness: 0.7, roughness: 0.45, name: 'blackMetal' });
  M.brass = new THREE.MeshStandardMaterial({ color: 0xb8933f, metalness: 0.9, roughness: 0.32, name: 'brass' });
  M.copper = new THREE.MeshStandardMaterial({ color: 0x9a5a3a, metalness: 0.85, roughness: 0.4, name: 'copper' });
  M.shutter = new THREE.MeshStandardMaterial({ map: CTEX.shutter, metalness: 0.55, roughness: 0.6, name: 'shutter' });
  M.shutter.userData.tile = 0.55;
  M.awning = new THREE.MeshStandardMaterial({ map: CTEX.awning, roughness: 0.85, name: 'awning', side: THREE.DoubleSide });
  M.awning.userData.tile = 0.45;
  M.hazard = new THREE.MeshStandardMaterial({ map: CTEX.hazard, roughness: 0.6, metalness: 0.2, name: 'hazard' });
  M.hazard.userData.tile = 0.5;
  M.ember = new THREE.MeshStandardMaterial({ color: 0x1a0d08, emissive: 0xff5a1a, emissiveIntensity: 2.2, roughness: 0.9, name: 'ember' });

  // 集装箱配色
  const containerCols = {
    cRed: 0xa8342a, cBlue: 0x2e5a7a, cGreen: 0x3a6a4a, cYellow: 0xc49a32,
    cTeal: 0x2f6f6a, cOrange: 0xb55a24, cGrey: 0x7a7d80, cWhite: 0xb8b4a8,
  };
  M.containers = {};
  for (const k in containerCols) {
    const m = pbrMat(TEX.metalRust, { color: containerCols[k], tile: 0.36, metalness: 0.32, name: 'container_' + k });
    M.containers[k] = m;
  }
  // 车漆配色
  const carCols = { red: 0x9a2a22, blue: 0x274a6a, white: 0xb9b5aa, grey: 0x5a5e63, green: 0x3d5a45, yellow: 0xb08a2a, burnt: 0x2a2420 };
  M.cars = {};
  for (const k in carCols) {
    M.cars[k] = pbrMat(TEX.metalPaint, { color: carCols[k], tile: 0.55, metalness: k === 'burnt' ? 0.2 : 0.55, roughness: k === 'burnt' ? 1.0 : 0.9, name: 'car_' + k });
  }
  // 可被引爆的红油桶
  M.explosiveBarrel = new THREE.MeshStandardMaterial({
    color: 0xb0231c, map: TEX.metalPaint.map, normalMap: TEX.metalPaint.normalMap, roughnessMap: TEX.metalPaint.roughnessMap,
    metalness: 0.45, roughness: 1.0, emissive: 0x220000, emissiveIntensity: 0.6, name: 'explosiveBarrel',
  });
  M.explosiveBarrel.userData.tile = 0.8;
  M.barrelBand = new THREE.MeshStandardMaterial({ color: 0xd8a51e, roughness: 0.6, metalness: 0.3, name: 'barrelBand' });

  // 草丛 / 铁丝网（alphaTest，不参与 AO / 阴影）
  M.grass = new THREE.MeshStandardMaterial({
    map: CTEX.grass, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.95,
    color: 0xb8a878, name: 'grass',
  });
  M.grass.userData.noShadow = true;
  M.fence = new THREE.MeshStandardMaterial({
    map: CTEX.fence, alphaTest: 0.35, side: THREE.DoubleSide, metalness: 0.4, roughness: 0.6,
    color: 0x9aa0a6, name: 'fence',
  });
  M.fence.userData.noShadow = true;
  M.fence.userData.tile = 0.7;

  // 霓虹招牌
  const makeNeonMat = (tex, intensity = 2.4) => {
    const m = new THREE.MeshStandardMaterial({
      map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: intensity,
      color: 0x0a0a0a, roughness: 0.5, metalness: 0.1,
    });
    m.userData.neonBase = intensity;
    return m;
  };
  M.neonShop = makeNeonMat(CTEX.signs.shop, 2.2);
  M.neonBar = makeNeonMat(CTEX.signs.bar, 2.8);
  M.neonGas = makeNeonMat(CTEX.signs.gas, 2.0);
  M.signFactory = new THREE.MeshStandardMaterial({ map: CTEX.signs.factory, roughness: 0.75, metalness: 0.2 });
  M.signFactory.userData.tile = 1;
  M.neonMaterials = [M.neonShop, M.neonBar, M.neonGas];
}
