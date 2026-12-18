// Canvas 程序化贴图：粒子光斑、烟雾、火光、枯草、铁丝网、贴花、涂鸦、远景城市、招牌
import * as THREE from 'three';
import { PI } from '../core/utils.js';
import { makeCanvasTex } from './pbr.js';

export { CTEX, buildCanvasTextures };

/* ---------------- Canvas 程序化贴图（粒子/贴花/植被/远景/招牌） ---------------- */
const CTEX = {};
function buildCanvasTextures() {
  // 柔和光斑（加性粒子/火焰）
  CTEX.glow = makeCanvasTex(128, 128, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.75)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.22)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
  // 烟雾（不规则柔和云团）
  CTEX.smoke = makeCanvasTex(128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) {
      const rx = 24 + Math.random() * 28, ry = 24 + Math.random() * 28;
      const x = w / 2 + (Math.random() - 0.5) * 44, y = h / 2 + (Math.random() - 0.5) * 44;
      const g = c.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
      g.addColorStop(0, 'rgba(255,255,255,0.34)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.16)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.beginPath(); c.ellipse(x, y, rx, ry, Math.random() * PI, 0, PI * 2); c.fill();
    }
  });
  // 枪口星形火光
  CTEX.star = makeCanvasTex(128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.translate(w / 2, h / 2);
    c.globalCompositeOperation = 'lighter';
    const g0 = c.createRadialGradient(0, 0, 0, 0, 0, 26);
    g0.addColorStop(0, 'rgba(255,250,220,1)');
    g0.addColorStop(0.4, 'rgba(255,200,90,0.9)');
    g0.addColorStop(1, 'rgba(255,120,20,0)');
    c.fillStyle = g0; c.beginPath(); c.arc(0, 0, 26, 0, PI * 2); c.fill();
    const spikes = 7;
    for (let i = 0; i < spikes; i++) {
      const a = (i / spikes) * PI * 2 + Math.random() * 0.3;
      const len = (i % 2 === 0 ? 58 : 36) + Math.random() * 8;
      c.save(); c.rotate(a);
      const g = c.createLinearGradient(0, 0, len, 0);
      g.addColorStop(0, 'rgba(255,230,160,0.95)');
      g.addColorStop(1, 'rgba(255,120,20,0)');
      c.fillStyle = g;
      c.beginPath(); c.moveTo(0, -5); c.lineTo(len, 0); c.lineTo(0, 5); c.closePath(); c.fill();
      c.restore();
    }
  });
  // 枯草
  CTEX.grass = makeCanvasTex(64, 64, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) {
      const x0 = 6 + Math.random() * (w - 12);
      const lean = (Math.random() - 0.5) * 22;
      const hh = 22 + Math.random() * 34;
      const tone = 120 + Math.random() * 50;
      c.strokeStyle = `rgb(${tone + 30},${tone + 10},${tone * 0.45})`;
      c.lineWidth = 1.6 + Math.random() * 1.4;
      c.beginPath();
      c.moveTo(x0, h);
      c.quadraticCurveTo(x0 + lean * 0.3, h - hh * 0.6, x0 + lean, h - hh);
      c.stroke();
    }
  });
  // 铁丝网围栏（alphaTest）
  CTEX.fence = makeCanvasTex(128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.strokeStyle = 'rgba(175,180,185,0.95)';
    c.lineWidth = 2;
    for (let i = -8; i < 16; i++) {
      c.beginPath(); c.moveTo(i * 16, 0); c.lineTo(i * 16 + h, h); c.stroke();
      c.beginPath(); c.moveTo(i * 16, h); c.lineTo(i * 16 + h, 0); c.stroke();
    }
  }, { repeat: true });
  // 弹孔贴花
  CTEX.hole = makeCanvasTex(64, 64, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(2,2,2,1)');
    g.addColorStop(0.22, 'rgba(10,9,8,0.98)');
    g.addColorStop(0.4, 'rgba(40,36,32,0.72)');
    g.addColorStop(0.7, 'rgba(70,64,58,0.28)');
    g.addColorStop(1, 'rgba(80,75,70,0)');
    c.fillStyle = g; c.beginPath(); c.arc(w / 2, h / 2, w / 2, 0, PI * 2); c.fill();
    c.strokeStyle = 'rgba(10,10,10,0.65)'; c.lineWidth = 1.2;
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * PI * 2, l = 9 + Math.random() * 16;
      c.beginPath(); c.moveTo(w / 2 + Math.cos(a) * 5, h / 2 + Math.sin(a) * 5);
      c.lineTo(w / 2 + Math.cos(a) * l, h / 2 + Math.sin(a) * l); c.stroke();
    }
  });
  // 爆炸焦痕
  CTEX.scorch = makeCanvasTex(128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    for (let i = 0; i < 18; i++) {
      const x = w / 2 + (Math.random() - 0.5) * 46, y = h / 2 + (Math.random() - 0.5) * 46;
      const r = 18 + Math.random() * 30;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(8,7,6,0.5)');
      g.addColorStop(0.6, 'rgba(12,10,8,0.28)');
      g.addColorStop(1, 'rgba(12,10,8,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, PI * 2); c.fill();
    }
    const g2 = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, 26);
    g2.addColorStop(0, 'rgba(4,4,4,0.9)'); g2.addColorStop(1, 'rgba(4,4,4,0)');
    c.fillStyle = g2; c.fillRect(0, 0, w, h);
  });
  // 涂鸦（4 种）
  const graffitiTexts = ['NO FUTURE', 'ASHEN', 'RUST', 'DANGER'];
  const graffitiColors = ['#e0483a', '#e8d24a', '#58c8d8', '#f08a3a'];
  CTEX.graffiti = graffitiTexts.map((txt, idx) => makeCanvasTex(256, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.save();
    c.translate(w / 2, h / 2 + 6);
    c.rotate((idx % 2 ? 1 : -1) * 0.06);
    c.font = '900 58px Impact, "Arial Black", sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.shadowColor = graffitiColors[idx]; c.shadowBlur = 14;
    c.fillStyle = graffitiColors[idx];
    c.globalAlpha = 0.82;
    c.fillText(txt, 0, 0);
    c.shadowBlur = 0; c.globalAlpha = 0.9;
    c.lineWidth = 3; c.strokeStyle = 'rgba(15,12,10,0.7)';
    c.strokeText(txt, 2, 2);
    // 喷溅与下滴
    for (let i = 0; i < 16; i++) {
      const x = (Math.random() - 0.5) * 200, y = (Math.random() - 0.5) * 54;
      c.fillStyle = graffitiColors[idx]; c.globalAlpha = 0.25 + Math.random() * 0.35;
      c.beginPath(); c.arc(x, y, 1 + Math.random() * 3, 0, PI * 2); c.fill();
    }
    for (let i = 0; i < 5; i++) {
      const x = (Math.random() - 0.5) * 160, y0 = 6 + Math.random() * 10, l = 12 + Math.random() * 26;
      c.globalAlpha = 0.45; c.fillRect(x, y0, 2, l);
    }
    c.restore();
  }));
  // 远景城市剪影（带亮窗）
  CTEX.city = makeCanvasTex(1024, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    let x = 0;
    while (x < w) {
      const bw = 28 + Math.random() * 52;
      const bh = 60 + Math.random() * 160;
      const y0 = h - bh;
      const tone = 18 + Math.random() * 14;
      c.fillStyle = `rgb(${tone},${tone + 3},${tone + 9})`;
      c.fillRect(x, y0, bw, bh);
      // 楼顶结构
      if (Math.random() < 0.5) c.fillRect(x + bw * 0.3, y0 - 8 - Math.random() * 14, bw * 0.25, 18);
      // 亮窗
      const cols = Math.floor(bw / 7), rows = Math.floor(bh / 9);
      for (let r = 1; r < rows; r++) {
        for (let q = 0; q < cols; q++) {
          if (Math.random() < 0.26) {
            const warm = Math.random() < 0.75;
            c.fillStyle = warm ? `rgba(255,${170 + Math.random() * 50},${80 + Math.random() * 40},${0.5 + Math.random() * 0.45})`
              : `rgba(${130 + Math.random() * 60},${190 + Math.random() * 40},255,${0.4 + Math.random() * 0.4})`;
            c.fillRect(x + 2 + q * 7, y0 + r * 9, 3.5, 4.5);
          }
        }
      }
      x += bw + 2 + Math.random() * 8;
    }
  });
  // 招牌 / 霓虹灯
  const makeSign = (txt, color, bg, sub) => makeCanvasTex(512, 160, (c, w, h) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    c.strokeStyle = color; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16);
    c.font = '900 82px "Microsoft YaHei", "PingFang SC", sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.shadowColor = color; c.shadowBlur = 22;
    c.fillStyle = color;
    c.fillText(txt, w / 2, h / 2 + (sub ? -8 : 4));
    if (sub) {
      c.font = '700 26px Arial, sans-serif'; c.shadowBlur = 10;
      c.fillStyle = '#ffffff'; c.globalAlpha = 0.85;
      c.fillText(sub, w / 2, h - 34);
    }
  });
  CTEX.signs = {
    shop: makeSign('便利店 24H', '#ff5a4a', '#1a0c0c', 'C O N V E N I E N C E'),
    bar: makeSign('酒吧 BAR', '#4ad8ff', '#0a141a', 'O P E N'),
    gas: makeSign('加油站', '#ffb23a', '#1a1208', 'G A S   S T A T I O N'),
    factory: makeSign('灰烬机械厂', '#d8d2c0', '#14161a', 'ASHEN WORKS · 1987'),
  };
  // 车身/警示条纹
  CTEX.hazard = makeCanvasTex(128, 128, (c, w, h) => {
    c.fillStyle = '#d8a51e'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#151515';
    for (let i = -h; i < w + h; i += 32) {
      c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 16, 0); c.lineTo(i + 16 + h, h); c.lineTo(i + h, h); c.closePath(); c.fill();
    }
  }, { repeat: true });
  // 卷帘门条纹
  CTEX.shutter = makeCanvasTex(64, 128, (c, w, h) => {
    for (let y = 0; y < h; y += 8) {
      const g = c.createLinearGradient(0, y, 0, y + 8);
      g.addColorStop(0, '#5a6066'); g.addColorStop(0.5, '#7a8088'); g.addColorStop(1, '#3a3f45');
      c.fillStyle = g; c.fillRect(0, y, w, 8);
    }
  }, { repeat: true });
  // 条纹遮阳篷
  CTEX.awning = makeCanvasTex(128, 128, (c, w, h) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = (i % 2 === 0) ? '#b53a2e' : '#e2d6bd';
      c.fillRect(i * 16, 0, 16, h);
    }
    c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(0, h * 0.72, w, h * 0.28);
  }, { repeat: true });
}
