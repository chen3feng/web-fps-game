// 实例化粒子系统：加性粒子（火焰/火花/光斑）与普通混合粒子（烟雾/碎屑）
import * as THREE from 'three';
import { PI, lerp, rand } from '../core/utils.js';
import { scene, noAOObjects } from '../core/state.js';
import { CTEX } from '../textures/canvas.js';

export { WIND, PS_ADD, PS_SMOKE, ParticleSystem, createParticleSystems };

const WIND = { x: 1.5, z: 0.55 };
let PS_ADD = null, PS_SMOKE = null;
let _particleCursor = 0;

class ParticleSystem {
  constructor(max, texture, additive) {
    this.max = max;
    this.particles = new Array(max);
    for (let i = 0; i < max; i++) {
      this.particles[i] = {
        active: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(),
        age: 0, life: 1, delay: 0, size0: 1, size1: 1,
        c0: [1, 1, 1], c1: [1, 1, 1], a0: 1, a1: 0, rot: 0, rotVel: 0,
        gravity: 0, drag: 0, wind: 0, bounce: false, floor: 0.03, fadeIn: 0, trail: null, trailAcc: 0,
      };
    }
    const base = new THREE.PlaneGeometry(1, 1);
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.index = base.index;
    this.geo.setAttribute('position', base.attributes.position);
    this.geo.setAttribute('uv', base.attributes.uv);
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.aPos.setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    this.aCol.setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2);
    this.aSize.setUsage(THREE.DynamicDrawUsage);
    this.aRot = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
    this.aRot.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('iPos', this.aPos);
    this.geo.setAttribute('iColor', this.aCol);
    this.geo.setAttribute('iSize', this.aSize);
    this.geo.setAttribute('iRot', this.aRot);
    this.geo.instanceCount = 0;
    this.material = new THREE.ShaderMaterial({
      uniforms: { map: { value: texture } },
      vertexShader: /* glsl */`
        attribute vec3 iPos;
        attribute vec4 iColor;
        attribute vec2 iSize;
        attribute float iRot;
        varying vec2 vUv;
        varying vec4 vColor;
        void main() {
          vUv = uv;
          vColor = iColor;
          vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          float c = cos(iRot), s = sin(iRot);
          vec2 p = position.xy;
          vec2 rp = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
          vec3 wp = iPos + camRight * rp.x * iSize.x + camUp * rp.y * iSize.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D map;
        varying vec2 vUv;
        varying vec4 vColor;
        void main() {
          vec4 t = texture2D(map, vUv);
          float a = t.a * vColor.a;
          if (a < 0.004) discard;
          gl_FragColor = vec4(vColor.rgb * t.rgb, a);
        }`,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(this.geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 12 : 11;
    this.mesh.matrixAutoUpdate = false;
    scene.add(this.mesh);
    noAOObjects.push(this.mesh);
    this._trailQueue = [];
    this._isAdditive = additive;
  }
  spawn(x, y, z, vx, vy, vz, o = {}) {
    let p = null;
    for (let n = 0; n < this.max; n++) {
      _particleCursor = (_particleCursor + 1) % this.max;
      const q = this.particles[_particleCursor];
      if (!q.active) { p = q; break; }
    }
    if (!p) { _particleCursor = (_particleCursor + 1) % this.max; p = this.particles[_particleCursor]; }
    p.active = true;
    p.pos.set(x, y, z); p.vel.set(vx, vy, vz);
    p.age = 0; p.life = o.life ?? 1; p.delay = o.delay ?? 0;
    p.size0 = o.size0 ?? 0.5; p.size1 = o.size1 ?? 0.1;
    const c0 = o.color0 || [1, 1, 1], c1 = o.color1 || c0;
    p.c0[0] = c0[0]; p.c0[1] = c0[1]; p.c0[2] = c0[2];
    p.c1[0] = c1[0]; p.c1[1] = c1[1]; p.c1[2] = c1[2];
    p.a0 = o.alpha0 ?? 1; p.a1 = o.alpha1 ?? 0;
    p.rot = o.rot ?? Math.random() * PI * 2; p.rotVel = o.rotVel ?? 0;
    p.gravity = o.gravity ?? 0; p.drag = o.drag ?? 0; p.wind = o.wind ?? 0;
    p.bounce = !!o.bounce; p.floor = o.floor ?? 0.03; p.fadeIn = o.fadeIn ?? 0;
    p.trail = o.trail || null; p.trailAcc = 0;
    return p;
  }
  update(dt) {
    let n = 0;
    const posArr = this.aPos.array, colArr = this.aCol.array, sizeArr = this.aSize.array, rotArr = this.aRot.array;
    for (let i = 0; i < this.max; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.age += dt;
      if (p.age >= p.life) { p.active = false; continue; }
      // 物理
      p.vel.y -= p.gravity * dt;
      if (p.drag > 0) { const f = Math.max(0, 1 - p.drag * dt); p.vel.x *= f; p.vel.y *= f; p.vel.z *= f; }
      if (p.wind > 0) {
        p.vel.x += WIND.x * p.wind * dt;
        p.vel.z += WIND.z * p.wind * dt;
        p.vel.y += 0.12 * p.wind * dt;
      }
      p.pos.x += p.vel.x * dt; p.pos.y += p.vel.y * dt; p.pos.z += p.vel.z * dt;
      if (p.bounce && p.pos.y < p.floor) {
        p.pos.y = p.floor;
        if (p.vel.y < 0) p.vel.y = -p.vel.y * 0.38;
        p.vel.x *= 0.68; p.vel.z *= 0.68;
      }
      if (p.gravity > 0 && p.pos.y < 0.01) p.pos.y = 0.01;
      p.rot += p.rotVel * dt;
      if (p.trail) {
        p.trailAcc += dt;
        const interval = p.trail === 'fire' ? 0.035 : 0.09;
        if (p.trailAcc > interval) {
          p.trailAcc = 0;
          this._trailQueue.push({ type: p.trail, x: p.pos.x, y: p.pos.y, z: p.pos.z, vx: p.vel.x * 0.15, vy: p.vel.y * 0.1, vz: p.vel.z * 0.15 });
        }
      }
      const t = p.age / p.life;
      let alpha = lerp(p.a0, p.a1, t);
      if (p.fadeIn > 0 && p.age < p.fadeIn) alpha *= p.age / p.fadeIn;
      const size = lerp(p.size0, p.size1, t);
      posArr[n * 3] = p.pos.x; posArr[n * 3 + 1] = p.pos.y; posArr[n * 3 + 2] = p.pos.z;
      colArr[n * 4] = lerp(p.c0[0], p.c1[0], t);
      colArr[n * 4 + 1] = lerp(p.c0[1], p.c1[1], t);
      colArr[n * 4 + 2] = lerp(p.c0[2], p.c1[2], t);
      colArr[n * 4 + 3] = alpha;
      sizeArr[n * 2] = size; sizeArr[n * 2 + 1] = size;
      rotArr[n] = p.rot;
      n++;
    }
    this.geo.instanceCount = n;
    this.aPos.needsUpdate = true; this.aCol.needsUpdate = true;
    this.aSize.needsUpdate = true; this.aRot.needsUpdate = true;
    // 处理拖尾
    if (this._trailQueue.length) {
      for (const q of this._trailQueue) {
        if (q.type === 'fire' && PS_ADD) {
          PS_ADD.spawn(q.x, q.y, q.z, q.vx + rand(-0.4, 0.4), q.vy + rand(0.2, 0.8), q.vz + rand(-0.4, 0.4), {
            life: rand(0.22, 0.42), size0: rand(0.3, 0.5), size1: 0.05,
            color0: [2.0, 0.95, 0.25], color1: [0.6, 0.1, 0.02], alpha0: 0.8, alpha1: 0, drag: 1.5,
          });
        } else if (q.type === 'smoke' && PS_SMOKE) {
          PS_SMOKE.spawn(q.x, q.y, q.z, q.vx + rand(-0.2, 0.2), q.vy + rand(0.4, 0.9), q.vz + rand(-0.2, 0.2), {
            life: rand(0.7, 1.2), size0: 0.35, size1: 1.3,
            color0: [0.18, 0.16, 0.15], color1: [0.32, 0.3, 0.28], alpha0: 0.32, alpha1: 0, wind: 1, drag: 0.8,
          });
        }
      }
      this._trailQueue.length = 0;
    }
  }
}

// 创建两个全局粒子系统实例
function createParticleSystems() {
  PS_ADD = new ParticleSystem(1600, CTEX.glow, true);
  PS_SMOKE = new ParticleSystem(1700, CTEX.smoke, false);
}
