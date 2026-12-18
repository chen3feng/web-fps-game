// 黄昏天空盒 + PMREM 环境贴图 + 雾 + 太阳平行光 / 半球光
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { PI, DEG } from '../core/utils.js';
import { renderer, scene } from '../core/state.js';

export { sunDir, sky, sunLight, hemiLight, envRT, initSky };

let sky = null, sunLight = null, hemiLight = null, envRT = null;
const sunDir = new THREE.Vector3(0.5, 0.15, 0.85);

/* ---------------- 天空 + PMREM 环境贴图 ---------------- */
function patchSky(skyObj, factor) {
  const m = skyObj.material;
  m.fragmentShader = m.fragmentShader.replace('gl_FragColor = vec4( retColor, 1.0 );', 'gl_FragColor = vec4( retColor * ' + factor.toFixed(3) + ', 1.0 );');
  m.needsUpdate = true;
}
function initSky() {
  // 黄昏低角度太阳
  const elev = 8.5 * DEG, azim = 212 * DEG;
  sunDir.setFromSphericalCoords(1, PI / 2 - elev, azim).normalize();
  sky = new Sky();
  sky.scale.setScalar(400000);
  const u = sky.material.uniforms;
  u.turbidity.value = 8.5;
  u.rayleigh.value = 1.45;
  u.mieCoefficient.value = 0.0065;
  u.mieDirectionalG.value = 0.83;
  u.sunPosition.value.copy(sunDir);
  patchSky(sky, 0.58);
  scene.add(sky);
  // 用同样的天空生成 PMREM 环境贴图
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const sky2 = new Sky();
  sky2.scale.setScalar(1000);
  const u2 = sky2.material.uniforms;
  u2.turbidity.value = u.turbidity.value;
  u2.rayleigh.value = u.rayleigh.value;
  u2.mieCoefficient.value = u.mieCoefficient.value;
  u2.mieDirectionalG.value = u.mieDirectionalG.value;
  u2.sunPosition.value.copy(sunDir);
  patchSky(sky2, 0.58);
  envScene.add(sky2);
  envRT = pmrem.fromScene(envScene, 0.02, 0.1, 2000);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();
  // 指数雾，颜色贴近地平线暖色
  scene.fog = new THREE.FogExp2(0x8f6a55, 0.0082);
  // 太阳平行光（暖色）+ 半球光（冷天光/暖地面）
  sunLight = new THREE.DirectionalLight(0xffb070, 3.3);
  sunLight.castShadow = true;
  const sc = sunLight.shadow.camera;
  sc.left = -42; sc.right = 42; sc.top = 42; sc.bottom = -42; sc.near = 20; sc.far = 230;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.04;
  sunLight.shadow.mapSize.set(1024, 1024);
  scene.add(sunLight);
  scene.add(sunLight.target);
  hemiLight = new THREE.HemisphereLight(0x8fa8cc, 0x4a3a30, 0.7);
  scene.add(hemiLight);
}
