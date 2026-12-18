# 02 · 渲染管线与后期处理

相关文件：[renderer.js](../src/js/render/renderer.js)、[sky.js](../src/js/render/sky.js)、[lights.js](../src/js/render/lights.js)、[passes.js](../src/js/render/passes.js)、[post.js](../src/js/render/post.js)、[weaponSystem.js](../src/js/weapons/weaponSystem.js) 中的武器场景部分。

## 1. 渲染器初始化（`initRenderer`）

- 创建 `THREE.WebGLRenderer({ antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' })`，挂载到 `#app`。
- `setPixelRatio(1)`：像素比完全由自己计算的基准分辨率控制，避免高分屏下过度渲染。
- 输出色彩空间 `SRGBColorSpace`；色调映射 `ACESFilmicToneMapping`，曝光 `1.05`。
- 阴影：`PCFSoftShadowMap`，`autoUpdate = true`；`autoClear = true`。
- 场景：背景色 `0x0b0d12`。
- 主相机：`PerspectiveCamera(75, 1, 0.06, 420)`，`rotation.order = 'YXZ'`（先偏航后俯仰，避免万向节问题），并 `scene.add(camera)`（相机本身加入场景以便挂接对象）。
- 基准分辨率：
  ```js
  baseW = max(2, floor(innerWidth  * min(devicePixelRatio, 1.25)))
  baseH = max(2, floor(innerHeight * min(devicePixelRatio, 1.25)))
  ```
  设备像素比上限 1.25，兼顾清晰度与性能。
- `maxAniso = min(8, renderer.capabilities.getMaxAnisotropy())`，供程序化纹理设置各向异性过滤。

## 2. 天空、环境光照与雾（`initSky`）

- 天空使用 Three.js 的 `Sky`（大气散射 Shader）：
  - 太阳方向：仰角 `8.5°`、方位角 `212°`，通过 `sunDir.setFromSphericalCoords(...)` 计算；
  - 参数：`turbidity = 8.5`、`rayleigh = 1.45`、`mieCoefficient = 0.0065`、`mieDirectionalG = 0.83`；
  - `patchSky()` 把片元着色器输出乘以 `0.58`，压低整体亮度得到黄昏氛围。
- 环境反射：新建一个缩放 1000 的 `Sky` 放进独立 `envScene`，用 `PMREMGenerator.fromScene(envScene, 0.02, 0.1, 2000)` 生成 `envRT`，赋给 `scene.environment`，`scene.environmentIntensity = 0.55`，随后释放 PMREM 生成器。
- 雾：`FogExp2(0x8f6a55, 0.0082)`，暖色调，颜色接近地平线。
- 太阳平行光：`DirectionalLight(0xffb070, 3.3)`，开启阴影：
  - 正交阴影相机 `left/right/top/bottom = ±42`，`near = 20`，`far = 230`；
  - `bias = -0.0004`，`normalBias = 0.04`；
  - 阴影贴图默认 `1024×1024`（由画质档位决定实际值）。
- 半球光：`HemisphereLight(0x8fa8cc, 0x4a3a30, 0.7)`，冷色天光 + 暖色地面反射。

### 阴影跟随与纹素对齐（`updateSunShadow`）

阴影相机只覆盖玩家周围 ±42m，所以每帧需要移动：

1. 焦点取玩家前方 16m：`focus = camera.position + playerForward * 16`（`y = 0`）；
2. 光源位置 = 焦点 + `sunDir * 110`，用 `lookAt` 构造光源视图矩阵；
3. 把焦点投影到光源空间 `(lx, ly, lz)`，对 `lx/ly` 按阴影贴图纹素尺寸取整（texel snapping）；
4. 再把取整后的坐标变换回世界空间，设置 `sunLight.target.position` 与 `sunLight.position`。

纹素对齐可以避免阴影相机移动时阴影边缘出现闪烁（shadow shimmer）。

## 3. 灯光系统（`lights.js`）

### 3.1 火源点光源

`worldState.fireSpots` 中每个火源（燃烧油桶、着火车辆等）在 `initFireLights()` 时创建一个 `PointLight(0xff7a30, f.intensity, f.dist, 1.7)`，位置在火源上方 0.55m，并把 `base` 强度与随机相位 `seed` 存入 `userData`。

`updateLights(dt)` 每帧用多频正弦叠加模拟火焰跳动：

```text
fl = 0.78 + 0.15·sin(11t+s) + 0.10·sin(23.7t+2s) + 0.06·sin(41.3t+3s)
intensity = base · max(0.45, fl)
```

### 3.2 爆炸闪光灯池

固定创建 4 盏 `PointLight(0xffb060, 0, 34, 1.8)`，初始放在地下，存入导出数组 `explosionLights`。
爆炸时由 `spawnExplosionFX` 取下一盏灯：设置位置、`intensity = 120·(R/7)`、`userData.timer = 0.22`。
`updateLights` 中按 `k = timer / 0.22` 衰减 `intensity = maxIntensity · k²`，归零后关闭。

## 4. 独立武器层（`weaponScene` / `weaponCamera`）

第一人称武器不放在主场景，而是渲染到单独的 `THREE.Scene` 与 `PerspectiveCamera(60, aspect, 0.01, 10)`：

- 避免武器穿墙、被场景几何裁剪或被阴影影响；
- 有自己的固定灯光：环境光 `0x8a99b8`、暖色主光 `0xffcf9a`、冷色补光 `0x6f8fc8`，以及一盏由 `initWeapons()` 创建的枪口点光源 `weaponLight(0xffb070, 0, 3.5, 2)`；
- 武器网格 `castShadow = receiveShadow = false`；
- 环境反射：`buildComposer()` 时把 `envRT.texture` 赋给 `weaponScene.environment`，强度 `0.8`；
- 窗口尺寸变化时同步 `weaponCamera.aspect`。

## 5. 后期处理链（`post.js` + `passes.js`）

### 5.1 链结构

```text
RenderPass(scene, camera)
   ↓ 写入 HalfFloat RenderTarget（MSAA 采样数由画质决定）
GameGTAOPass（可开关）
   ↓
WeaponPass（在 readBuffer 上清深度后叠加渲染 weaponScene）
   ↓
UnrealBloomPass
   ↓
OutputPass（ACES 色调映射 + sRGB 输出）
   ↓
GradePass（自定义调色）
   ↓ 屏幕
```

### 5.2 各 Pass 说明

**RenderPass**：正常渲染主场景。

**GameGTAOPass**（继承 `GTAOPass`）：

- 构造：`new GameGTAOPass(scene, camera, w, h)`，`output = Default`，`blendIntensity = 0.85`；
- GTAO 材质参数：`radius 0.62, distanceExponent 1.3, thickness 1.4, distanceFallOff 1.0, scale 1.15, samples = q.aoSamples, screenSpaceRadius false`；
- 降噪材质参数：`lumaPhi 10, depthPhi 2, normalPhi 3, radius 4, radiusExponent 1.6, rings 2, samples 12`；
- 重写 `overrideVisibility()`：在父类可见性过滤后，再把 `noAOObjects` 中位于当前场景的物体隐藏，使粒子、贴花、曳光、冲击波、透明/alphaTest 物体不参与 AO 遮蔽计算（否则半透明平面会产生错误阴影）；
- `enabled = q.ao`，低画质关闭。

**WeaponPass**（自定义，`needsSwap = false`, `clear = false`）：

- 在 `menu` / `loading` 状态或玩家 `dead` 时直接返回（菜单与阵亡不显示第一人称武器）；
- 关闭 `renderer.autoClear`，绑定 `readBuffer`，`clearDepth()` 清深度后渲染 `weaponScene`；
- 不清颜色，所以武器直接叠加在场景画面之上，且不会被场景几何遮挡。

**UnrealBloomPass**：`new UnrealBloomPass(new Vector2(w, h), 0.42, 0.55, 0.82)`（强度 / 半径 / 阈值），让火光、霓虹、枪口焰产生泛光。

**OutputPass**：执行渲染器设置的 ACES 色调映射并转换到 sRGB。

**GradePass**（自定义全屏 `ShaderMaterial`）：

| uniform | 含义 |
| --- | --- |
| `tDiffuse` | 上一 Pass 输出 |
| `uTime` | 游戏时间（驱动胶片颗粒变化） |
| `uDamage` | 受伤程度（0~1，屏幕边缘红晕） |
| `uLow` | 低血量/阵亡程度（0~1，去饱和 + 压暗 + 边缘微红） |
| `uRes` | 分辨率（颗粒采样） |
| `uGrain` | 颗粒强度（默认 1） |

片元着色器依次做：

1. **色差**：按到屏幕中心距离计算偏移 `ca = 0.0009 + r²·0.0055 + uDamage·0.0035`，R/B 通道向相反方向采样；
2. **低血量去饱和**：按亮度 `lum` 向灰色混合 `uLow · 0.62`；
3. **分离色调**：暗部偏冷青 `(0.93, 1.0, 1.07)`、高光偏暖橙 `(1.07, 1.0, 0.9)`；
4. **对比度**：`(col - 0.5) * 1.035 + 0.5`；
5. **暗角**：`1 - smoothstep(0.32, 0.85, r) * 0.42`；
6. **胶片颗粒**：基于 `uv * uRes + fract(uTime*0.61)*137` 的哈希噪声，暗部更明显；
7. **受伤红晕**：屏幕边缘向 `(0.55, 0.02, 0.01)` 混合 `uDamage · edge · 0.85`；
8. **低血量/死亡**：边缘向 `(0.04, 0, 0)` 混合 `uLow · edge · 0.6`，整体再乘 `1 - uLow · 0.12`。

`updateGrade()` 每帧计算 `uDamage/uLow`：

- 只有 `playing` / `dead` / `paused` 状态可能非零；
- `dead` 时 `dmg = 0.55, low = 1.0`；
- 否则 `dmg = clamp01(player.hurtFlash)`，`low = clamp01((38 - health) / 38)`；
- `paused` / `menu` / `loading` 强制为 0。

### 5.3 RenderTarget 与 MSAA

```js
const rt = new THREE.WebGLRenderTarget(w, h, {
  type: THREE.HalfFloatType,   // 保留 HDR 高光给 Bloom 与调色
  samples: q.msaa,             // 高 4x / 中 2x / 低 0
  depthBuffer: true,
  stencilBuffer: false,
  minFilter / magFilter: LinearFilter,
});
rt.texture.name = 'AshenSceneRT';
composer = new EffectComposer(renderer, rt);
composer.setPixelRatio(1);
composer.setSize(w, h);
```

`w = max(4, round(baseW * q.scale))`，`h = max(4, round(baseH * q.scale))`。

## 6. 画质档位（`QUALITY`）

| 档位 | 渲染倍率 `scale` | GTAO | AO 采样 | MSAA | 阴影贴图 |
| --- | --- | --- | --- | --- | --- |
| `high` | 1.0 | 开 | 16 | 4x | 2048 |
| `medium` | 0.85 | 开 | 12 | 2x | 1024 |
| `low` | 0.65 | 关 | 8（未启用） | 0 | 512 |

切换流程 `setQuality(q)`：

1. 校验档位合法；
2. `setQualityValue(q)` 更新 `appState.quality`；
3. `applyShadowQuality()`：修改 `sunLight.shadow.mapSize`，释放旧阴影贴图并置空，标记 `needsUpdate`；
4. `buildComposer()`：先 `disposeComposer()` 释放旧 Pass 与 composer，再重建整条链（并重新设置 `weaponScene.environment`）；
5. `syncSettingsUI()` 同步菜单中 `.qbtn` 的高亮状态。

菜单与暂停菜单中的画质按钮、以及调试接口 `__ashen.setQuality()` 都走这条路径，运行时立即生效。

## 7. 尺寸变化

`onWindowResize()` 带 160ms 防抖，最终调用 `applyResize()`：

1. 重新计算 `baseW/baseH`（同样限制 DPR ≤ 1.25），`setBaseSize(w, h)`；
2. `renderer.setSize(w, h, false)`（不修改 canvas CSS 尺寸，canvas 由 CSS 固定铺满窗口）；
3. 更新主相机 `aspect` 并 `updateProjectionMatrix()`；
4. 更新 `weaponCamera.aspect`；
5. `buildComposer()` 按新尺寸重建后期链。

> 注：原单文件版本定义了 `onWindowResize` 但没有绑定到 `window.resize` 事件，拆分版保持了一致行为。如果希望窗口缩放自动适配，可在 `main.js` 初始化后加 `window.addEventListener('resize', onWindowResize)`（`onWindowResize` 已从 `render/post.js` 导出）。

## 8. 每帧渲染入口（`renderFrame`）

```js
function renderFrame(dt) {
  if (!composer) return;
  updateSunShadow();
  updateLights(dt);
  updateGrade();
  composer.render(dt);
}
```

菜单状态也会调用 `renderFrame(0.016)`，所以主菜单背景是实时渲染的 3D 场景（环绕相机视角）。
