// 音频系统：Web Audio API 实时合成全部音效（枪声、爆炸、脚步、换弹、环境声、空间化 HRTF）
import * as THREE from 'three';
import { clamp, rand, randInt } from '../core/utils.js';
import { fireSpots } from '../world/worldState.js';

export { GUN_AUDIO, AudioSys, audio };

/* ============================================================================
 *  六、音频（Web Audio API 实时合成）
 * ========================================================================== */
const GUN_AUDIO = {
  ar: { crack: 0.55, body: 0.55, bodyFreq: 820, low: 0.8, lowF: 125, dur: 0.2, mech: 0.22, rate: 1.0 },
  smg: { crack: 0.45, body: 0.45, bodyFreq: 1250, low: 0.55, lowF: 155, dur: 0.14, mech: 0.28, rate: 1.15 },
  shotgun: { crack: 0.75, body: 0.75, bodyFreq: 460, low: 1.05, lowF: 82, dur: 0.38, mech: 0.3, rate: 0.82 },
  dmr: { crack: 0.8, body: 0.65, bodyFreq: 640, low: 1.0, lowF: 92, dur: 0.32, mech: 0.3, rate: 0.86 },
};
class AudioSys {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.lpos = new THREE.Vector3();
    this.fireLoops = [];
    this.distTimer = 6;
    this.heartbeatT = 0;
    this._lastShell = 0;
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      const ctx = this.ctx;
      this.master = ctx.createGain(); this.master.gain.value = 0.82;
      this.comp = ctx.createDynamicsCompressor();
      this.comp.threshold.value = -14; this.comp.knee.value = 22; this.comp.ratio.value = 8;
      this.comp.attack.value = 0.003; this.comp.release.value = 0.25;
      this.master.connect(this.comp); this.comp.connect(ctx.destination);
      // 卷积混响（程序化脉冲响应，营造空旷室外感）
      this.reverb = ctx.createConvolver();
      this.reverb.buffer = this._makeIR(2.7);
      this.reverbGain = ctx.createGain(); this.reverbGain.gain.value = 0.34;
      this.reverb.connect(this.reverbGain); this.reverbGain.connect(this.master);
      // 白噪声缓冲
      const len = Math.floor(ctx.sampleRate * 2);
      this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.ready = true;
      this._startAmbience();
    } catch (e) {
      console.warn('音频初始化失败', e);
      this.ready = false;
    }
  }
  _makeIR(dur) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const decay = Math.pow(1 - t, 2.8);
        lp = lp * 0.68 + (Math.random() * 2 - 1) * 0.32;
        d[i] = lp * decay * (1 - Math.exp(-i / (ctx.sampleRate * 0.012)));
      }
    }
    return buf;
  }
  _setPos(node, x, y, z) {
    if (node.positionX) {
      node.positionX.value = x; node.positionY.value = y; node.positionZ.value = z;
    } else if (node.setPosition) node.setPosition(x, y, z);
  }
  updateListener(pos, fwd, up) {
    if (!this.ready) return;
    this.lpos.copy(pos);
    const L = this.ctx.listener;
    if (L.positionX) {
      L.positionX.value = pos.x; L.positionY.value = pos.y; L.positionZ.value = pos.z;
      L.forwardX.value = fwd.x; L.forwardY.value = fwd.y; L.forwardZ.value = fwd.z;
      L.upX.value = up.x; L.upY.value = up.y; L.upZ.value = up.z;
    } else if (L.setPosition) {
      L.setPosition(pos.x, pos.y, pos.z);
      L.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z);
    }
  }
  _spatial(x, y, z, opts = {}) {
    const ctx = this.ctx;
    const p = ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = opts.ref ?? 4;
    p.maxDistance = opts.max ?? 180;
    p.rolloffFactor = opts.roll ?? 1.1;
    this._setPos(p, x, y, z);
    p.connect(this.master);
    const send = ctx.createGain(); send.gain.value = opts.send ?? 0.5;
    p.connect(send); send.connect(this.reverb);
    const dist = Math.hypot(x - this.lpos.x, y - this.lpos.y, z - this.lpos.z);
    let input = p;
    if (opts.lp !== false) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = clamp(11000 / (1 + dist * 0.045), 420, 12000);
      f.connect(p); input = f;
    }
    return { input, dist };
  }
  _direct(gainVal = 1) {
    const ctx = this.ctx;
    const g = ctx.createGain(); g.gain.value = gainVal;
    g.connect(this.master);
    const send = ctx.createGain(); send.gain.value = 0.32;
    g.connect(send); send.connect(this.reverb);
    return g;
  }
  _noise(t0, dur, peak, type, freq, q, out, rate = 1, attack = 0.002) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf; src.loop = true; src.playbackRate.value = rate;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + dur);
    src.connect(f); f.connect(g); g.connect(out);
    src.start(t0); src.stop(t0 + attack + dur + 0.06);
    return { src, filter: f, gain: g };
  }
  _tone(t0, dur, peak, type, f0, f1, out, attack = 0.003) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(Math.max(1, f0), t0);
    if (f1 !== undefined) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + dur);
    o.connect(g); g.connect(out);
    o.start(t0); o.stop(t0 + attack + dur + 0.06);
    return { o, g };
  }

  /* ---- 枪声：高频爆裂 + 中频枪体 + 低频冲击 + 机械声 ---- */
  sfxGun(id, isEnemy = false, x = 0, y = 0, z = 0) {
    if (!this.ready) return;
    const ctx = this.ctx, cfg = GUN_AUDIO[id] || GUN_AUDIO.ar;
    let out, delay = 0;
    if (isEnemy) {
      const sp = this._spatial(x, y, z, { ref: 5, max: 220, roll: 1.05, send: 0.55 });
      out = sp.input; delay = Math.min(0.5, sp.dist / 343);
    } else {
      out = this._direct(0.72);
    }
    const t0 = ctx.currentTime + delay + rand(0, 0.006);
    const rate = cfg.rate * rand(0.94, 1.06);
    // 高频爆裂
    this._noise(t0, 0.045 + cfg.dur * 0.12, cfg.crack * 0.9, 'highpass', 1800 * rate, 0.7, out, rate, 0.0008);
    // 中频枪体
    this._noise(t0, cfg.dur * 0.72, cfg.body * 0.85, 'bandpass', cfg.bodyFreq * rate, 0.85, out, rate, 0.0015);
    // 低频冲击
    this._tone(t0, cfg.dur * 0.62, cfg.low * 0.8, 'sine', cfg.lowF * 1.9, cfg.lowF * 0.42, out, 0.002);
    // 机械声（枪机）
    this._noise(t0 + 0.035, 0.028, cfg.mech * 0.35, 'highpass', 3200 * rate, 1.2, out, 1.2, 0.001);
    if (id === 'shotgun') this._noise(t0 + 0.01, 0.25, 0.28, 'lowpass', 700, 0.5, out, 0.6, 0.005);
  }
  /* ---- 爆炸：低频轰鸣 + 碎片噼啪 + 远处回声 ---- */
  sfxExplosion(x, y, z, size = 1) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const sp = this._spatial(x, y, z, { ref: 8, max: 400, roll: 0.95, send: 0.75 });
    const out = sp.input;
    const delay = Math.min(0.6, sp.dist / 343);
    const t0 = ctx.currentTime + delay;
    this._tone(t0, 0.85, 1.0 * size, 'sine', 82, 24, out, 0.004);
    this._noise(t0, 1.0, 0.85 * size, 'lowpass', 220, 0.5, out, 0.55, 0.004);
    this._noise(t0, 0.28, 0.5 * size, 'bandpass', 850, 0.6, out, 0.9, 0.002);
    this._noise(t0, 0.12, 0.35 * size, 'highpass', 2200, 0.7, out, 1.0, 0.001);
    for (let i = 0; i < 6; i++) {
      this._noise(t0 + rand(0.06, 0.55), rand(0.02, 0.05), rand(0.1, 0.22), 'highpass', rand(1600, 4200), 1.5, out, rand(0.8, 1.3), 0.001);
    }
    // 远处回声（额外延迟经混响）
    if (this.ready) {
      const g = ctx.createGain(); g.gain.value = 0.28;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
      g.connect(f); f.connect(this.reverb);
      this._noise(t0 + 0.18, 0.9, 0.5 * size, 'lowpass', 320, 0.4, g, 0.5, 0.02);
    }
  }
  sfxFootstep(sprint = false, vol = 1) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    const out = this._direct(sprint ? 0.4 : 0.26);
    const f = rand(0.9, 1.1);
    this._noise(t0, sprint ? 0.085 : 0.07, 0.32 * vol, 'bandpass', (sprint ? 340 : 240) * f, 1.1, out, 1, 0.002);
    this._tone(t0, 0.07, 0.22 * vol, 'sine', 95 * f, 55 * f, out, 0.002);
  }
  sfxLand(v = 1) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    const out = this._direct(0.55);
    this._noise(t0, 0.16, 0.5 * v, 'lowpass', 300, 0.6, out, 0.7, 0.003);
    this._tone(t0, 0.14, 0.5 * v, 'sine', 80, 42, out, 0.003);
  }
  sfxJump() {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    this._noise(t0, 0.08, 0.16, 'bandpass', 300, 1.0, this._direct(0.35), 1, 0.004);
  }
  /* ---- 换弹各阶段 ---- */
  sfxReload(stage, id = 'ar') {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    const out = this._direct(0.55);
    if (stage === 'magout') {
      this._noise(t0, 0.05, 0.32, 'bandpass', 1200, 2, out, 1, 0.001);
      this._noise(t0 + 0.06, 0.12, 0.2, 'bandpass', 700, 1.2, out, 0.8, 0.01);
      this._tone(t0, 0.05, 0.15, 'triangle', 900, 520, out, 0.001);
    } else if (stage === 'magin') {
      this._noise(t0, 0.06, 0.38, 'lowpass', 520, 0.9, out, 0.8, 0.002);
      this._tone(t0, 0.06, 0.25, 'sine', 170, 90, out, 0.002);
      this._noise(t0 + 0.07, 0.035, 0.3, 'highpass', 2400, 1.5, out, 1, 0.001);
    } else if (stage === 'bolt') {
      this._noise(t0, 0.03, 0.36, 'highpass', 2600, 1.6, out, 1, 0.001);
      this._noise(t0 + 0.08, 0.04, 0.4, 'bandpass', 1500, 1.4, out, 1, 0.001);
      this._tone(t0 + 0.08, 0.04, 0.16, 'triangle', 1300, 700, out, 0.001);
    } else if (stage === 'pump') {
      this._noise(t0, 0.05, 0.4, 'bandpass', 950, 1.3, out, 1, 0.002);
      this._noise(t0 + 0.11, 0.06, 0.42, 'bandpass', 720, 1.1, out, 0.85, 0.002);
      this._tone(t0 + 0.11, 0.05, 0.2, 'triangle', 420, 220, out, 0.002);
    } else if (stage === 'shell') {
      this._noise(t0, 0.04, 0.28, 'bandpass', 1400, 1.5, out, 1, 0.001);
      this._tone(t0, 0.05, 0.14, 'triangle', 780, 480, out, 0.001);
    } else if (stage === 'empty') {
      this._noise(t0, 0.02, 0.3, 'highpass', 3000, 2, out, 1, 0.001);
      this._tone(t0, 0.03, 0.12, 'square', 1100, 800, out, 0.001);
    }
  }
  /* ---- 弹壳落地叮当声 ---- */
  shellClink(x, y, z, vol = 0.3) {
    if (!this.ready) return;
    const now = performance.now();
    if (now - this._lastShell < 25) return;
    this._lastShell = now;
    const ctx = this.ctx;
    const sp = this._spatial(x, y, z, { ref: 0.8, max: 22, roll: 1.6, send: 0.25, lp: false });
    const t0 = ctx.currentTime;
    const f = rand(2200, 3200);
    this._tone(t0, 0.06, vol * 0.45, 'triangle', f, f * 0.92, sp.input, 0.001);
    this._tone(t0, 0.045, vol * 0.28, 'triangle', f * 1.52, f * 1.4, sp.input, 0.001);
    this._noise(t0, 0.02, vol * 0.2, 'highpass', 4500, 1, sp.input, 1, 0.001);
  }
  ricochet(x, y, z) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const sp = this._spatial(x, y, z, { ref: 3, max: 90, roll: 1.2, send: 0.5, lp: false });
    const t0 = ctx.currentTime;
    const f = rand(2200, 3400);
    this._tone(t0, rand(0.16, 0.3), 0.26, 'sine', f, f * rand(0.32, 0.48), sp.input, 0.001);
    this._noise(t0, 0.03, 0.2, 'highpass', 2800, 1.2, sp.input, 1, 0.001);
  }
  sfxWhiz(pan = 0) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    const out = ctx.createGain(); out.gain.value = 0.3;
    let node = out;
    if (ctx.createStereoPanner) {
      const sp = ctx.createStereoPanner(); sp.pan.value = clamp(pan, -1, 1);
      out.connect(sp); sp.connect(this.master);
    } else out.connect(this.master);
    const n = this._noise(t0, 0.16, 0.55, 'bandpass', 2600, 2.2, out, 1, 0.03);
    n.filter.frequency.exponentialRampToValueAtTime(650, t0 + 0.17);
  }
  sfxHitmarker(kind = 'hit') {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    const out = this._direct(0.5);
    if (kind === 'head') {
      this._tone(t0, 0.045, 0.34, 'triangle', 1750, 1500, out, 0.001);
      this._noise(t0, 0.02, 0.16, 'highpass', 3500, 1, out, 1, 0.001);
    } else if (kind === 'kill') {
      this._tone(t0, 0.05, 0.36, 'triangle', 1350, 1250, out, 0.001);
      this._tone(t0 + 0.055, 0.09, 0.38, 'triangle', 1950, 1850, out, 0.001);
    } else {
      this._tone(t0, 0.035, 0.3, 'triangle', 1100, 1000, out, 0.001);
    }
  }
  sfxHurt() {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    const out = this._direct(0.7);
    this._tone(t0, 0.18, 0.55, 'sine', 120, 55, out, 0.002);
    this._noise(t0, 0.14, 0.4, 'lowpass', 420, 0.7, out, 0.7, 0.002);
    this._noise(t0, 0.04, 0.18, 'bandpass', 1500, 1.5, out, 1, 0.001);
  }
  sfxHeartbeat() {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    const out = this._direct(0.6);
    this._tone(t0, 0.12, 0.42, 'sine', 62, 40, out, 0.008);
    this._tone(t0 + 0.17, 0.14, 0.32, 'sine', 56, 36, out, 0.008);
  }
  sfxPin() {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    const out = this._direct(0.5);
    this._tone(t0, 0.12, 0.22, 'triangle', 2100, 1850, out, 0.001);
    this._noise(t0, 0.025, 0.24, 'highpass', 3200, 1.5, out, 1, 0.001);
  }
  sfxBounce(x, y, z, vol = 0.5) {
    if (!this.ready) return;
    const sp = this._spatial(x, y, z, { ref: 1.5, max: 40, roll: 1.4, send: 0.35, lp: false });
    const t0 = this.ctx.currentTime;
    this._noise(t0, 0.06, vol * 0.4, 'bandpass', 520, 1.2, sp.input, 1, 0.001);
    this._tone(t0, 0.06, vol * 0.24, 'triangle', 880, 640, sp.input, 0.001);
  }
  sfxWhistle(delay = 0, dur = 0.75) {
    if (!this.ready) return;
    if (!isFinite(delay)) delay = 0;
    if (!isFinite(dur) || dur <= 0) dur = 0.75;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + Math.max(0, delay);
    const out = this._direct(0.55);
    const n = this._noise(t0, dur, 0.5, 'bandpass', 1900, 2.4, out, 1, dur * 0.75);
    n.filter.frequency.exponentialRampToValueAtTime(520, t0 + dur);
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(1750, t0);
    o.frequency.exponentialRampToValueAtTime(380, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.16, t0 + dur * 0.85);
    g.gain.linearRampToValueAtTime(0.0001, t0 + dur + 0.02);
    o.connect(g); g.connect(out);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  sfxStreak() {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    const out = this._direct(0.5);
    this._tone(t0, 0.12, 0.25, 'triangle', 660, 660, out, 0.005);
    this._tone(t0 + 0.12, 0.22, 0.3, 'triangle', 880, 880, out, 0.005);
    this._tone(t0 + 0.12, 0.25, 0.14, 'sine', 1320, 1320, out, 0.005);
  }
  sfxWaveStart() {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    const out = this._direct(0.5);
    this._tone(t0, 0.5, 0.22, 'sawtooth', 70, 110, out, 0.15);
    this._tone(t0 + 0.2, 0.4, 0.16, 'sine', 140, 220, out, 0.08);
  }

  /* ---- 环境声：风、火焰、远处随机爆炸/枪声 ---- */
  _startAmbience() {
    const ctx = this.ctx;
    // 风声
    const wind = ctx.createBufferSource(); wind.buffer = this.noiseBuf; wind.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 360; lp.Q.value = 0.5;
    const wg = ctx.createGain(); wg.gain.value = 0.11;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09;
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.05;
    lfo.connect(lfoG); lfoG.connect(wg.gain); lfo.start();
    const lfo2 = ctx.createOscillator(); lfo2.frequency.value = 0.06;
    const lfo2G = ctx.createGain(); lfo2G.gain.value = 110;
    lfo2.connect(lfo2G); lfo2G.connect(lp.frequency); lfo2.start();
    wind.connect(lp); lp.connect(wg); wg.connect(this.master);
    const wsend = ctx.createGain(); wsend.gain.value = 0.3; wg.connect(wsend); wsend.connect(this.reverb);
    wind.start();
    // 火焰空间化循环声
    for (const f of fireSpots) {
      if (!f.sound) continue;
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true; src.playbackRate.value = rand(0.7, 1.15);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = rand(420, 700); bp.Q.value = 0.7;
      const g = ctx.createGain(); g.gain.value = 0.0;
      const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 2.5; p.maxDistance = 45; p.rolloffFactor = 1.5;
      this._setPos(p, f.x, f.y, f.z);
      p.connect(this.master);
      src.connect(bp); bp.connect(g); g.connect(p);
      src.start();
      this.fireLoops.push({ gain: g, base: 0.16 * f.scale, phase: rand(0, 10) });
    }
  }
  update(dt) {
    if (!this.ready) return;
    // 火焰声噼啪起伏
    for (const fl of this.fireLoops) {
      fl.phase += dt * rand(6, 14);
      const crackle = 0.65 + 0.35 * Math.sin(fl.phase) * Math.sin(fl.phase * 2.3 + 1.7);
      fl.gain.gain.value = fl.base * crackle;
    }
    // 远处随机事件
    this.distTimer -= dt;
    if (this.distTimer <= 0) {
      this.distTimer = rand(7, 16);
      if (Math.random() < 0.5) this._distantExplosion(); else this._distantGunfire();
    }
  }
  _distantExplosion() {
    const ctx = this.ctx, t0 = ctx.currentTime + rand(0, 0.4);
    const g = ctx.createGain(); g.gain.value = 0.2;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = rand(160, 280);
    g.connect(lp); lp.connect(this.master);
    const send = ctx.createGain(); send.gain.value = 0.8; lp.connect(send); send.connect(this.reverb);
    this._tone(t0, 0.9, 0.5, 'sine', 65, 28, g, 0.02);
    this._noise(t0, 1.2, 0.45, 'lowpass', 260, 0.5, g, 0.5, 0.03);
  }
  _distantGunfire() {
    const ctx = this.ctx;
    const g = ctx.createGain(); g.gain.value = 0.1;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    g.connect(lp); lp.connect(this.master);
    const send = ctx.createGain(); send.gain.value = 0.9; lp.connect(send); send.connect(this.reverb);
    const shots = randInt(3, 7);
    let t = ctx.currentTime + rand(0.1, 0.6);
    for (let i = 0; i < shots; i++) {
      this._noise(t, 0.07, 0.45, 'bandpass', rand(600, 1100), 0.8, g, rand(0.8, 1.1), 0.002);
      this._tone(t, 0.08, 0.22, 'sine', rand(100, 150), 45, g, 0.003);
      t += rand(0.09, 0.16);
      if (Math.random() < 0.25) t += rand(0.4, 0.9);
    }
  }
}
const audio = new AudioSys();

