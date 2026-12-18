// 后期处理链构建与画质档位：RenderPass → GTAO → 武器层 → Bloom → Output → Grade
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clamp01 } from '../core/utils.js';
import { renderer, scene, camera, weaponScene, weaponCamera, gameTime } from '../core/state.js';
import { gameState, quality, setQualityValue } from '../core/appState.js';
import { baseW, baseH, setBaseSize } from './renderer.js';
import { sunLight, envRT } from './sky.js';
import { updateLights, updateSunShadow } from './lights.js';
import { player, dead } from '../gameplay/player.js';
import { syncSettingsUI } from '../ui/settings.js';
import { WeaponPass, GameGTAOPass, GradePass } from './passes.js';

export { composer, initPost, setQuality, onWindowResize, applyResize, renderFrame };

let composer = null, renderPass = null, gtaoPass = null, weaponPass = null, bloomPass = null, outputPass = null, gradePass = null;
const QUALITY = {
  high: { scale: 1.0, ao: true, aoSamples: 16, msaa: 4, shadow: 2048 },
  medium: { scale: 0.85, ao: true, aoSamples: 12, msaa: 2, shadow: 1024 },
  low: { scale: 0.65, ao: false, aoSamples: 8, msaa: 0, shadow: 512 },
};

/* ---------------- 构建 / 重建后期链 ---------------- */
function disposeComposer() {
  if (!composer) return;
  for (const p of composer.passes) {
    if (p && typeof p.dispose === 'function') {
      try { p.dispose(); } catch (err) { /* 忽略单个 Pass 释放错误 */ }
    }
  }
  composer.dispose();
  composer = null;
  renderPass = gtaoPass = weaponPass = bloomPass = outputPass = gradePass = null;
}
function buildComposer() {
  disposeComposer();
  const q = QUALITY[quality];
  const w = Math.max(4, Math.round(baseW * q.scale));
  const h = Math.max(4, Math.round(baseH * q.scale));
  const rt = new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType,
    samples: q.msaa,
    depthBuffer: true,
    stencilBuffer: false,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });
  rt.texture.name = 'AshenSceneRT';
  composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(1);
  composer.setSize(w, h);
  // 1) 场景
  renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);
  // 2) GTAO（排除粒子、贴花、透明物体、alphaTest 植被）
  gtaoPass = new GameGTAOPass(scene, camera, w, h);
  gtaoPass.output = GTAOPass.OUTPUT.Default;
  gtaoPass.blendIntensity = 0.85;
  gtaoPass.updateGtaoMaterial({ radius: 0.62, distanceExponent: 1.3, thickness: 1.4, distanceFallOff: 1.0, scale: 1.15, samples: q.aoSamples, screenSpaceRadius: false });
  gtaoPass.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, radiusExponent: 1.6, rings: 2, samples: 12 });
  gtaoPass.enabled = q.ao;
  composer.addPass(gtaoPass);
  // 3) 武器层：绑定目标后清深度再渲染武器场景
  weaponPass = new WeaponPass();
  composer.addPass(weaponPass);
  // 4) 泛光
  bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.42, 0.55, 0.82);
  composer.addPass(bloomPass);
  // 5) 输出：ACES 色调映射 + sRGB
  outputPass = new OutputPass();
  composer.addPass(outputPass);
  // 6) 调色
  gradePass = new GradePass(w, h);
  composer.addPass(gradePass);
  // 武器场景环境反射
  if (weaponScene && envRT) {
    weaponScene.environment = envRT.texture;
    weaponScene.environmentIntensity = 0.8;
  }
}

/* ---------------- 画质档位（运行时可切换） ---------------- */
function applyShadowQuality() {
  const q = QUALITY[quality];
  if (!sunLight) return;
  sunLight.shadow.mapSize.set(q.shadow, q.shadow);
  if (sunLight.shadow.map) {
    sunLight.shadow.map.dispose();
    sunLight.shadow.map = null;
  }
  sunLight.shadow.needsUpdate = true;
}
function setQuality(q) {
  if (!QUALITY[q]) return;
  setQualityValue(q);
  applyShadowQuality();
  if (renderer) buildComposer();
  syncSettingsUI();
}
function initPost() {
  applyShadowQuality();
  buildComposer();
}

/* ---------------- 尺寸变化（防抖） ---------------- */
let _resizeTimer = 0;
function onWindowResize() {
  clearTimeout(_resizeTimer);
  _resizeTimer = setTimeout(applyResize, 160);
}
function applyResize() {
  if (!renderer) return;
  const w = Math.max(2, Math.floor(window.innerWidth * Math.min(window.devicePixelRatio || 1, 1.25)));
  const h = Math.max(2, Math.floor(window.innerHeight * Math.min(window.devicePixelRatio || 1, 1.25)));
  setBaseSize(w, h);
  renderer.setSize(w, h, false);
  const aspect = w / h;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  if (weaponCamera) {
    weaponCamera.aspect = aspect;
    weaponCamera.updateProjectionMatrix();
  }
  if (composer) buildComposer();
}

/* ---------------- 每帧更新调色 uniform 与渲染 ---------------- */
function updateGrade() {
  if (!gradePass) return;
  const u = gradePass.uniforms;
  u.uTime.value = gameTime;
  let dmg = 0, low = 0;
  if (gameState === 'playing' || gameState === 'dead' || gameState === 'paused') {
    if (dead) { dmg = 0.55; low = 1.0; }
    else {
      dmg = clamp01(player.hurtFlash || 0);
      low = clamp01((38 - player.health) / 38);
    }
  }
  if (gameState === 'paused' || gameState === 'menu' || gameState === 'loading') { dmg = 0; low = 0; }
  u.uDamage.value = dmg;
  u.uLow.value = low;
}
function renderFrame(dt) {
  if (!composer) return;
  updateSunShadow();
  updateLights(dt);
  updateGrade();
  composer.render(dt);
}
