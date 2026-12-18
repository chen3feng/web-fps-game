// 敌人实体：AI 状态机（巡逻/搜索/追击/交战/掩体/闪避）、感知、射击、投雷、程序化动画
import * as THREE from 'three';
import { PI, clamp, clamp01, lerp, damp, rand, randInt, lerpAngle } from '../core/utils.js';
import { scene, camera, gameTime } from '../core/state.js';
import { resolveCircle, circleFree, segmentBlocked, rayWorld, rayAABB } from '../world/collision.js';
import { findPath, randomWalkablePoint, findCoverPoint } from './nav.js';
import { ENEMY_TYPES } from './enemyTypes.js';
import { buildEnemyModel, solveArmIK } from './enemyModel.js';
import { audio } from '../audio/audio.js';
import { spawnImpactEffects, spawnMuzzleFlash } from '../fx/impact.js';
import { spawnTracer } from '../fx/tracers.js';
import { wave } from '../gameplay/gameData.js';
import { player, playerForward, damagePlayer } from '../gameplay/player.js';
import { grenades, throwEnemyGrenade } from '../gameplay/grenades.js';

export { enemies, flyingHelmets, Enemy, clipTracerEnd, rayEnemy, notifyEnemiesNoise, spawnEnemy, updateEnemies };

const enemies = [];
const flyingHelmets = [];
const _ev1 = new THREE.Vector3(), _ev2 = new THREE.Vector3(), _ev3 = new THREE.Vector3();

class Enemy {
  constructor(type, x, z) {
    this.type = type;
    this.cfg = ENEMY_TYPES[type];
    this.pos = new THREE.Vector3(x, 0, z);
    this.yaw = rand(0, PI * 2);
    this.vel = new THREE.Vector3();
    this.actualVX = 0; this.actualVZ = 0;
    this.hp = this.maxHp = Math.round(this.cfg.hp * (1 + 0.055 * Math.min(8, Math.max(0, wave - 1))));
    this.model = buildEnemyModel(type);
    this.mats = this.model.mats;
    this.root = this.model.root;
    scene.add(this.root);
    this.state = 'patrol';
    this.stateT = 0;
    this.alerted = false;
    this.reactTimer = -1;
    this.visible = false;
    this.timeSinceSeen = 99;
    this.lastKnown = new THREE.Vector3(x, 0, z);
    this.path = []; this.pathIdx = 0; this.repathT = 0;
    this.animPhase = rand(0, 6);
    this.animSpeed = 0;
    this.aimPitch = 0;
    this.crouchT = 0; this.crouchTarget = 0;
    this.strafeDir = Math.random() < 0.5 ? -1 : 1; this.strafeT = rand(0.5, 1.5);
    this.fireCooldown = rand(0.6, 1.8);
    this.burstLeft = 0; this.burstTimer = 0;
    this.grenadeCd = rand(4, 10);
    this.coverCd = rand(4, 9); this.coverPoint = null; this.coverT = 0; this.peeking = false; this.atCover = false;
    this.dodgeCd = rand(1, 3); this.dodgeT = 0; this.dodgeDir = new THREE.Vector3(); this.aimOnT = 0; this.prevState = 'engage';
    this.staggerT = 0; this.hitFlash = 0; this.recoilT = 0;
    this.dead = false; this.dying = false; this.deathT = 0; this.sinkT = 0; this.removing = false;
    this.deathAxis = 'x'; this.deathTarget = PI / 2; this.deathVel = new THREE.Vector3(); this.deathSpin = new THREE.Vector3();
    this.fleeT = 0; this.fleeFrom = new THREE.Vector3();
    this.patrolWait = rand(0.3, 2.0);
    this.helmetDetached = false;
    this.leanCur = 0; this.peekOff = 1;
    this.meleeCd = 0;
    this.lostT = 0;
    this.seed = rand(0, 10);
    this.headWorld = new THREE.Vector3(x, 1.8 * this.cfg.scale, z);
    this.muzzleWorld = new THREE.Vector3(x, 1.4 * this.cfg.scale, z);
    this.lastStepPhase = 0;
    this.updateTransform();
    this.updateAnimation(0.016);
  }
  updateTransform() {
    this.root.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.root.rotation.y = this.yaw;
  }
  faceDir(dx, dz, dt, rate) {
    if (Math.abs(dx) + Math.abs(dz) < 1e-5) return;
    const target = Math.atan2(-dx, -dz);
    this.yaw = lerpAngle(this.yaw, target, 1 - Math.exp(-rate * dt));
  }
  moveDirect(dir, speed, dt) {
    this.vel.x = damp(this.vel.x, dir.x * speed, 9, dt);
    this.vel.z = damp(this.vel.z, dir.z * speed, 9, dt);
    const ox = this.pos.x, oz = this.pos.z;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    resolveCircle(this.pos, 0.42);
    this.actualVX = (this.pos.x - ox) / Math.max(dt, 1e-4);
    this.actualVZ = (this.pos.z - oz) / Math.max(dt, 1e-4);
  }
  followPath(speed, dt, faceMove) {
    if (!this.path || this.pathIdx >= this.path.length) {
      this.actualVX = 0; this.actualVZ = 0; this.vel.set(0, 0, 0);
      return true;
    }
    const wp = this.path[this.pathIdx];
    const dx = wp.x - this.pos.x, dz = wp.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.55) {
      this.pathIdx++;
      if (this.pathIdx >= this.path.length) return true;
      return false;
    }
    const dir = { x: dx / d, z: dz / d };
    this.moveDirect(dir, speed, dt);
    if (faceMove) this.faceDir(dir.x, dir.z, dt, 8);
    return false;
  }
  alert(fromSight, dist = 99) {
    if (this.alerted) return;
    this.alerted = true; this.reactTimer = -1;
    this.lastKnown.set(player.pos.x, 0, player.pos.z);
    this.state = fromSight ? (dist < 32 ? 'engage' : 'chase') : 'search';
    this.stateT = 0; this.path = []; this.repathT = 0;
  }
  startDodge(px, pz) {
    if (this.dodgeT > 0 || this.dead) return;
    const dx = px - this.pos.x, dz = pz - this.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    let side = Math.random() < 0.5 ? -1 : 1;
    const rx = -dz / d, rz = dx / d;
    if (!circleFree(this.pos.x + rx * side * 1.7, this.pos.z + rz * side * 1.7, 0.5)) side = -side;
    this.dodgeDir.set(rx * side, 0, rz * side);
    this.prevState = (this.state === 'dodge' || this.state === 'cover' || this.state === 'patrol' || this.state === 'search') ? 'engage' : this.state;
    this.state = 'dodge'; this.dodgeT = rand(0.45, 0.75); this.dodgeCd = rand(1.8, 3.4);
    this.stateT = 0; this.crouchTarget = 0; this.path = []; this.atCover = false;
  }
  takeDamage(dmg, x, y, z, dx, dy, dz, isHead, weaponId) {
    if (this.dead || this.removing) return false;
    this.hp -= dmg;
    this.hitFlash = 1;
    this.staggerT = 0.24;
    if (!this.alerted) { this.alerted = true; this.reactTimer = -1; }
    this.lastKnown.set(player.pos.x, 0, player.pos.z);
    if (this.state === 'patrol' || this.state === 'search') {
      this.state = this.visible ? 'engage' : 'chase'; this.stateT = 0; this.path = []; this.repathT = 0;
    }
    if (isHead && !this.helmetDetached && this.model.helmetGroup) this.detachHelmet(dx, dy, dz);
    if (this.hp <= 0) {
      this.die(dx, dy, dz, isHead, weaponId === 'explosion');
      return true;
    }
    if (this.dodgeCd <= 0 && Math.random() < 0.55) this.startDodge(player.pos.x, player.pos.z);
    return false;
  }
  detachHelmet(dx, dy, dz) {
    this.helmetDetached = true;
    const hg = this.model.helmetGroup;
    scene.attach(hg);
    flyingHelmets.push({
      obj: hg,
      vel: new THREE.Vector3(dx * rand(2.5, 4.5) + rand(-1.6, 1.6), rand(3.2, 5.2), dz * rand(2.5, 4.5) + rand(-1.6, 1.6)),
      spin: new THREE.Vector3(rand(-11, 11), rand(-9, 9), rand(-11, 11)),
      life: 0, bounces: 0,
    });
  }
  die(dx, dy, dz, isHead, explosive) {
    if (this.dead) return;
    this.dead = true; this.dying = true; this.deathT = 0; this.sinkT = 0;
    this.state = 'dead'; this.burstLeft = 0; this.crouchTarget = 0; this.atCover = false;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    if (Math.abs(lx) > Math.abs(lz)) {
      this.deathAxis = 'z';
      this.deathTarget = (lx > 0 ? -1 : 1) * (PI / 2) * 0.96;
    } else {
      this.deathAxis = 'x';
      this.deathTarget = (lz >= 0 ? 1 : -1) * (PI / 2) * 0.96;
    }
    if (explosive) {
      this.exploded = true;
      this.deathVel.set(dx * rand(6, 11), rand(3.5, 6.5), dz * rand(6, 11));
      this.deathSpin.set(rand(-6, 6), rand(-4, 4), rand(-6, 6));
    } else {
      this.exploded = false;
      this.deathVel.set(0, 0, 0);
    }
  }
  updateDeath(dt) {
    this.deathT += dt;
    if (this.exploded) {
      if (this.deathT < 1.5) {
        this.pos.addScaledVector(this.deathVel, dt);
        this.deathVel.y -= 20 * dt;
        if (this.pos.y < 0) {
          this.pos.y = 0;
          this.deathVel.set(this.deathVel.x * 0.35, Math.abs(this.deathVel.y) * 0.18, this.deathVel.z * 0.35);
          this.deathSpin.multiplyScalar(0.45);
        }
        this.model.fallPivot.rotation.x += this.deathSpin.x * dt * 0.5;
        this.model.fallPivot.rotation.z += this.deathSpin.z * dt * 0.5;
        this.model.fallPivot.rotation.y += this.deathSpin.y * dt * 0.4;
      } else {
        this.model.fallPivot.rotation.x = damp(this.model.fallPivot.rotation.x, 0, 4, dt);
        this.model.fallPivot.rotation.z = damp(this.model.fallPivot.rotation.z, this.deathTarget, 4, dt);
        this.model.fallPivot.rotation.y = damp(this.model.fallPivot.rotation.y, 0, 4, dt);
        this.pos.y = damp(this.pos.y, 0, 8, dt);
      }
    } else {
      const k = clamp01(this.deathT / 0.62);
      const e = 1 - Math.pow(1 - k, 3);
      if (this.deathAxis === 'x') this.model.fallPivot.rotation.x = lerp(0, this.deathTarget, e);
      else this.model.fallPivot.rotation.z = lerp(0, this.deathTarget, e);
      this.model.fallPivot.position.y = -0.1 * e;
      if (k >= 1) this.dying = false;
    }
    // 尸体数秒后沉入地面消失
    if (this.deathT > 6.5) {
      this.sinkT += dt;
      this.pos.y = -this.sinkT * 0.32;
      if (this.sinkT > 3.4) {
        this.removing = true;
        scene.remove(this.root);
      }
    }
    this.root.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.root.rotation.y = this.yaw;
  }
  updateMatsFlash() {
    const f = this.hitFlash;
    if (f < 0.01) {
      if (this._flashOn) {
        this.mats.cloth.emissive.setRGB(0, 0, 0);
        this.mats.vest.emissive.setRGB(0, 0, 0);
        this.mats.helmet.emissive.setRGB(0, 0, 0);
        this._flashOn = false;
      }
    } else {
      this._flashOn = true;
      this.mats.cloth.emissive.setRGB(0.6 * f, 0.04 * f, 0.02 * f);
      this.mats.vest.emissive.setRGB(0.5 * f, 0.04 * f, 0.02 * f);
      this.mats.helmet.emissive.setRGB(0.5 * f, 0.04 * f, 0.02 * f);
    }
  }
  updateBurst(dt, dist, visible) {
    if (player.dead) { this.burstLeft = 0; return; }
    if (!visible) { this.burstLeft = 0; return; }
    if (this.burstLeft > 0) {
      this.burstTimer -= dt;
      if (this.burstTimer <= 0) {
        this.fireEnemyShot(dist);
        this.burstLeft--;
        this.burstTimer = this.cfg.burstInterval * rand(0.9, 1.15);
      }
    } else if (this.fireCooldown <= 0) {
      const targetYaw = Math.atan2(-(player.pos.x - this.pos.x), -(player.pos.z - this.pos.z));
      let err = ((targetYaw - this.yaw + PI) % (PI * 2)) - PI;
      if (err < -PI) err += PI * 2;
      if (Math.abs(err) < 0.4) {
        this.burstLeft = randInt(this.cfg.burstMin, this.cfg.burstMax);
        this.burstTimer = 0;
        this.fireCooldown = rand(this.cfg.burstCooldown[0], this.cfg.burstCooldown[1]);
      }
    }
  }
  fireEnemyShot(dist) {
    const cfg = this.cfg;
    const muzzle = this.muzzleWorld;
    const px = player.pos.x, py = player.pos.y + 1.25, pz = player.pos.z;
    let tx = px, ty = py, tz = pz;
    const pSpeed = Math.hypot(player.vel.x, player.vel.z);
    let acc = cfg.acc * (1 + 0.035 * Math.min(6, Math.max(0, wave - 1)));
    acc *= clamp(1.12 - dist / 70, 0.35, 1.1);
    acc *= 1 - clamp(pSpeed / 12, 0, 0.45) * (player.sprinting ? 1.25 : 1);
    if (!player.grounded) acc *= 0.72;
    if (this.animSpeed > 1.2) acc *= 0.72;
    if (this.crouchT > 0.5) acc *= 1.12;
    if (player.invuln > 0) acc = 0;
    acc = clamp(acc, 0.04, 0.78);
    const willHit = Math.random() < acc;
    if (willHit) {
      tx += rand(-0.12, 0.12); ty += rand(-0.15, 0.1); tz += rand(-0.12, 0.12);
    } else {
      const dx0 = px - muzzle.x, dz0 = pz - muzzle.z;
      const l0 = Math.hypot(dx0, dz0) || 1;
      const rx = -dz0 / l0, rz = dx0 / l0;
      const side = rand(-1, 1) * rand(0.7, 2.2);
      const up = rand(-0.9, 1.8);
      tx = px + rx * side + (dx0 / l0) * rand(-0.8, 0.8);
      ty = py + up;
      tz = pz + rz * side + (dz0 / l0) * rand(-0.8, 0.8);
    }
    let dx = tx - muzzle.x, dy = ty - muzzle.y, dz = tz - muzzle.z;
    let len = Math.hypot(dx, dy, dz); if (len < 0.1) len = 0.1;
    dx /= len; dy /= len; dz /= len;
    const wh = rayWorld(muzzle.x, muzzle.y, muzzle.z, dx, dy, dz, len + 0.5);
    let endX, endY, endZ;
    if (wh && wh.t < len - 0.05) {
      endX = muzzle.x + dx * wh.t; endY = muzzle.y + dy * wh.t; endZ = muzzle.z + dz * wh.t;
      spawnImpactEffects(endX, endY, endZ, wh.nx, wh.ny, wh.nz, wh.mat, dx, dy, dz);
    } else if (willHit && !segmentBlocked(muzzle.x, muzzle.y, muzzle.z, px, py, pz)) {
      endX = tx; endY = ty; endZ = tz;
      const dmg = cfg.damage * (1 + 0.05 * Math.min(6, Math.max(0, wave - 1)));
      damagePlayer(dmg, this.pos.x, this.pos.z, 'bullet');
    } else {
      endX = tx + dx * rand(4, 12); endY = ty + dy * rand(4, 12); endZ = tz + dz * rand(4, 12);
      const wh2 = rayWorld(tx, ty, tz, dx, dy, dz, 20);
      if (wh2) {
        endX = tx + dx * wh2.t; endY = ty + dy * wh2.t; endZ = tz + dz * wh2.t;
        spawnImpactEffects(endX, endY, endZ, wh2.nx, wh2.ny, wh2.nz, wh2.mat, dx, dy, dz);
      }
      // 子弹从耳边飞过 → 呼啸声
      const camP = camera.position;
      const cdx = camP.x - muzzle.x, cdy = camP.y - muzzle.y, cdz = camP.z - muzzle.z;
      const proj = cdx * dx + cdy * dy + cdz * dz;
      if (proj > 2 && proj < len + 35) {
        const cx = muzzle.x + dx * proj, cy = muzzle.y + dy * proj, cz = muzzle.z + dz * proj;
        const missDist = Math.hypot(cx - camP.x, cy - camP.y, cz - camP.z);
        if (missDist < 1.9) {
          const rX = camera.matrixWorld.elements[0], rZ = camera.matrixWorld.elements[2];
          const sideSign = ((tx - camP.x) * rX + (tz - camP.z) * rZ) >= 0 ? 1 : -1;
          audio.sfxWhiz(sideSign * rand(0.3, 0.8));
        }
      }
    }
    // 曳光弹：靠近摄像机时截断，避免变成巨大光柱
    const cl = clipTracerEnd(muzzle.x, muzzle.y, muzzle.z, endX, endY, endZ);
    spawnTracer(muzzle.x, muzzle.y, muzzle.z, cl[0], cl[1], cl[2], { thickness: 0.026, life: 0.06, r: 2.0, g: 1.2, b: 0.5 });
    spawnMuzzleFlash(muzzle, { x: dx, y: dy, z: dz }, 0.95 * cfg.scale);
    audio.sfxGun(cfg.gunSound || 'ar', true, muzzle.x, muzzle.y, muzzle.z);
    this.recoilT = 1;
    this.aimPitch += 0.014;
    this.lastKnown.set(px, 0, pz);
  }
  updateAI(dt) {
    const cfg = this.cfg;
    this.stateT += dt;
    this.fireCooldown -= dt;
    this.grenadeCd -= dt;
    this.coverCd -= dt;
    this.dodgeCd -= dt;
    this.meleeCd -= dt;
    this.repathT -= dt;
    this.staggerT = Math.max(0, this.staggerT - dt);
    this.recoilT = damp(this.recoilT, 0, 14, dt);
    this.hitFlash = damp(this.hitFlash, 0, 12, dt);
    this.updateMatsFlash();
    if (this.reactTimer > 0) this.reactTimer -= dt;
    // ---- 感知 ----
    const px = player.pos.x, pz = player.pos.z;
    const dx = px - this.pos.x, dz = pz - this.pos.z;
    const dist = Math.hypot(dx, dz);
    const fwdX = -Math.sin(this.yaw), fwdZ = -Math.cos(this.yaw);
    const dot = (dx * fwdX + dz * fwdZ) / (dist + 0.001);
    const eyeY = this.pos.y + (1.62 - this.crouchT * 0.42) * cfg.scale;
    let visible = false;
    if (!player.dead && dist < 65) {
      if (dist < 5 || dot > cfg.fov || this.alerted) {
        if (!segmentBlocked(this.pos.x, eyeY, this.pos.z, px, 1.35, pz)) visible = true;
      }
    }
    this.visible = visible;
    if (visible) {
      this.lastKnown.set(px, 0, pz);
      this.timeSinceSeen = 0;
      if (!this.alerted) {
        if (this.reactTimer < 0) this.reactTimer = cfg.react * rand(0.85, 1.2);
        else if (this.reactTimer <= 0) this.alert(true, dist);
      }
    } else {
      if (!this.alerted) this.reactTimer = -1;
      this.timeSinceSeen += dt;
    }
    // ---- 被玩家瞄准 → 闪避 ----
    if (!player.dead && this.alerted && dist < 48 && dist > 3 && (this.state === 'engage' || this.state === 'chase')) {
      const pdx = this.pos.x - player.pos.x, pdz = this.pos.z - player.pos.z;
      const pd = Math.hypot(pdx, pdz) || 1;
      const aimDot = (pdx / pd) * playerForward.x + (pdz / pd) * playerForward.z;
      if (aimDot > 0.985) this.aimOnT += dt; else this.aimOnT = Math.max(0, this.aimOnT - dt * 2);
      if (this.aimOnT > 0.42 && this.dodgeCd <= 0) this.startDodge(px, pz);
    } else this.aimOnT = 0;
    // ---- 躲避玩家手雷 ----
    if (this.fleeT <= 0) {
      for (let i = 0; i < grenades.length; i++) {
        const g = grenades[i];
        if (!g.active || g.exploded) continue;
        const gd = Math.hypot(g.pos.x - this.pos.x, g.pos.z - this.pos.z);
        if (gd < 7.2 && g.fuse > 0.3) {
          this.fleeT = 1.3; this.fleeFrom.set(g.pos.x, 0, g.pos.z);
          this.crouchTarget = 0; this.atCover = false; this.path = [];
          break;
        }
      }
    }
    // ---- 状态机 ----
    if (this.fleeT > 0) {
      this.fleeT -= dt;
      const ax = this.pos.x - this.fleeFrom.x, az = this.pos.z - this.fleeFrom.z;
      const al = Math.hypot(ax, az);
      const dir = al > 0.05 ? { x: ax / al, z: az / al } : { x: rand(-1, 1), z: rand(-1, 1) };
      const beforeX = this.pos.x, beforeZ = this.pos.z;
      this.moveDirect(dir, cfg.sprintSpeed * 1.25, dt);
      if (Math.hypot(this.pos.x - beforeX, this.pos.z - beforeZ) < 0.01) {
        // 被挡住：沿切线逃
        const tx = -dir.z * this.strafeDir, tz = dir.x * this.strafeDir;
        this.moveDirect({ x: tx, z: tz }, cfg.sprintSpeed * 1.25, dt);
      }
      this.faceDir(dir.x, dir.z, dt, 10);
      this.crouchTarget = 0;
      this.aimPitch = damp(this.aimPitch, 0, 8, dt);
    } else {
      switch (this.state) {
        case 'patrol': {
          if (this.patrolWait > 0) {
            this.patrolWait -= dt;
            this.moveDirect({ x: 0, z: 0 }, 0, dt);
            this.yaw += Math.sin(gameTime * 0.7 + this.seed) * dt * 0.55;
            this.aimPitch = damp(this.aimPitch, 0, 4, dt);
            break;
          }
          if (!this.path || this.pathIdx >= this.path.length) {
            const p = randomWalkablePoint(this.pos.x, this.pos.z, 8, 20);
            if (p) {
              const path = findPath(this.pos.x, this.pos.z, p.x, p.z);
              if (path.length) { this.path = path; this.pathIdx = 0; }
              else this.patrolWait = 1.0;
            } else this.patrolWait = 1.0;
            break;
          }
          this.crouchTarget = 0;
          const arrived = this.followPath(1.55, dt, true);
          this.aimPitch = damp(this.aimPitch, 0, 4, dt);
          if (arrived) { this.patrolWait = rand(1.0, 2.6); this.path = []; }
          break;
        }
        case 'search': {
          if (visible && this.alerted) { this.state = dist < 32 ? 'engage' : 'chase'; this.stateT = 0; break; }
          if (this.repathT <= 0 && (!this.path || this.pathIdx >= this.path.length)) {
            this.path = findPath(this.pos.x, this.pos.z, this.lastKnown.x, this.lastKnown.z);
            this.pathIdx = 0; this.repathT = 2.0;
          }
          this.crouchTarget = 0;
          const arrived = this.followPath(cfg.speed * 1.2, dt, true);
          this.aimPitch = damp(this.aimPitch, 0, 5, dt);
          if (arrived) {
            this.searchLookT = (this.searchLookT || 0) + dt;
            this.yaw += Math.sin(gameTime * 1.3 + this.seed) * dt * 1.1;
            if (this.searchLookT > 4.0) {
              this.state = 'patrol'; this.stateT = 0; this.alerted = false; this.searchLookT = 0;
              this.path = []; this.patrolWait = 0.5;
            }
          } else this.searchLookT = 0;
          break;
        }
        case 'chase': {
          if (visible && dist < 30) { this.state = 'engage'; this.stateT = 0; break; }
          if (!visible && this.stateT > 8) { this.state = 'search'; this.stateT = 0; break; }
          const tx = visible ? px : this.lastKnown.x, tz = visible ? pz : this.lastKnown.z;
          if (this.repathT <= 0 || !this.path || this.pathIdx >= this.path.length) {
            this.path = findPath(this.pos.x, this.pos.z, tx, tz);
            this.pathIdx = 0; this.repathT = rand(0.6, 1.0);
          }
          this.crouchTarget = 0;
          const arrived = this.followPath(cfg.sprintSpeed, dt, !visible);
          if (visible) {
            this.faceDir(dx, dz, dt, 6);
            const targetPitch = Math.atan2(1.25 - 1.5 * cfg.scale, Math.max(2, dist));
            this.aimPitch = damp(this.aimPitch, targetPitch, 6, dt);
            if (dist < 18) this.updateBurst(dt, dist, true);
          } else {
            this.aimPitch = damp(this.aimPitch, 0, 6, dt);
          }
          if (arrived) {
            if (!visible) { this.state = 'search'; this.stateT = 0; this.searchLookT = 0; }
            else if (dist < 30) { this.state = 'engage'; this.stateT = 0; }
          }
          break;
        }
        case 'engage': {
          if (player.dead) { this.crouchTarget = 0; this.moveDirect({ x: 0, z: 0 }, 0, dt); break; }
          if (!visible) {
            this.lostT += dt;
            if (this.lostT > 0.9) { this.state = 'chase'; this.stateT = 0; this.repathT = 0; this.lostT = 0; }
            this.moveDirect({ x: 0, z: 0 }, 0, dt);
            break;
          }
          this.lostT = 0;
          this.faceDir(dx, dz, dt, 7);
          const eyeY2 = (1.62 - this.crouchT * 0.42) * cfg.scale;
          this.aimPitch = damp(this.aimPitch, Math.atan2(1.25 - eyeY2, Math.max(2, dist)), 8, dt);
          this.strafeT -= dt;
          if (this.strafeT <= 0) { this.strafeDir = Math.random() < 0.5 ? -1 : 1; this.strafeT = rand(1.1, 2.4); }
          const nx = dx / (dist + 0.001), nz = dz / (dist + 0.001);
          const rx = -nz, rz = nx;
          let radial = 0;
          if (this.type === 'rusher') radial = dist > 2.4 ? 1 : 0;
          else if (dist > cfg.preferMax) radial = 1;
          else if (dist < cfg.preferMin) radial = -1;
          const strafeK = this.type === 'rusher' ? 0.25 : 0.85;
          let mx = nx * radial + rx * this.strafeDir * strafeK;
          let mz = nz * radial + rz * this.strafeDir * strafeK;
          const ml = Math.hypot(mx, mz);
          if (ml > 0.01) { mx /= ml; mz /= ml; }
          const beforeX = this.pos.x, beforeZ = this.pos.z;
          const spd = cfg.speed * (radial > 0.5 ? 1.0 : 0.82);
          this.moveDirect({ x: mx, z: mz }, spd, dt);
          if (Math.hypot(this.pos.x - beforeX, this.pos.z - beforeZ) < spd * dt * 0.25) {
            this.strafeDir = -this.strafeDir; this.strafeT = rand(0.8, 1.6);
          }
          this.crouchTarget = 0;
          // 近战
          if (cfg.melee && dist < 1.75 && this.meleeCd <= 0 && !player.dead) {
            this.meleeCd = 1.15; this.recoilT = 1; this.staggerT = 0.15;
            damagePlayer(16 + (wave - 1) * 1.5, this.pos.x, this.pos.z, 'melee');
            audio.sfxHurt();
          }
          this.updateBurst(dt, dist, visible);
          // 投掷手雷
          if (cfg.grenade && this.grenadeCd <= 0 && dist > 8 && dist < 28 && visible) {
            let activeG = 0;
            for (const g of grenades) if (g.active) activeG++;
            if (activeG < 3) { this.grenadeCd = rand(9, 15); throwEnemyGrenade(this, px, pz); }
          }
          // 找掩体
          if (this.coverCd <= 0 && dist > 6 && this.hp < this.maxHp * 0.9) {
            this.coverCd = rand(6, 11);
            const cp = findCoverPoint(this.pos.x, this.pos.z, px, pz);
            if (cp) {
              this.coverPoint = cp; this.state = 'cover'; this.stateT = 0;
              this.peeking = false; this.atCover = false; this.coverT = rand(1.4, 2.4);
              this.path = findPath(this.pos.x, this.pos.z, cp.x, cp.z); this.pathIdx = 0;
            }
          }
          break;
        }
        case 'cover': {
          if (!this.coverPoint || player.dead) { this.state = player.dead ? 'patrol' : 'engage'; this.stateT = 0; this.crouchTarget = 0; break; }
          const cd = Math.hypot(this.coverPoint.x - this.pos.x, this.coverPoint.z - this.pos.z);
          if (!this.atCover) {
            if (this.repathT <= 0 || !this.path || this.pathIdx >= this.path.length) {
              this.path = findPath(this.pos.x, this.pos.z, this.coverPoint.x, this.coverPoint.z);
              this.pathIdx = 0; this.repathT = 1.0;
            }
            this.crouchTarget = 0;
            this.followPath(cfg.sprintSpeed, dt, true);
            this.aimPitch = damp(this.aimPitch, 0, 5, dt);
            if (cd < 1.3) { this.atCover = true; this.coverT = rand(1.4, 2.4); this.peeking = false; }
            if (this.stateT > 7) { this.state = 'engage'; this.stateT = 0; }
          } else {
            this.moveDirect({ x: 0, z: 0 }, 0, dt);
            this.faceDir(dx, dz, dt, 6);
            const eyeY3 = (1.62 - this.crouchT * 0.42) * cfg.scale;
            this.aimPitch = damp(this.aimPitch, Math.atan2(1.25 - eyeY3, Math.max(2, dist)), 6, dt);
            this.coverT -= dt;
            if (this.peeking) {
              this.crouchTarget = 0.1;
              if (this.coverT <= 0) { this.peeking = false; this.coverT = rand(1.8, 2.8); }
              // 探身射击：掩体本身挡住视线，探身期间视为可开火
              if (this.stateT > 0.4) this.updateBurst(dt, dist, true);
            } else {
              this.crouchTarget = 1;
              if (this.coverT <= 0) {
                this.peeking = true; this.coverT = rand(1.1, 1.8);
                // 选择能看见玩家的一侧探身
                this.peekOff = 1;
                const dP = Math.max(0.001, dist);
                for (const off of [1.0, -1.0]) {
                  const ax = this.pos.x - (pz - this.pos.z) / dP * off, az = this.pos.z + (px - this.pos.x) / dP * off;
                  if (circleFree(ax, az, 0.4) && !segmentBlocked(ax, 1.5, az, px, 1.35, pz)) { this.peekOff = off; break; }
                }
              }
              // 蹲下仍被看到：掩体失效，转入交战
              if (visible && this.stateT > 0.8) { this.state = 'engage'; this.stateT = 0; this.crouchTarget = 0; this.atCover = false; break; }
            }
            if (this.stateT > 10) { this.state = 'engage'; this.stateT = 0; this.atCover = false; }
          }
          break;
        }
        case 'dodge': {
          this.dodgeT -= dt;
          this.crouchTarget = 0;
          if (!player.dead) {
            this.faceDir(dx, dz, dt, 9);
            this.aimPitch = damp(this.aimPitch, Math.atan2(1.25 - 1.5 * cfg.scale, Math.max(2, dist)), 8, dt);
          }
          this.moveDirect(this.dodgeDir, cfg.sprintSpeed * 1.35, dt);
          if (visible) this.updateBurst(dt, dist, true);
          if (this.dodgeT <= 0) { this.state = this.prevState || 'engage'; this.stateT = 0; this.path = []; }
          break;
        }
        default: { this.state = 'patrol'; break; }
      }
    }
    this.crouchT = damp(this.crouchT, this.crouchTarget, 8, dt);
    this.updateAnimation(dt);
  }
  updateAnimation(dt) {
    const m = this.model, cfg = this.cfg;
    // 根节点变换
    this.root.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.root.rotation.y = this.yaw;
    // 掩体探身：向可射击的一侧侧移（仅视觉与枪口位置，不改变碰撞位置）
    const leanTarget = (this.state === 'cover' && this.peeking && this.atCover) ? this.peekOff * 0.95 : 0;
    this.leanCur = damp(this.leanCur || 0, leanTarget, 9, dt);
    if (Math.abs(this.leanCur) > 0.001) {
      this.root.position.x += Math.cos(this.yaw) * this.leanCur;
      this.root.position.z += -Math.sin(this.yaw) * this.leanCur;
    }
    const speed = Math.hypot(this.actualVX || 0, this.actualVZ || 0);
    this.animSpeed = damp(this.animSpeed, speed, 9, dt);
    const fwdX = -Math.sin(this.yaw), fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw), rightZ = -Math.sin(this.yaw);
    const vF = (this.actualVX || 0) * fwdX + (this.actualVZ || 0) * fwdZ;
    const vR = (this.actualVX || 0) * rightX + (this.actualVZ || 0) * rightZ;
    const strideLen = lerp(1.3, 2.45, clamp(this.animSpeed / 6, 0, 1));
    this.animPhase += dt * (this.animSpeed / strideLen) * PI * 2;
    // 脚步声音（按步态相位触发）
    const stepPhase = Math.floor(this.animPhase / PI);
    if (stepPhase !== this.lastStepPhase) {
      this.lastStepPhase = stepPhase;
      if (this.animSpeed > 0.8 && Math.hypot(this.pos.x - player.pos.x, this.pos.z - player.pos.z) < 18) {
        audio.sfxFootstep(this.animSpeed > 4.5, 0.55);
      }
    }
    const amp = clamp(this.animSpeed / 5.5, 0, 1);
    const crouch = this.crouchT;
    const phase = this.animPhase;
    const fwdAmp = clamp(Math.abs(vF) / (this.animSpeed + 0.35), 0, 1) * (this.animSpeed > 0.3 ? 1 : 0);
    const fwdSign = vF >= 0 ? 1 : -1;
    const sideK = clamp(vR / 4.5, -1, 1);
    const hipSwing = lerp(0.34, 0.8, amp);
    // 腿部：前进摆动 + 侧移外展（分开处理）
    m.legL.rotation.x = 1.05 * crouch + Math.sin(phase) * hipSwing * fwdAmp * fwdSign;
    m.legR.rotation.x = 1.05 * crouch - Math.sin(phase) * hipSwing * fwdAmp * fwdSign;
    m.kneeL.rotation.x = -(crouch * 1.95 + Math.max(0, Math.cos(phase)) * hipSwing * 1.15 * fwdAmp + 0.06);
    m.kneeR.rotation.x = -(crouch * 1.95 + Math.max(0, -Math.cos(phase)) * hipSwing * 1.15 * fwdAmp + 0.06);
    m.legL.rotation.z = -0.04 + Math.sin(phase) * 0.3 * sideK;
    m.legR.rotation.z = 0.04 - Math.sin(phase) * 0.3 * sideK;
    // 身体起伏与侧倾
    m.body.position.y = -0.38 * crouch + Math.abs(Math.sin(phase)) * 0.035 * amp;
    m.body.position.x = -sideK * 0.035;
    m.body.rotation.z = sideK * 0.05;
    // 躯干瞄准俯仰 + 受击踉跄
    const stag = this.staggerT;
    m.torsoPivot.rotation.x = this.aimPitch * 0.45 + 0.1 * amp + 0.16 * crouch - stag * 0.9;
    m.torsoPivot.rotation.y = -sideK * 0.12 + Math.sin(phase) * 0.05 * amp;
    m.torsoPivot.rotation.z = -sideK * 0.08 + (stag > 0 ? Math.sin(gameTime * 42 + this.seed) * stag * 0.35 : 0);
    m.headPivot.rotation.x = this.aimPitch * 0.4 - 0.05 * crouch;
    m.headPivot.rotation.y = 0;
    // 持枪
    m.gunGroup.position.set(0.13, 0.42, -0.27 + this.recoilT * 0.05);
    m.gunGroup.rotation.set(this.aimPitch * 0.3 - this.recoilT * 0.07, -0.04, 0.02);
    // 更新世界矩阵以求解 IK 与枪口位置
    this.root.updateMatrixWorld(true);
    m.headPivot.getWorldPosition(_ev1);
    this.headWorld.set(_ev1.x, _ev1.y + 0.13 * cfg.scale, _ev1.z);
    _ev2.copy(m.muzzleLocal).applyMatrix4(m.gunGroup.matrixWorld);
    this.muzzleWorld.copy(_ev2);
    // 双臂 IK 握枪
    _ev1.set(0, -0.09, 0.14);
    m.gunGroup.localToWorld(_ev1);
    m.torsoPivot.worldToLocal(_ev1);
    solveArmIK(m.armR, m.elbowR, _ev1, 0.55, -0.5, 0.45);
    _ev2.set(0, -0.07, -0.24);
    m.gunGroup.localToWorld(_ev2);
    m.torsoPivot.worldToLocal(_ev2);
    solveArmIK(m.armL, m.elbowL, _ev2, -0.55, -0.5, 0.45);
  }
  update(dt) {
    if (this.removing) return;
    if (this.dead) { this.updateDeath(dt); return; }
    this.updateAI(dt);
  }
}

// 曳光弹靠近摄像机时截断到镜头前 1.8m，避免近距离出现巨大光柱
function clipTracerEnd(sx, sy, sz, ex, ey, ez) {
  const cam = camera.position;
  const segX = ex - sx, segY = ey - sy, segZ = ez - sz;
  const len2 = segX * segX + segY * segY + segZ * segZ;
  if (len2 < 1e-6) return [ex, ey, ez];
  const cdx = cam.x - sx, cdy = cam.y - sy, cdz = cam.z - sz;
  let t = clamp01((cdx * segX + cdy * segY + cdz * segZ) / len2);
  const cx = sx + segX * t, cy = sy + segY * t, cz = sz + segZ * t;
  const d = Math.hypot(cx - cam.x, cy - cam.y, cz - cam.z);
  if (d >= 2.4) return [ex, ey, ez];
  const len = Math.sqrt(len2);
  const ux = segX / len, uy = segY / len, uz = segZ / len;
  const proj = (cdx * ux + cdy * uy + cdz * uz) - 1.8;
  const tt = clamp(proj / len, 0, 1);
  return [sx + segX * tt, sy + segY * tt, sz + segZ * tt];
}

// 玩家射线 vs 敌人（头部球体 + 躯干 AABB）
function rayEnemy(e, ox, oy, oz, dx, dy, dz, maxT) {
  const s = e.cfg.scale;
  // 头部球体
  const hx = e.headWorld.x, hy = e.headWorld.y, hz = e.headWorld.z;
  const hr = 0.185 * s;
  const ocx = ox - hx, ocy = oy - hy, ocz = oz - hz;
  const b = ocx * dx + ocy * dy + ocz * dz;
  const c = ocx * ocx + ocy * ocy + ocz * ocz - hr * hr;
  const disc = b * b - c;
  let headT = -1;
  if (disc >= 0) {
    const t = -b - Math.sqrt(disc);
    if (t > 0.05 && t < maxT) headT = t;
  }
  // 躯干 AABB
  const bw = 0.29 * s;
  const maxY = (1.56 - e.crouchT * 0.38) * s;
  const r = rayAABB(ox, oy, oz, dx, dy, dz, e.pos.x - bw, 0.22 * s, e.pos.z - bw, e.pos.x + bw, maxY, e.pos.z + bw, maxT);
  let bodyT = -1;
  if (r && r.t > 0.05 && r.t < maxT) bodyT = r.t;
  if (headT > 0 && (bodyT < 0 || headT <= bodyT)) return { t: headT, head: true };
  if (bodyT > 0) return { t: bodyT, head: false };
  if (headT > 0) return { t: headT, head: true };
  return null;
}

function notifyEnemiesNoise(x, y, z, radius) {
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.dead || e.removing) continue;
    const d = Math.hypot(e.pos.x - x, e.pos.z - z);
    if (d > radius) continue;
    if (!e.alerted) {
      if (Math.random() < clamp(1.15 - d / radius, 0.3, 1)) {
        e.alerted = true; e.reactTimer = -1;
        e.lastKnown.set(x, 0, z);
        e.state = 'search'; e.stateT = 0; e.path = []; e.repathT = 0;
        e.searchLookT = 0;
      }
    } else if (d < radius * 0.75) {
      e.lastKnown.set(x, 0, z);
    }
  }
}

function spawnEnemy(type, x, z) {
  const e = new Enemy(type, x, z);
  enemies.push(e);
  return e;
}
function updateEnemies(dt) {
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    e.update(dt);
    if (e.removing) enemies.splice(i, 1);
  }
  // 敌人之间简单分离，避免重叠
  for (let i = 0; i < enemies.length; i++) {
    const a = enemies[i];
    if (a.dead) continue;
    for (let j = i + 1; j < enemies.length; j++) {
      const b = enemies[j];
      if (b.dead) continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < 0.85 * 0.85 && d2 > 1e-5) {
        const d = Math.sqrt(d2), push = (0.85 - d) * 0.5;
        const ux = dx / d, uz = dz / d;
        a.pos.x -= ux * push; a.pos.z -= uz * push;
        b.pos.x += ux * push; b.pos.z += uz * push;
        resolveCircle(a.pos, 0.4); resolveCircle(b.pos, 0.4);
      }
    }
  }
  // 飞出的头盔物理
  for (let i = flyingHelmets.length - 1; i >= 0; i--) {
    const h = flyingHelmets[i];
    h.life += dt;
    h.vel.y -= 18 * dt;
    h.obj.position.addScaledVector(h.vel, dt);
    h.obj.rotation.x += h.spin.x * dt;
    h.obj.rotation.y += h.spin.y * dt;
    h.obj.rotation.z += h.spin.z * dt;
    if (h.obj.position.y < 0.16) {
      h.obj.position.y = 0.16;
      if (h.vel.y < -1.5) {
        h.vel.y = -h.vel.y * 0.35; h.vel.x *= 0.68; h.vel.z *= 0.68; h.spin.multiplyScalar(0.55);
        h.bounces++;
      } else {
        h.vel.set(0, 0, 0); h.spin.multiplyScalar(0.8);
      }
    }
    if (h.life > 8.5) h.obj.position.y -= dt * 0.32;
    if (h.life > 11.5) { scene.remove(h.obj); flyingHelmets.splice(i, 1); }
  }
}
