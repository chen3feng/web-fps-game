// 武器系统：状态、输入、射击/换弹/切枪/瞄准逻辑与程序化动画
import * as THREE from 'three';
import { PI, DEG, clamp, clamp01, lerp, smoothstep, damp, rand } from '../core/utils.js';
import { BASE_FOV, THROW_DUR } from '../core/config.js';
import { camera, weaponScene, weaponCamera, setWeaponScene, gameTime } from '../core/state.js';
import { mouse, lookDelta, pad } from '../core/inputState.js';
import { CTEX } from '../textures/canvas.js';
import { audio } from '../audio/audio.js';
import { rayWorld } from '../world/collision.js';
import { enemies, rayEnemy, notifyEnemiesNoise } from '../ai/enemy.js';
import { player, dead, setLastFireTime, addCameraShake } from '../gameplay/player.js';
import { spawnPlayerGrenade } from '../gameplay/grenades.js';
import { damageBarrel } from '../gameplay/explosion.js';
import { addScoreForKill } from '../gameplay/scoring.js';
import { showHitmarker, updateWeaponHUD } from '../ui/hud.js';
import { spawnMuzzleSmoke, spawnImpactEffects, spawnBlood } from '../fx/impact.js';
import { spawnTracer } from '../fx/tracers.js';
import { ejectShell } from '../fx/shells.js';
import { WEAPON_DEFS } from './defs.js';
import { initWeaponMaterials, GUN_BUILDERS } from './viewmodels.js';

export {
  weapons, curWeapon, adsT, reloading, throwT, switching, bloom, landDip, landVel,
  initWeapons, resetWeaponState, currentDef, switchWeapon, startReload, startGrenadeThrow,
  fireWeapon, castPlayerShot, updateWeapons, updateWeaponVisual, applyLandingImpact,
};

let weapons = [];
let curWeapon = 0;
let fireCooldown = 0;
let semiLatch = false;
let emptyClickLatch = false;
let reloading = false;
let reloadT = 0;
let reloadStage = 0;
let pumpT = 0;
let pumpSoundPlayed = true;
let adsT = 0;
let switching = null;
let throwT = 0;
let throwSpawned = false;
let bloom = 0;
let sprintT = 0;
let landDip = 0, landVel = 0;
let swayCur = { x: 0, y: 0 };
let bobPhase = 0;
let weaponLight = null;
let muzzleFlashT = 0;
let muzzleFlashMesh = null;
const recoilSpring = { p: new THREE.Vector3(), pv: new THREE.Vector3(), r: new THREE.Vector3(), rv: new THREE.Vector3() };
const _wv1 = new THREE.Vector3(), _wv2 = new THREE.Vector3(), _wv3 = new THREE.Vector3(), _wv4 = new THREE.Vector3();

function initWeapons() {
  initWeaponMaterials();
  setWeaponScene(new THREE.Scene(), new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.01, 10));
  // 武器场景灯光（固定数量）
  const amb = new THREE.AmbientLight(0x8a99b8, 0.85);
  weaponScene.add(amb);
  const key = new THREE.DirectionalLight(0xffcf9a, 2.3);
  key.position.set(0.9, 1.6, 0.8);
  weaponScene.add(key);
  const fill = new THREE.DirectionalLight(0x6f8fc8, 0.9);
  fill.position.set(-1.2, 0.4, 0.4);
  weaponScene.add(fill);
  weaponLight = new THREE.PointLight(0xffb070, 0, 3.5, 2);
  weaponScene.add(weaponLight);

  const flashMat = new THREE.MeshBasicMaterial({
    map: CTEX.star, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
    color: new THREE.Color(2.2, 1.75, 1.05), side: THREE.DoubleSide, fog: false,
  });
  weapons = [];
  for (let i = 0; i < WEAPON_DEFS.length; i++) {
    const def = WEAPON_DEFS[i];
    const parts = GUN_BUILDERS[def.id]();
    parts.group.visible = i === 0;
    parts.group.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    // 枪口火光
    const flash = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flashMat);
    flash.position.copy(parts.flashPos);
    flash.scale.setScalar(def.flashScale);
    flash.visible = false;
    flash.renderOrder = 50;
    parts.group.add(flash);
    parts.flash = flash;
    parts.flashBase = def.flashScale;
    parts.baseMagPos = parts.mag.position.clone();
    parts.baseBoltPos = parts.bolt.position.clone();
    weaponScene.add(parts.group);
    weapons.push({
      def, mag: def.magSize, reserve: def.reserveMax, group: parts.group, parts,
    });
  }
  curWeapon = 0;
  weaponLight.position.set(0.15, -0.08, -0.75);
}

/* ---------------- 武器状态与输入 ---------------- */
function resetWeaponState() {
  for (const w of weapons) { w.mag = w.def.magSize; w.reserve = w.def.reserveMax; }
  curWeapon = 0;
  for (let i = 0; i < weapons.length; i++) weapons[i].group.visible = (i === 0);
  fireCooldown = 0; semiLatch = false; emptyClickLatch = false;
  reloading = false; reloadT = 0; reloadStage = 0;
  pumpT = 0; pumpSoundPlayed = true; adsT = 0; switching = null; throwT = 0; throwSpawned = false;
  bloom = 0; sprintT = 0; landDip = 0; landVel = 0; swayCur.x = 0; swayCur.y = 0;
  recoilSpring.p.set(0, 0, 0); recoilSpring.pv.set(0, 0, 0); recoilSpring.r.set(0, 0, 0); recoilSpring.rv.set(0, 0, 0);
  if (muzzleFlashMesh) muzzleFlashMesh.visible = false;
  for (const w of weapons) if (w.parts.flash) w.parts.flash.visible = false;
  updateWeaponHUD();
}
function currentDef() { return weapons[curWeapon].def; }
function switchWeapon(idx) {
  if (dead || switching || idx === curWeapon || idx < 0 || idx >= weapons.length) return;
  if (throwT > 0) return;
  switching = { from: curWeapon, to: idx, t: 0, dur: 0.52, swapped: false };
  reloading = false; reloadT = 0; pumpT = 0; pumpSoundPlayed = true; bloom = 0;
  audio.sfxReload('magout', 'ar');
  updateWeaponHUD();
}
function startReload() {
  if (dead || reloading || switching || throwT > 0 || pumpT > 0) return;
  const w = weapons[curWeapon], def = w.def;
  if (w.mag >= def.magSize || w.reserve <= 0) return;
  reloading = true; reloadT = def.shellReload ? def.shellTime : def.reloadTime; reloadStage = 0;
  if (def.shellReload) audio.sfxReload('shell', def.id);
  updateWeaponHUD();
}
function startGrenadeThrow() {
  if (dead || throwT > 0 || switching || player.grenades <= 0) return;
  reloading = false; reloadT = 0;
  throwT = THROW_DUR; throwSpawned = false;
  audio.sfxPin();
  updateWeaponHUD();
}

function fireWeapon(w, def) {
  w.mag--;
  fireCooldown = 60 / def.rpm;
  if (!def.auto) semiLatch = true;
  const camPos = camera.position;
  camera.getWorldDirection(_wv1);
  const fwd = _wv1;
  const right = _wv2.setFromMatrixColumn(camera.matrixWorld, 0);
  const up = _wv3.setFromMatrixColumn(camera.matrixWorld, 1);
  const moveSpeed = Math.hypot(player.vel.x, player.vel.z);
  const moveFactor = clamp(moveSpeed / 7.5, 0, 1);
  const airFactor = player.grounded ? 0 : 0.7;
  let spread = lerp(def.spreadHip, def.spreadAds, adsT)
    + moveFactor * def.spreadMove * (1 - adsT * 0.6)
    + airFactor * (1 - adsT * 0.5)
    + bloom * (1 - adsT * 0.35);
  if (player.sprinting) spread += 1.8;
  const spreadRad = spread * DEG;
  const pellets = def.pellets || 1;
  let tracerShots = 0;
  for (let i = 0; i < pellets; i++) {
    const a = Math.random() * PI * 2;
    const r = Math.sqrt(Math.random()) * Math.tan(spreadRad);
    const dir = _wv4.copy(fwd).addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
    const res = castPlayerShot(camPos.x, camPos.y, camPos.z, dir.x, dir.y, dir.z, def);
    if (tracerShots < 3 && res.dist > 3.5) {
      tracerShots++;
      // 玩家曳光弹从枪口前方几米处开始画，避免贴近相机变成巨大光柱
      const sx = camPos.x + fwd.x * 3.0 + right.x * 0.1 - up.x * 0.08;
      const sy = camPos.y + fwd.y * 3.0 + right.y * 0.1 - up.y * 0.08;
      const sz = camPos.z + fwd.z * 3.0 + right.z * 0.1 - up.z * 0.08;
      spawnTracer(sx, sy, sz, res.ex, res.ey, res.ez, { thickness: 0.028, life: 0.05, r: 2.2, g: 1.5, b: 0.65 });
    }
  }
  // 枪口火光 & 点光源
  const parts = w.parts;
  muzzleFlashMesh = parts.flash;
  if (muzzleFlashMesh) {
    muzzleFlashMesh.visible = true;
    muzzleFlashMesh.rotation.z = rand(0, PI * 2);
    muzzleFlashMesh.scale.setScalar(parts.flashBase * rand(0.8, 1.25));
  }
  muzzleFlashT = 0.048;
  weaponLight.position.set(0.16, -0.08, -0.78);
  weaponLight.intensity = def.id === 'shotgun' ? 5.2 : 3.4;
  // 枪口烟（世界空间）
  spawnMuzzleSmoke(
    camPos.x + fwd.x * 0.9 + right.x * 0.12 - up.x * 0.08,
    camPos.y + fwd.y * 0.9 + right.y * 0.12 - up.y * 0.08,
    camPos.z + fwd.z * 0.9 + right.z * 0.12 - up.z * 0.08,
    fwd.x, fwd.y, fwd.z
  );
  // 后坐力：视角上跳 + 随机水平偏移
  const adsMul = 1 - adsT * 0.3;
  player.pitch = clamp(player.pitch + def.recoilPitch * DEG * adsMul * rand(0.85, 1.15), -1.45, 1.45);
  player.yaw += def.recoilYaw * DEG * adsMul * rand(-1, 1);
  // 弹簧式武器后坐
  const kickScale = 1 - adsT * 0.45;
  recoilSpring.pv.z += def.recoilKickPos * 70 * kickScale * rand(0.85, 1.2);
  recoilSpring.pv.y += def.recoilKickPos * 9 * kickScale;
  recoilSpring.rv.x += def.recoilKickRot * 62 * kickScale * rand(0.85, 1.2);
  recoilSpring.rv.z += rand(-1, 1) * def.recoilKickRot * 22 * kickScale;
  // 连射扩散累积
  bloom = Math.min(def.bloomMax, bloom + def.bloomPerShot);
  // 镜头震动
  addCameraShake(def.id === 'shotgun' ? 0.014 : 0.006, 0.1);
  // 枪声 & 敌人听觉
  audio.sfxGun(def.id, false);
  notifyEnemiesNoise(camPos.x, camPos.y, camPos.z, def.noise);
  // 抛壳
  const shellSpeed = 2.2 + rand(0, 1.2);
  ejectShell(
    camPos.x + fwd.x * 0.42 + right.x * 0.24 - up.x * 0.13,
    camPos.y + fwd.y * 0.42 + right.y * 0.24 - up.y * 0.13,
    camPos.z + fwd.z * 0.42 + right.z * 0.24 - up.z * 0.13,
    right.x * shellSpeed + up.x * rand(1.2, 2.2) + fwd.x * 0.4 + player.vel.x * 0.6,
    right.y * shellSpeed + up.y * rand(1.2, 2.2) + fwd.y * 0.4 + 0.8,
    right.z * shellSpeed + up.z * rand(1.2, 2.2) + fwd.z * 0.4 + player.vel.z * 0.6
  );
  // 霰弹枪泵动
  if (def.pump) { pumpT = def.pumpTime; pumpSoundPlayed = false; }
  setLastFireTime(gameTime);
  updateWeaponHUD();
}

// 玩家射线：命中敌人 / 场景 / 油桶
function castPlayerShot(ox, oy, oz, dx, dy, dz, def) {
  const maxDist = 160;
  const wh = rayWorld(ox, oy, oz, dx, dy, dz, maxDist);
  let bestT = wh ? wh.t : maxDist;
  let bestEnemy = null, bestHead = false, bestEnemyHit = null;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.dead || e.removing) continue;
    const h = rayEnemy(e, ox, oy, oz, dx, dy, dz, bestT);
    if (h && h.t < bestT) {
      bestT = h.t; bestEnemy = e; bestHead = h.head; bestEnemyHit = h;
    }
  }
  let ex = ox + dx * bestT, ey = oy + dy * bestT, ez = oz + dz * bestT;
  if (bestEnemy) {
    const falloff = bestT <= def.falloffStart ? 1 : lerp(1, def.falloffMin, clamp01((bestT - def.falloffStart) / (def.falloffEnd - def.falloffStart)));
    let dmg = def.damage * falloff * (bestHead ? def.headMult : 1);
    spawnBlood(ex, ey, ez, dx, dy, dz, bestHead ? 12 : 8);
    const killed = bestEnemy.takeDamage(dmg, ex, ey, ez, dx, dy, dz, bestHead, def.id);
    const kind = killed ? 'kill' : (bestHead ? 'head' : 'hit');
    showHitmarker(kind);
    audio.sfxHitmarker(kind);
    if (killed) addScoreForKill(bestEnemy, { head: bestHead, explosive: false });
    return { hit: true, dist: bestT, ex, ey, ez };
  }
  if (wh) {
    if (wh.collider && wh.collider.kind === 'barrel' && wh.collider.ref) {
      damageBarrel(wh.collider.ref, 40, ex, ey, ez, dx, dy, dz);
      spawnImpactEffects(ex, ey, ez, wh.nx, wh.ny, wh.nz, 'metal', dx, dy, dz);
    } else {
      spawnImpactEffects(ex, ey, ez, wh.nx, wh.ny, wh.nz, wh.mat, dx, dy, dz);
    }
    return { hit: true, dist: bestT, ex, ey, ez };
  }
  return { hit: false, dist: maxDist, ex: ox + dx * maxDist, ey: oy + dy * maxDist, ez: oz + dz * maxDist };
}

/* ---------------- 武器每帧更新（逻辑 + 动画） ---------------- */
function updateWeapons(dt) {
  if (!weapons.length) return;
  fireCooldown = Math.max(0, fireCooldown - dt);
  const w = weapons[curWeapon], def = w.def;
  bloom = Math.max(0, bloom - def.bloomDecay * dt * (0.55 + bloom * 0.4));
  // 泵动计时 & 声音
  if (pumpT > 0) {
    pumpT = Math.max(0, pumpT - dt);
    if (!pumpSoundPlayed && pumpT < def.pumpTime * 0.55) { pumpSoundPlayed = true; audio.sfxReload('pump', def.id); }
  }
  // 切枪
  if (switching) {
    switching.t += dt;
    if (!switching.swapped && switching.t >= switching.dur * 0.5) {
      switching.swapped = true;
      weapons[curWeapon].group.visible = false;
      curWeapon = switching.to;
      weapons[curWeapon].group.visible = true;
      reloading = false; reloadT = 0; bloom = 0; pumpT = 0; pumpSoundPlayed = true;
      updateWeaponHUD();
    }
    if (switching.t >= switching.dur) switching = null;
  }
  // 投雷
  if (throwT > 0) {
    const prev = throwT;
    throwT = Math.max(0, throwT - dt);
    if (!throwSpawned && (1 - prev / THROW_DUR) < 0.55 && (1 - throwT / THROW_DUR) >= 0.55) {
      throwSpawned = true;
      spawnPlayerGrenade();
    }
  }
  // 瞄准（鼠标右键或手柄 LT）
  const canAds = !dead && !switching && throwT <= 0 && !player.sprinting && !reloading;
  const adsTarget = ((mouse.right || pad.ads) && canAds) ? 1 : 0;
  adsT = damp(adsT, adsTarget, adsTarget ? 13 : 11, dt);
  if (adsT < 0.001) adsT = 0;
  // 换弹
  if (reloading) {
    if (def.shellReload) {
      // 霰弹枪可打断换弹开火
      if ((mouse.left || pad.fire) && w.mag > 0 && fireCooldown <= 0 && !semiLatch && pumpT <= 0) {
        reloading = false;
      } else {
        reloadT -= dt;
        if (reloadT <= 0) {
          if (w.mag < def.magSize && w.reserve > 0) {
            w.mag++; w.reserve--;
            audio.sfxReload('shell', def.id);
            updateWeaponHUD();
            if (w.mag >= def.magSize || w.reserve <= 0) reloading = false;
            else reloadT = def.shellTime;
          } else reloading = false;
        }
      }
    } else {
      reloadT -= dt;
      const t = 1 - reloadT / def.reloadTime;
      if (reloadStage === 0 && t >= 0.16) { reloadStage = 1; audio.sfxReload('magout', def.id); }
      if (reloadStage === 1 && t >= 0.52) {
        reloadStage = 2;
        const take = Math.min(def.magSize - w.mag, w.reserve);
        w.mag += take; w.reserve -= take;
        audio.sfxReload('magin', def.id);
        updateWeaponHUD();
      }
      if (reloadStage === 2 && t >= 0.74) { reloadStage = 3; audio.sfxReload('bolt', def.id); }
      if (reloadT <= 0) { reloading = false; reloadStage = 0; }
    }
  } else if (!dead && !switching && throwT <= 0) {
    const wantFire = (mouse.left || pad.fire) && (def.auto || !semiLatch);
    if (wantFire && fireCooldown <= 0 && pumpT <= 0) {
      if (w.mag <= 0) {
        if (!emptyClickLatch) {
          emptyClickLatch = true;
          audio.sfxReload('empty', def.id);
          if (w.reserve > 0) startReload();
        }
      } else {
        fireWeapon(w, def);
      }
    }
  }
  if (!mouse.left && !pad.fire) { emptyClickLatch = false; semiLatch = false; }
  // 枪口火光点光源衰减
  if (weaponLight) weaponLight.intensity = damp(weaponLight.intensity, 0, 26, dt);
  if (muzzleFlashT > 0) {
    muzzleFlashT -= dt;
    if (muzzleFlashT <= 0 && muzzleFlashMesh) muzzleFlashMesh.visible = false;
  }
  // 鼠标惯性
  const tx = clamp(-lookDelta.x * 0.0018, -0.055, 0.055);
  const ty = clamp(-lookDelta.y * 0.0018, -0.055, 0.055);
  lookDelta.x = 0; lookDelta.y = 0;
  swayCur.x = damp(swayCur.x, tx, 10, dt);
  swayCur.y = damp(swayCur.y, ty, 10, dt);
  // 弹簧（后坐力 / 落地下沉）
  const sp = recoilSpring;
  const stiff = 150, dampC = 16;
  sp.pv.x += (-stiff * sp.p.x - dampC * sp.pv.x) * dt;
  sp.pv.y += (-stiff * sp.p.y - dampC * sp.pv.y) * dt;
  sp.pv.z += (-stiff * sp.p.z - dampC * sp.pv.z) * dt;
  sp.rv.x += (-stiff * sp.r.x - dampC * sp.rv.x) * dt;
  sp.rv.y += (-stiff * sp.r.y - dampC * sp.rv.y) * dt;
  sp.rv.z += (-stiff * sp.r.z - dampC * sp.rv.z) * dt;
  sp.p.addScaledVector(sp.pv, dt);
  sp.r.addScaledVector(sp.rv, dt);
  landVel += (-95 * landDip - 15 * landVel) * dt;
  landDip += landVel * dt;
  // FOV
  const targetFov = lerp(BASE_FOV, def.adsFov, adsT);
  if (Math.abs(camera.fov - targetFov) > 0.01) {
    camera.fov = targetFov; camera.updateProjectionMatrix();
    weaponCamera.fov = targetFov; weaponCamera.updateProjectionMatrix();
  }
  updateWeaponVisual(dt, w, def);
}

function updateWeaponVisual(dt, w, def) {
  const parts = w.parts, g = parts.group;
  // 冲刺姿态
  const sprintTarget = (player.sprinting && adsT < 0.12 && !reloading && throwT <= 0 && !switching) ? 1 : 0;
  sprintT = damp(sprintT, sprintTarget, 9, dt);
  // 移动摆动
  const speed = Math.hypot(player.vel.x, player.vel.z);
  const moveF = clamp(speed / 5.5, 0, 1.45) * (player.grounded ? 1 : 0.25);
  bobPhase += dt * (3.6 + speed * 1.7);
  const bobMul = (1 - adsT * 0.86) * (1 - sprintT * 0.5);
  // 基础位置/旋转（腰射 ↔ 开镜）
  const hipX = 0.17, hipY = -0.165, hipZ = -0.42;
  const adsMul = adsT;
  let px = lerp(hipX, 0, adsMul);
  let py = lerp(hipY, 0, adsMul);
  let pz = lerp(hipZ, def.adsZ, adsMul);
  let rx = lerp(0.02, 0, adsMul);
  let ry = lerp(0.055, 0, adsMul);
  let rz = 0;
  // 鼠标惯性（开镜时大幅减弱）
  const swayScale = lerp(1, 0.1, adsMul);
  px += swayCur.x * 0.42 * swayScale;
  py += swayCur.y * 0.34 * swayScale;
  ry += -swayCur.x * 1.6 * swayScale;
  rx += -swayCur.y * 1.25 * swayScale;
  rz += swayCur.x * 0.9 * swayScale;
  // 呼吸晃动
  const breathMul = 1 - adsMul * 0.82;
  py += Math.sin(gameTime * 1.55) * 0.0028 * breathMul;
  rx += Math.sin(gameTime * 1.15) * 0.0045 * breathMul;
  ry += Math.sin(gameTime * 0.8 + 1.2) * 0.0035 * breathMul;
  // 移动摆动
  px += Math.cos(bobPhase) * 0.0075 * moveF * bobMul;
  py += Math.abs(Math.sin(bobPhase)) * -0.006 * moveF * bobMul;
  rz += Math.cos(bobPhase) * 0.014 * moveF * bobMul;
  rx += Math.sin(bobPhase * 2) * 0.004 * moveF * bobMul;
  // 冲刺持枪姿态
  px += 0.025 * sprintT; py -= 0.065 * sprintT; pz += 0.055 * sprintT;
  rx += -0.16 * sprintT; ry += 0.62 * sprintT; rz += 0.24 * sprintT;
  // 后坐弹簧
  px += recoilSpring.p.x; py += recoilSpring.p.y; pz += recoilSpring.p.z;
  rx += recoilSpring.r.x; ry += recoilSpring.r.y; rz += recoilSpring.r.z;
  // 落地下沉
  py += landDip;
  rx += landDip * 0.9;
  // 换弹动画
  parts.mag.position.copy(parts.baseMagPos);
  parts.mag.rotation.set(0, 0, 0);
  parts.bolt.position.copy(parts.baseBoltPos);
  if (parts.pump) parts.pump.position.set(0, 0, 0);
  if (reloading) {
    if (def.shellReload) {
      const t = 1 - clamp01(reloadT / def.shellTime);
      const tilt = smoothstep(0, 0.22, t) * (1 - smoothstep(0.88, 1, t));
      py -= 0.075 * tilt; px -= 0.045 * tilt; pz += 0.02 * tilt;
      rx += -0.2 * tilt; ry += 0.14 * tilt; rz += 0.42 * tilt;
      py += Math.sin(t * PI) * 0.018 * tilt;
      rz += Math.sin(t * PI) * 0.05 * tilt;
    } else {
      const t = 1 - clamp01(reloadT / def.reloadTime);
      const tilt = smoothstep(0, 0.12, t) * (1 - smoothstep(0.86, 1, t));
      py -= 0.07 * tilt; px -= 0.045 * tilt; pz += 0.025 * tilt;
      rx += -0.22 * tilt; ry += 0.16 * tilt; rz += 0.48 * tilt;
      // 弹匣：拔出 → 新弹匣插入
      let drop = 0;
      if (t >= 0.16 && t < 0.45) drop = smoothstep(0.16, 0.45, t);
      else if (t >= 0.45 && t < 0.72) drop = 1 - smoothstep(0.45, 0.72, t);
      parts.mag.position.y = parts.baseMagPos.y - drop * 0.28;
      parts.mag.position.z = parts.baseMagPos.z + drop * 0.06;
      parts.mag.rotation.x = -drop * 0.4;
      // 拉机柄
      let boltK = 0;
      if (t >= 0.72 && t < 0.9) boltK = Math.sin(smoothstep(0.72, 0.9, t) * PI);
      parts.bolt.position.z = parts.baseBoltPos.z + boltK * (def.id === 'dmr' ? 0.075 : 0.07);
      parts.bolt.position.x = parts.baseBoltPos.x + (def.id === 'dmr' ? 0 : 0);
    }
  }
  // 泵动护木
  if (parts.pump && pumpT > 0 && def.pump) {
    const p = 1 - pumpT / def.pumpTime;
    parts.pump.position.z = Math.sin(clamp01(p) * PI) * 0.085;
    py += Math.sin(clamp01(p) * PI) * 0.004;
    rx += Math.sin(clamp01(p) * PI) * 0.012;
  }
  // 切枪动画
  if (switching) {
    const t = clamp01(switching.t / switching.dur);
    const k = 1 - Math.abs(2 * t - 1);
    py -= 0.34 * k; px += 0.04 * k; rx -= 0.75 * k; rz += 0.28 * k; ry += 0.15 * k;
  }
  // 投雷动作
  if (throwT > 0) {
    const t = 1 - throwT / THROW_DUR;
    const k = Math.sin(clamp01(t) * PI);
    py -= 0.24 * k; px -= 0.09 * k; rx -= 0.28 * k; rz += 0.55 * k; ry += 0.12 * k;
  }
  g.position.set(px, py, pz);
  g.rotation.set(rx, ry, rz, 'YXZ');
  // 精确射手步枪开镜时隐藏枪模（由瞄准镜遮罩接管画面）
  if (def.scope) {
    g.visible = !(adsT > 0.86 && !switching);
  } else {
    g.visible = true;
  }
}

// 玩家落地时的镜头/武器下沉反馈（由玩家移动逻辑调用）
function applyLandingImpact(impact) {
  landDip = Math.min(0.05, impact * 0.0045);
  landVel -= Math.min(1.9, impact * 0.22);
}
