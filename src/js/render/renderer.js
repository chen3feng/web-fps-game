// WebGL 渲染器 / 场景 / 主相机初始化
import * as THREE from 'three';
import { $ } from '../core/utils.js';
import { BASE_FOV } from '../core/config.js';
import { setRenderer, setScene, setCamera, setMaxAniso } from '../core/state.js';

export { initRenderer, baseW, baseH, setBaseSize };

let baseW = 2, baseH = 2; // 渲染基准分辨率（受设备像素比限制）
function setBaseSize(w, h) { baseW = w; baseH = h; }

/* ---------------- 渲染器 ---------------- */
function initRenderer() {
  const app = $('app');
  const r = new THREE.WebGLRenderer({ antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
  r.setPixelRatio(1);
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.shadowMap.autoUpdate = true;
  r.autoClear = true;
  app.appendChild(r.domElement);
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x0b0d12);
  const cam = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.06, 420);
  cam.rotation.order = 'YXZ';
  s.add(cam);
  setRenderer(r);
  setScene(s);
  setCamera(cam);
  setMaxAniso(Math.min(8, r.capabilities.getMaxAnisotropy()));
  const w = Math.max(2, Math.floor(window.innerWidth * Math.min(window.devicePixelRatio || 1, 1.25)));
  const h = Math.max(2, Math.floor(window.innerHeight * Math.min(window.devicePixelRatio || 1, 1.25)));
  setBaseSize(w, h);
  r.setSize(w, h, false);
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
}
