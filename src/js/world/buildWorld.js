// 世界搭建主函数：地面道路、围墙、四大区域、街道设施、动态环境元素
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PI } from '../core/utils.js';
import { wrand } from '../core/rng.js';
import { MAP_HALF } from '../core/config.js';
import { scene, noAOObjects, updaters, gameTime } from '../core/state.js';
import { M } from '../materials.js';
import { CTEX } from '../textures/canvas.js';
import { beginBatch, SB, addBox, addCyl, addPlane, addTorus } from './geometry.js';
import { colliders, addCollider, circleFree } from './collision.js';
import { fireSpots, smokeStacks, barrels, wireMat, wireMat2 } from './worldState.js';
import {
  addBuilding, addFactory, addSmokestack, addStorageTank, addPipeRack,
} from './buildings.js';
import {
  addContainer, addCar, addBarrier, addSandbagLine, addUtilityPole, addWire, addStreetLamp,
  addTireStack, addCrate, addPallet, addTrashBin, addRubble, addPuddle, addFenceLine,
  addGraffiti, addSignPlane, addExplosiveBarrel, addBurningDrum,
} from './props.js';

export { buildWorld };

/* ---------------- 世界搭建主函数 ---------------- */
function buildWorld() {
  // 补充材质
  M.puddle = new THREE.MeshStandardMaterial({ color: 0x0c1217, roughness: 0.03, metalness: 0.92, envMapIntensity: 1.8, name: 'puddle' });
  M.puddle.userData.noShadow = true;
  M.lampGlow = new THREE.MeshStandardMaterial({ color: 0x4a3a22, emissive: 0xffc888, emissiveIntensity: 1.8, roughness: 0.4, name: 'lampGlow' });
  M.tailLight = new THREE.MeshStandardMaterial({ color: 0x3a0808, emissive: 0xff2010, emissiveIntensity: 1.4, roughness: 0.4, name: 'tailLight' });
  M.graffiti = CTEX.graffiti.map(t => {
    const gm = new THREE.MeshStandardMaterial({
      map: t, transparent: true, alphaTest: 0.04, roughness: 0.92, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    gm.userData.noShadow = true;
    return gm;
  });

  beginBatch();

  /* ---- 地面与道路 ---- */
  addPlane(M.dirt, 0, 0, 0, 150, 150, { rx: -PI / 2, uv: [150 * 0.11, 150 * 0.11] });
  // 主干道（X 向）与支路（Z 向，避开路口重叠）
  addPlane(M.asphalt, 0, 0.012, 0, 150, 10.5, { rx: -PI / 2, uv: [150 * 0.15, 10.5 * 0.15] });
  addPlane(M.asphalt, 0, 0.012, -40.1, 10.5, 69.8, { rx: -PI / 2, uv: [10.5 * 0.15, 69.8 * 0.15] });
  addPlane(M.asphalt, 0, 0.012, 40.1, 10.5, 69.8, { rx: -PI / 2, uv: [10.5 * 0.15, 69.8 * 0.15] });
  // 人行道（抬高 8cm，不参与碰撞）
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) {
    addBox(M.sidewalk, sx * 40.1, 0.04, sz * 6.45, 69.8, 0.08, 2.6, { uv: [24, 0.9] });
    addBox(M.sidewalk, sx * 6.45, 0.04, sz * 40.1, 2.6, 0.08, 69.8, { uv: [0.9, 24] });
    addBox(M.sidewalk, sx * 6.45, 0.04, sz * 6.45, 2.6, 0.08, 2.6, { uv: [0.9, 0.9] });
  }
  // 车道标线
  for (let px = -72; px <= 72; px += 7) {
    if (Math.abs(px) < 7) continue;
    addBox(M.yellowLine, px, 0.024, 0, 3.0, 0.012, 0.16);
    addBox(M.yellowLine, 0, 0.024, px, 0.16, 0.012, 3.0);
  }
  for (let pz = -72; pz <= 72; pz += 7) {
    if (Math.abs(pz) < 7) continue;
    addBox(M.yellowLine, 0, 0.024, pz, 0.16, 0.012, 3.0);
  }
  // 斑马线
  for (let i = -4; i <= 4; i++) {
    addBox(M.whiteLine, -8.6, 0.024, i * 1.05, 2.0, 0.012, 0.55);
    addBox(M.whiteLine, 8.6, 0.024, i * 1.05, 2.0, 0.012, 0.55);
    addBox(M.whiteLine, i * 1.05, 0.024, -8.6, 0.55, 0.012, 2.0);
    addBox(M.whiteLine, i * 1.05, 0.024, 8.6, 0.55, 0.012, 2.0);
  }
  // 停止线
  addBox(M.whiteLine, -7.4, 0.024, -2.6, 0.35, 0.012, 4.6);
  addBox(M.whiteLine, 7.4, 0.024, 2.6, 0.35, 0.012, 4.6);

  /* ---- 四周围墙 + 带刺铁丝网 ---- */
  const WH = 4.8, WT = 0.6;
  addBox(M.concreteDark, 0, WH / 2, -MAP_HALF + 0.3, 150, WH, WT);
  addBox(M.concreteDark, 0, WH / 2, MAP_HALF - 0.3, 150, WH, WT);
  addBox(M.concreteDark, -MAP_HALF + 0.3, WH / 2, 0, WT, WH, 150);
  addBox(M.concreteDark, MAP_HALF - 0.3, WH / 2, 0, WT, WH, 150);
  addCollider(0, -MAP_HALF + 0.3, 150, WT, WH, 'concrete', { kind: 'wall' });
  addCollider(0, MAP_HALF - 0.3, 150, WT, WH, 'concrete', { kind: 'wall' });
  addCollider(-MAP_HALF + 0.3, 0, WT, 150, WH, 'concrete', { kind: 'wall' });
  addCollider(MAP_HALF - 0.3, 0, WT, 150, WH, 'concrete', { kind: 'wall' });
  // 墙顶压顶与立柱
  for (let p = -70; p <= 70; p += 10) {
    addBox(M.concrete, p, WH + 0.12, -MAP_HALF + 0.3, 1.0, 5.5, 1.0);
    addBox(M.concrete, p, WH + 0.12, MAP_HALF - 0.3, 1.0, 5.5, 1.0);
    addBox(M.concrete, -MAP_HALF + 0.3, WH + 0.12, p, 1.0, 5.5, 1.0);
    addBox(M.concrete, MAP_HALF - 0.3, WH + 0.12, p, 1.0, 5.5, 1.0);
  }
  for (const s of [-1, 1]) {
    addBox(M.concrete, 0, WH + 0.08, s * (MAP_HALF - 0.3), 150, 0.16, 0.85);
    addBox(M.concrete, s * (MAP_HALF - 0.3), WH + 0.08, 0, 0.85, 0.16, 150);
  }
  // 铁丝网卷（螺旋环）+ 纵向铁丝
  for (const s of [-1, 1]) {
    for (let p = -73; p <= 73; p += 1.35) {
      addTorus(M.metalDark, p, WH + 0.75, s * (MAP_HALF - 0.3), 0.42, 0.018, { ry: PI / 2, rz: wrand(-0.25, 0.25) });
      addTorus(M.metalDark, s * (MAP_HALF - 0.3), WH + 0.75, p, 0.42, 0.018, { ry: 0, rx: wrand(-0.25, 0.25) });
    }
    for (const yy of [WH + 0.45, WH + 0.8, WH + 1.15]) {
      addBox(M.metalDark, 0, yy, s * (MAP_HALF - 0.3), 150, 0.025, 0.025);
      addBox(M.metalDark, s * (MAP_HALF - 0.3), yy, 0, 0.025, 0.025, 150);
    }
  }

  /* ---- 西北：工厂区 ---- */
  addFactory();
  // 附属办公楼
  addBuilding({ x: -57, z: -20, w: 10, d: 8, h: 4.2, mat: M.plasterGrey, trim: M.concreteDark, floors: 1, doorFace: 0, spacing: 2.8, winW: 1.3, winH: 1.2, acUnits: 1, groundSkip: false });
  // 烟囱
  addSmokestack(-62, -34, 2.7, 1.8, 32);
  addSmokestack(-65, -53, 2.3, 1.6, 28);
  // 储罐
  addStorageTank(-16, -60, 4.0, 8.5);
  addStorageTank(-29, -65, 3.4, 7.5);
  addStorageTank(-40, -63, 2.6, 6.0);
  // 管廊
  addPipeRack(-36, -8, -54);
  // 厂区废料与油桶
  addRubble(-54, -16, 8);
  addRubble(-22, -27, 7);
  addCrate(-46, -22.5, 1.1, 0.2);
  addCrate(-44.7, -22.6, 1.0, -0.1);
  addCrate(-45.4, -23.7, 1.0, 0.4);
  addPallet(-41, -21, 0.3);
  addPallet(-38, -22.2, 1.2);

  /* ---- 东北：集装箱堆场 ---- */
  // 围栏（西侧与南侧留出入口）
  addFenceLine(12, -70, 12, -30);
  addFenceLine(12, -22, 12, -10);
  addFenceLine(12, -10, 24, -10);
  addFenceLine(34, -10, 70, -10);
  addFenceLine(12, -70, 70, -70);
  addFenceLine(70, -70, 70, -10);
  const ckeys = ['cRed', 'cBlue', 'cGreen', 'cYellow', 'cTeal', 'cOrange', 'cGrey', 'cWhite'];
  const layout = [
    [22, -20, 0, 0, 1], [31, -20, 0, 1, 2], [40, -20, 0, 2, 1],
    [20, -29, 0, 3, 1], [29, -29, 0, 4, 1], [38, -29, 0, 5, 2], [47, -29, 0, 6, 1],
    [25, -38, 0, 7, 1], [34, -38, 0, 0, 1], [43, -38, 0, 1, 1], [52, -38, 0, 2, 2],
    [18, -47, 0, 3, 1], [27, -47, 0, 4, 1], [36, -47, 0, 5, 1], [45, -47, 0, 6, 1], [54, -47, 0, 7, 1],
    [23, -56, 0, 0, 1], [32, -56, 0, 1, 2], [41, -56, 0, 2, 1], [50, -56, 0, 3, 1], [59, -56, 0, 4, 1],
    [30, -65, 0, 5, 1], [44, -65, 0, 6, 1], [58, -65, 0, 7, 1],
    [64, -34, PI / 2, 0, 1], [64, -44, PI / 2, 1, 1], [64, -24, PI / 2, 2, 1],
    [15, -58, PI / 2, 3, 1],
  ];
  for (const [cx, cz, ry, ci, lv] of layout) addContainer(cx, cz, ry, M.containers[ckeys[ci]], lv);
  addTireStack(16.5, -13.5, 4);
  addTireStack(52, -14.5, 3);
  addTireStack(66, -56, 4);
  addCrate(14.5, -25, 1.1, 0.2);
  addCrate(16, -26.2, 1.0, -0.3);
  addCrate(60, -12.5, 1.0, 0.1);
  addPallet(18, -12.2, 0.2);
  addPallet(42, -13, 1.0);

  /* ---- 西南：居民街区 ---- */
  addBuilding({
    x: -34, z: 32, w: 24, d: 16, h: 15, mat: M.brick, trim: M.concrete, floors: 5,
    doorFace: 1, spacing: 3.2, waterTank: [-40, 34.5], fireEscape: { face: 1, u: 3.5 }, acUnits: 4,
  });
  addBuilding({
    x: -58, z: 52, w: 18, d: 22, h: 12, mat: M.plasterWarm, trim: M.concrete, floors: 4,
    doorFace: 2, spacing: 3.1, waterTank: [-62, 55], acUnits: 3,
  });
  addBuilding({
    x: -30, z: 58, w: 26, d: 12, h: 8.5, mat: M.plaster, trim: M.concrete, floors: 2,
    doorFace: 1, spacing: 3.4, groundSkip: false, acUnits: 2,
  });
  addBuilding({
    x: -62, z: 22, w: 12, d: 10, h: 7, mat: M.brickDark, trim: M.concreteDark, floors: 2,
    doorFace: 2, spacing: 3.0, acUnits: 1,
  });
  // 商铺卷帘门、遮阳篷、霓虹招牌（面向北侧街道）
  for (const sx of [-40, -30, -20]) {
    addBox(M.shutter, sx, 1.62, 51.93, 4.7, 3.05, 0.12);
    addBox(M.metalDark, sx, 3.32, 51.88, 5.1, 0.32, 0.3);
    addBox(M.awning, sx, 3.55, 51.15, 5.2, 0.08, 1.7, { rx: -0.38, uv: [3.2, 1.0] });
    addBox(M.metalDark, sx, 3.78, 51.98, 5.2, 0.08, 0.08);
    addBox(M.metalDark, sx - 2.5, 3.62, 51.15, 0.05, 0.05, 1.7);
    addBox(M.metalDark, sx + 2.5, 3.62, 51.15, 0.05, 0.05, 1.7);
  }
  addBox(M.metalDark, -30, 5.5, 51.98, 10.6, 3.5, 0.16);
  addSignPlane(M.neonShop, -30, 5.5, 51.86, 10.0, 3.1, PI);
  // 酒吧霓虹招牌（小型砖楼东侧）
  addBox(M.metalDark, -55.9, 4.5, 22, 0.16, 1.8, 4.6);
  addSignPlane(M.neonBar, -55.78, 4.5, 22, 4.2, 1.45, PI / 2);
  // 居民区杂物
  addTrashBin(-26, 51.5); addTrashBin(-25.1, 51.7, M.rustDark); addTrashBin(-47.5, 43, M.rustDark);
  addTrashBin(14, 56); addTrashBin(40, 36); addTrashBin(-10, 26);
  addCrate(-12, 13, 1.0, 0.2); addCrate(-11.2, 14.3, 1.0, -0.3); addCrate(-13.2, 14.2, 1.1, 0.5);
  addPallet(-16, 16, 0.4); addPallet(11, 46, 0.9); addPallet(-52, 64, 0.2);
  addTireStack(-12, 44, 3);
  addRubble(-45, 44, 9); addRubble(-66, 34, 8); addRubble(-26, 47, 6);
  addGraffiti(1, -38, 1.9, 51.94, 5.2, 2.5, PI);
  addGraffiti(2, -46.06, 2.2, 30, 5.2, 2.5, -PI / 2);

  /* ---- 东南：加油站废墟 ---- */
  // 顶棚与立柱
  const cols = [[22, 22], [38, 22], [22, 34], [38, 34]];
  for (const [cx, cz] of cols) {
    if (cx === 38 && cz === 34) {
      addBox(M.concreteDark, cx, 2.6, cz, 0.5, 5.3, 0.5, { rz: 0.16 });
    } else {
      addBox(M.concreteDark, cx, 2.6, cz, 0.5, 5.3, 0.5);
    }
    addBox(M.concrete, cx, 0.2, cz, 0.8, 0.4, 0.8);
    addCollider(cx, cz, 0.7, 0.7, 5.4, 'concrete', { kind: 'column' });
  }
  addBox(M.concreteDark, 30, 5.55, 28, 18.5, 0.55, 14.5);
  addBox(M.rust, 30, 5.2, 28, 18.8, 0.18, 14.8);
  addBox(M.concrete, 30, 5.92, 28, 18.9, 0.2, 14.9);
  addBox(M.metalDark, 30, 6.15, 20.95, 8.6, 2.7, 0.18);
  addSignPlane(M.neonGas, 30, 6.15, 20.82, 8.0, 2.4, PI);
  // 加油岛与油泵
  for (const px of [24, 30, 36]) {
    addBox(M.concrete, px, 0.12, 28, 1.4, 0.24, 3.6);
    addBox(M.metalDark, px, 1.0, 28, 0.78, 1.55, 0.56);
    addBox(M.metalLight, px, 1.82, 28, 0.9, 0.12, 0.66);
    addBox(M.glassDark, px, 1.32, 28.3, 0.5, 0.36, 0.03);
    addBox(M.glassDark, px, 1.32, 27.7, 0.5, 0.36, 0.03);
    addCyl(M.rubber, px + 0.46, 0.9, 28.3, 0.045, 0.045, 0.9, 6, { rz: 0.25 });
    addCyl(M.rubber, px - 0.46, 0.9, 27.7, 0.045, 0.045, 0.9, 6, { rz: -0.25 });
    addBox(M.hazard, px, 0.3, 28, 0.9, 0.1, 0.8, { uv: [1, 0.3] });
    addCollider(px, 28, 1.5, 3.7, 1.9, 'metal', { kind: 'pump' });
  }
  addBuilding({
    x: 46, z: 42, w: 14, d: 10, h: 5.5, mat: M.plasterGrey, trim: M.concrete, floors: 1,
    doorFace: 3, spacing: 3.4, winW: 1.3, winH: 1.4, acUnits: 1, windowTypes: ['broken', 'broken', 'boarded', 'glass'],
  });
  addSignPlane(M.neonGas, 38.86, 4.35, 42, 4.6, 1.5, -PI / 2);
  addBox(M.metalDark, 38.98, 4.35, 42, 0.16, 1.8, 5.0);
  addBuilding({
    x: 60, z: 58, w: 20, d: 16, h: 12, mat: M.brick, trim: M.concrete, floors: 4,
    doorFace: 3, spacing: 3.2, waterTank: [66, 62], acUnits: 3,
  });
  addBuilding({
    x: 64, z: 26, w: 14, d: 12, h: 9, mat: M.plasterWarm, trim: M.concrete, floors: 3,
    doorFace: 3, spacing: 3.0, acUnits: 2,
  });
  addRubble(48, 36, 9); addRubble(52, 10, 8); addRubble(68, 44, 7);
  addCrate(42, 16, 1.0, 0.3); addCrate(43.2, 16.6, 1.0, -0.2);
  addPallet(44, 15, 0.5);
  addTireStack(44, 50, 3);
  addTrashBin(58, 46, M.rustDark);
  addGraffiti(1, 38.93, 1.7, 41.5, 4.2, 2.1, -PI / 2);

  /* ---- 十字路口：废弃车辆、隔离墩、沙袋工事 ---- */
  addCar(-20, -2.8, 0.08, M.cars.blue);
  addCar(24, 2.6, PI + 0.05, M.cars.white);
  addCar(2.8, -30, PI / 2 + 0.1, M.cars.red);
  addCar(-2.6, 36, -PI / 2 + 0.06, M.cars.grey);
  addCar(45, -3.2, 0.05, M.cars.green);
  addCar(-45, 3.0, PI, M.cars.green);
  addCar(0, -52, PI / 2 + 0.05, M.cars.yellow);
  // 燃烧的车辆
  addCar(-16, 3.2, 0.25, M.cars.burnt, { burnt: true });
  fireSpots.push({ x: -16, y: 1.15, z: 3.2, scale: 1.9, intensity: 48, dist: 24, kind: 'car', sound: true });
  addCar(31, 23.4, 0.5, M.cars.burnt, { burnt: true });
  fireSpots.push({ x: 31, y: 1.2, z: 23.4, scale: 2.0, intensity: 52, dist: 26, kind: 'car', sound: true });
  // 水泥隔离墩
  const barriers = [
    [-7.8, -6.6, 0.25], [-10.1, -6.2, -0.1], [8.6, 6.8, 1.35], [7.4, 9.0, 1.55],
    [-8.2, 9.2, 1.55], [9.0, -8.4, 1.55], [-30, -3.6, 0.08], [34, 3.6, 3.1],
    [3.6, -38, 1.57], [-3.6, 42, 1.57], [-56, -3.4, 0.05], [56, 3.5, 3.05],
  ];
  for (const [bx, bz, br] of barriers) addBarrier(bx, bz, br);
  // 沙袋工事（L 形）
  addSandbagLine(8.6, 9.4, 8.6, 12.6, 3);
  addSandbagLine(8.6, 12.6, 11.8, 12.6, 3);
  addSandbagLine(-12.6, -8.4, -8.4, -8.4, 3);
  addSandbagLine(-8.4, -8.4, -8.4, -12.4, 3);
  addSandbagLine(14.5, 38.5, 18.5, 38.5, 2);
  addSandbagLine(-16, -40, -12, -40, 2);

  /* ---- 电线杆、路灯、电线 ---- */
  const poles = [
    [-12, 6.9, 1], [-38, 6.9, 0], [-64, 6.9, 0],
    [12, -6.9, 1], [38, -6.9, 0], [64, -6.9, 0],
    [6.9, 14, 0], [6.9, 40, 0], [6.9, 66, 0],
    [-6.9, -16, 0], [-6.9, -44, 0], [-6.9, -68, 0],
  ];
  for (const [px, pz, tr] of poles) addUtilityPole(px, pz, { transformer: !!tr });
  // 悬链线电线
  const chains = [
    [[-64, 6.9], [-38, 6.9]], [[-38, 6.9], [-12, 6.9]],
    [[12, -6.9], [38, -6.9]], [[38, -6.9], [64, -6.9]],
    [[6.9, 14], [6.9, 40]], [[6.9, 40], [6.9, 66]],
    [[-6.9, -16], [-6.9, -44]], [[-6.9, -44], [-6.9, -68]],
  ];
  for (const [[ax, az], [bx, bz]] of chains) {
    for (const dx of [-0.85, 0.85]) {
      addWire(ax + dx, 8.36, az, bx + dx, 8.36, bz, 1.35 + wrand(-0.2, 0.2), wireMat);
    }
    addWire(ax, 7.85, az, bx, 7.85, bz, 1.1, wireMat2);
  }
  // 跨路口电线
  addWire(-12, 8.3, 6.9, 12, 8.3, -6.9, 1.8, wireMat2);
  addWire(6.9, 8.3, 14, -6.9, 8.3, -16, 2.0, wireMat2);

  const lamps = [
    [-20, 7.6, PI / 2], [20, -7.6, -PI / 2], [-46, -7.6, -PI / 2], [46, 7.6, PI / 2],
    [7.6, 26, PI], [-7.6, -26, 0], [7.6, -52, PI], [-7.6, 52, 0],
  ];
  for (const [lx, lz, lr] of lamps) addStreetLamp(lx, lz, lr);

  /* ---- 水洼、枯草、瓦砾、木箱、轮胎、垃圾桶 ---- */
  addPuddle(4, 2.5, 1.7, 1.2); addPuddle(-14, -1, 1.2, 0.9); addPuddle(18, -3, 1.9, 1.2);
  addPuddle(-2, 20, 1.4, 1.0); addPuddle(2, -24, 1.6, 1.1); addPuddle(32, 4, 1.2, 0.8);
  addPuddle(-34, 2, 1.7, 1.0); addPuddle(40, 39.5, 1.5, 1.1); addPuddle(20, 30.5, 1.5, 1.0);
  addPuddle(-20, 40, 1.2, 0.9); addPuddle(14, -12, 1.0, 0.8); addPuddle(-50, 10, 1.3, 0.9);
  addRubble(-16, -30, 8); addRubble(-50, -16, 6); addRubble(14, 14, 6);
  addRubble(16, -40, 5); addRubble(52, 10, 6); addRubble(68, 44, 5);
  addCrate(18, -12.5, 1.1, 0.15); addCrate(19.3, -12.2, 1.0, -0.25); addCrate(18.6, -13.7, 1.0, 0.5);
  addCrate(11, 46, 1.0, 0.3); addCrate(-62, 62, 1.1, 0.2); addCrate(-44, 20.5, 1.0, 0.1);
  addPallet(20, -13.4, 0.2); addPallet(48, 16, 1.1); addPallet(-14, 22, 0.7);
  addTireStack(28, 18, 4); addTireStack(-50, 62, 3); addTireStack(50, -22, 3);

  /* ---- 燃烧油桶与可引爆油桶 ---- */
  addBurningDrum(-13, -10.5, 1.0, 'drum');
  addBurningDrum(46, 20, 1.0, 'drum');
  addBurningDrum(-48, 34, 1.0, 'drum');
  const barrelPositions = [
    [14, -16], [36, -34], [48, -33], [-12, -20], [-22, -22],
    [26, 38], [18, 30], [-10, 44], [-46, 48], [22, 10], [52, 12], [-62, -8],
  ];
  for (const [bx, bz] of barrelPositions) addExplosiveBarrel(bx, bz);

  /* ---- 涂鸦 ---- */
  addGraffiti(0, -44, 2.2, -24.94, 6.0, 3.0, 0);
  addGraffiti(3, 24, 1.45, -36.68, 4.2, 2.0, 0);
  addGraffiti(2, 30, 1.5, -63.68, 4.2, 2.0, 0);

  /* ---- 静态几何合批 ---- */
  const drawCalls = SB.finalize(scene);
  console.log('[场景] 静态合批网格数:', drawCalls);

  /* ---- 枯草（实例化 alphaTest 公告板） ---- */
  const g1 = new THREE.PlaneGeometry(0.8, 0.62); g1.translate(0, 0.31, 0);
  const g2 = new THREE.PlaneGeometry(0.8, 0.62); g2.translate(0, 0.31, 0); g2.rotateY(PI / 2);
  const gg = mergeGeometries([g1.toNonIndexed(), g2.toNonIndexed()], false);
  const grassCount = 650;
  const grass = new THREE.InstancedMesh(gg, M.grass, grassCount);
  const dummy = new THREE.Object3D();
  let placed = 0, tries = 0;
  while (placed < grassCount && tries < grassCount * 12) {
    tries++;
    const gx = wrand(-72, 72), gz = wrand(-72, 72);
    if (Math.abs(gx) < 8.5 || Math.abs(gz) < 8.5) continue;
    if (!circleFree(gx, gz, 0.7)) continue;
    // 避开建筑密集区与道路中心
    dummy.position.set(gx, 0, gz);
    dummy.rotation.set(0, wrand(0, PI * 2), 0);
    const sc = wrand(0.55, 1.35);
    dummy.scale.set(sc, sc * wrand(0.8, 1.3), sc);
    dummy.updateMatrix();
    grass.setMatrixAt(placed++, dummy.matrix);
  }
  grass.count = placed;
  grass.instanceMatrix.needsUpdate = true;
  grass.castShadow = false; grass.receiveShadow = false;
  grass.frustumCulled = false;
  scene.add(grass);
  noAOObjects.push(grass);

  /* ---- 远景城市剪影 + 远处烟柱 ---- */
  const cityMat = new THREE.MeshBasicMaterial({ map: CTEX.city, transparent: true, depthWrite: false, fog: true, color: 0xbfc4d0 });
  cityMat.userData.noShadow = true;
  const cityDefs = [
    [0, 30, -118, 270, 66, 0],
    [0, 30, 118, 270, 66, PI],
    [118, 30, 0, 270, 66, -PI / 2],
    [-118, 30, 0, 270, 66, PI / 2],
  ];
  for (const [cx, cy, cz, cw, ch, ry] of cityDefs) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(cw, ch), cityMat);
    mesh.position.set(cx, cy, cz);
    mesh.rotation.y = ry;
    mesh.renderOrder = -5;
    scene.add(mesh);
    noAOObjects.push(mesh);
  }
  smokeStacks.push({ x: 105, y: 20, z: -70, rate: 0.7, size: 9, far: true, kind: 'far' });
  smokeStacks.push({ x: -98, y: 22, z: -85, rate: 0.8, size: 10, far: true, kind: 'far' });
  smokeStacks.push({ x: 88, y: 18, z: 100, rate: 0.7, size: 9, far: true, kind: 'far' });

  // 收集不参与 AO 的透明/alphaTest 网格
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m) continue;
      if (m.transparent || m.alphaTest > 0 || m.userData.noShadow) { if (!noAOObjects.includes(o)) noAOObjects.push(o); break; }
    }
  });
  // 招牌动态闪烁
  updaters.push((dt) => {
    const t = gameTime;
    M.neonShop.emissiveIntensity = M.neonShop.userData.neonBase * (0.85 + 0.15 * Math.sin(t * 7.3) * Math.sin(t * 2.1));
    const flick = Math.sin(t * 23.7) * Math.sin(t * 5.3) + Math.sin(t * 41.1);
    M.neonBar.emissiveIntensity = M.neonBar.userData.neonBase * (flick > -0.55 ? 1.0 : 0.12) * (0.9 + 0.1 * Math.sin(t * 60));
    M.neonGas.emissiveIntensity = M.neonGas.userData.neonBase * (0.8 + 0.2 * Math.sin(t * 3.1));
  });
  console.log('[场景] 碰撞体数量:', colliders.length, ' 油桶:', barrels.length, ' 火源:', fireSpots.length);
}

