// 自定义后期 Pass：武器层单独渲染、GTAO 排除表、最终调色（色差/暗角/颗粒/受伤红晕）
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { weaponScene, weaponCamera, noAOObjects } from '../core/state.js';
import { gameState } from '../core/appState.js';
import { dead } from '../gameplay/player.js';

export { WeaponPass, GameGTAOPass, GradePass };

/* ---------------- 自定义 Pass：武器层（清深度后单独渲染武器场景） ---------------- */
class WeaponPass extends Pass {
  constructor() {
    super();
    this.needsSwap = false;
    this.clear = false;
  }
  render(renderer, writeBuffer, readBuffer) {
    if (!weaponScene || !weaponCamera) return;
    // 菜单 / 加载界面 / 阵亡时不绘制第一人称武器
    if (gameState === 'menu' || gameState === 'loading' || dead) return;
    const oldAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(readBuffer);
    renderer.clearDepth();
    renderer.render(weaponScene, weaponCamera);
    renderer.autoClear = oldAutoClear;
  }
  dispose() {}
}

/* ---------------- GTAO 子类：额外排除粒子 / 贴花 / alphaTest 植被 ---------------- */
class GameGTAOPass extends GTAOPass {
  _inScene(o) {
    let p = o;
    while (p) { if (p === this.scene) return true; p = p.parent; }
    return false;
  }
  overrideVisibility() {
    super.overrideVisibility();
    const cache = this._visibilityCache;
    for (let i = 0; i < noAOObjects.length; i++) {
      const o = noAOObjects[i];
      if (!o || !o.visible) continue;
      if (this._inScene(o)) { cache.set(o, true); o.visible = false; }
    }
  }
}

/* ---------------- 自定义调色 Pass：分离色调 / 暗角 / 色差 / 胶片颗粒 / 受伤红晕 / 低血量去饱和 ---------------- */
class GradePass extends Pass {
  constructor(w, h) {
    super();
    this.needsSwap = false;
    this.uniforms = {
      tDiffuse: { value: null },
      uTime: { value: 0 },
      uDamage: { value: 0 },
      uLow: { value: 0 },
      uRes: { value: new THREE.Vector2(w, h) },
      uGrain: { value: 1 },
    };
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */`
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse;
        uniform float uTime, uDamage, uLow, uGrain;
        uniform vec2 uRes;
        varying vec2 vUv;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
        void main() {
          vec2 uv = vUv;
          vec2 c = uv - 0.5;
          float r2 = dot(c, c);
          float r = sqrt(r2);
          // 轻微色差：越靠边缘越明显
          vec2 dir = normalize(c + vec2(1e-5));
          float ca = 0.0009 + r2 * 0.0055 + uDamage * 0.0035;
          vec3 col;
          col.r = texture2D(tDiffuse, uv + dir * ca).r;
          col.g = texture2D(tDiffuse, uv).g;
          col.b = texture2D(tDiffuse, uv - dir * ca).b;
          // 低血量去饱和
          float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = mix(col, vec3(lum), uLow * 0.62);
          // 分离色调：暗部偏冷青，高光偏暖橙
          float l = smoothstep(0.05, 0.6, lum);
          vec3 shadowTint = vec3(0.93, 1.0, 1.07);
          vec3 highTint = vec3(1.07, 1.0, 0.9);
          col *= mix(shadowTint, highTint, l);
          // 轻微对比度
          col = (col - 0.5) * 1.035 + 0.5;
          // 暗角
          float vig = 1.0 - smoothstep(0.32, 0.85, r) * 0.42;
          col *= vig;
          // 胶片颗粒
          float g = hash(uv * uRes + fract(uTime * 0.61) * 137.0) - 0.5;
          col += g * 0.034 * uGrain * (1.0 - lum * 0.45);
          // 受伤红晕（屏幕边缘）
          float edge = smoothstep(0.22, 0.72, r);
          col = mix(col, vec3(0.55, 0.02, 0.01), clamp(uDamage, 0.0, 1.0) * edge * 0.85);
          // 低血量 / 死亡：边缘压暗微红
          col = mix(col, vec3(0.04, 0.0, 0.0), clamp(uLow, 0.0, 1.0) * edge * 0.6);
          col *= 1.0 - uLow * 0.12;
          gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.fsQuad = new FullScreenQuad(this.material);
  }
  render(renderer, writeBuffer, readBuffer) {
    this.uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.fsQuad.render(renderer);
  }
  setSize(w, h) { this.uniforms.uRes.value.set(w, h); }
  dispose() { this.material.dispose(); this.fsQuad.dispose(); }
}
