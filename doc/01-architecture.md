# 01 · 工程架构与运行流程

## 1. 技术栈与加载方式

- 纯静态前端工程：`src/index.html` + 原生 ES Module，无构建步骤。
- Three.js 0.170.0 通过 `<script type="importmap">` 映射：
  - `three` → `https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js`
  - `three/addons/` → `https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/`
- 所有模块只通过 `import` / `export` 通信，不向 `window` 挂载业务全局变量（仅暴露调试接口 `window.__ashen`）。
- 必须通过 HTTP 访问（`file://` 会被 CORS 拦截模块加载），页面头部内置了加载诊断脚本，失败时会在加载界面显示原因。

## 2. 目录与分层

```text
src/js/
├── main.js            入口：初始化编排、主循环、调试接口
├── materials.js       共享材质库
├── core/              基础设施：常量、工具、随机、噪声、运行时状态
├── textures/          程序化纹理生成（PBR 贴图 + 画布贴图）
├── world/             场景搭建与碰撞（几何合批、建筑、道具、碰撞系统）
├── fx/                特效（粒子、贴花、曳光、弹壳、冲击波、命中/爆炸）
├── audio/             WebAudio 程序化音效
├── weapons/           武器定义、视图模型、武器逻辑
├── ai/                寻路网格、敌人类型、敌人模型、敌人 AI
├── gameplay/          玩家、手雷、爆炸、计分、波次
├── render/            渲染器、天空、灯光、Pass、后期链
└── ui/                HUD、设置、菜单流程、输入绑定
```

分层关系（上层依赖下层，同层允许按功能互相调用）：

```text
                  main.js
                     │
   ┌─────────┬───────┼─────────┬──────────┐
   ▼         ▼       ▼         ▼          ▼
  ui       render  gameplay  weapons     ai
   └─────────┴───────┴─────────┴──────────┘
                     │
        ┌────────────┼────────────┐
        ▼            ▼            ▼
       fx          audio        world
        └────────────┼────────────┘
                     ▼
            textures / materials
                     │
                     ▼
                   core
```

## 3. 模块清单

| 目录 | 文件 | 职责 |
| --- | --- | --- |
| core | `config.js` | 全局常量：地图半边长、视点高度、碰撞半径、重力、手雷引信、FOV、投雷时长 |
| core | `utils.js` | `$`、角度/弧度、`clamp/lerp/smoothstep/damp/rand/randInt/choice/shuffle/tick/lerpAngle/dist2D` |
| core | `rng.js` | `mulberry32` 可复现随机数；世界生成专用 `wrng/wrand/wchoice` |
| core | `noise.js` | `hash2/vnoise/fbm/ridge/noise2D` 值噪声工具 |
| core | `state.js` | 引擎运行时引用：`renderer/scene/camera/weaponScene/weaponCamera/gameTime/maxAniso`，以及 `noAOObjects/updaters/delayedCalls` |
| core | `appState.js` | 应用状态：`gameState`、`quality` 及 setter |
| core | `inputState.js` | 输入状态：`keys`、`mouse`、`lookDelta`、`pointerLocked`、`touchMove`、`padMove`、`pad` 及 setter |
| textures | `pbr.js` | 13 套程序化 PBR 贴图（颜色/法线/粗糙度），`TEX`、`buildTextures` |
| textures | `canvas.js` | 画布贴图：光晕、烟雾、星点、草、铁丝网、弹孔、焦痕、涂鸦、城市剪影、招牌、警示条、卷帘门、遮阳篷，`CTEX` |
| materials | `materials.js` | 基于 `TEX/CTEX` 构建材质库 `M`，`pbrMat` 统一处理平铺与各向异性 |
| world | `geometry.js` | `StaticBatch` 静态合批器；`addBox/addCyl/addPlane/addSphere/addCone/addTorus` |
| world | `collision.js` | AABB 碰撞体注册、射线检测、视线遮挡、圆与 AABB 解算 |
| world | `helpers.js` | 墙面朝向、旋转碰撞体、局部坐标转世界 |
| world | `worldState.js` | 场景动态数据：`fireSpots/smokeStacks/barrels/wireMat/wireMat2` |
| world | `buildings.js` | 建筑、工厂、烟囱、储罐、管廊、窗门、空调、水塔、消防梯 |
| world | `props.js` | 集装箱、车辆、路障、沙袋、电线杆/电线、路灯、轮胎、木箱、托盘、垃圾桶、瓦砾、水洼、围栏、涂鸦、油桶 |
| world | `buildWorld.js` | 世界搭建总流程（地面、道路、围墙、四区域、街道设施、合批、远景） |
| fx | `particles.js` | 实例化粒子系统 `ParticleSystem`（`PS_ADD` 加性、`PS_SMOKE` 普通混合） |
| fx | `decals.js` | 弹孔（60 个）与焦痕（14 个）循环贴花池 |
| fx | `tracers.js` | 22 条循环复用曳光弹 |
| fx | `shells.js` | 弹壳物理池 |
| fx | `shockRings.js` | 8 个冲击波光环池 |
| fx | `impact.js` | 枪口焰/烟、按材质区分的命中特效、血雾 |
| fx | `explosionFx.js` | 爆炸视觉组合 |
| fx | `effects.js` | 特效池初始化与每帧更新（粒子、曳光、弹壳、冲击波、持续火焰、烟囱、尘埃） |
| audio | `audio.js` | `AudioSys`：WebAudio 合成音效、卷积混响、HRTF 空间化、环境音 |
| weapons | `defs.js` | `WEAPON_DEFS` 四把武器的完整参数 |
| weapons | `viewmodels.js` | 第一人称枪模建模函数 `GUN_BUILDERS` 与武器材质 `WM` |
| weapons | `weaponSystem.js` | 射击、射线命中、换弹、切枪、开镜、后坐力、视图模型动画、投雷动作 |
| ai | `nav.js` | 2m 网格寻路：A*、路径拉直、随机可行走点、掩体点 |
| ai | `enemyTypes.js` | `ENEMY_TYPES`：步枪兵 / 突击手 / 重装兵 |
| ai | `enemyModel.js` | 敌人材质、人形骨骼建模、两骨手臂 IK |
| ai | `enemy.js` | `Enemy` 类：感知、状态机、射击、投雷、近战、受击、死亡、头盔飞落 |
| gameplay | `gameData.js` | 对局统计 `game`、当前波次 `wave`、出生点 `spawnPoints` |
| gameplay | `player.js` | 玩家移动/跳跃/碰撞/回血/受伤/死亡重生/相机 |
| gameplay | `grenades.js` | 手雷物理、反弹、引信、玩家与敌人投掷 |
| gameplay | `explosion.js` | 范围爆炸、遮挡衰减、油桶殉爆与重生、延迟调用队列 |
| gameplay | `scoring.js` | 击杀计分、多杀、连杀里程碑奖励、炮火支援 |
| gameplay | `waves.js` | 波次编成、生成队列、清场奖励、整局重置 |
| render | `renderer.js` | WebGLRenderer / Scene / Camera 创建 |
| render | `sky.js` | 黄昏天空、PMREM 环境贴图、雾、太阳光、半球光 |
| render | `lights.js` | 火源闪烁点光源、爆炸闪光灯池、阴影跟随与纹素对齐 |
| render | `passes.js` | `WeaponPass`、`GameGTAOPass`、`GradePass` |
| render | `post.js` | 后期链构建、画质档位、尺寸变化、每帧渲染入口 |
| ui | `hud.js` | HUD 元素缓存与每帧刷新、命中标记、击杀播报、飘分、横幅、受伤指示、死亡界面 |
| ui | `settings.js` | 灵敏度状态与设置 UI 同步 |
| ui | `menus.js` | 全屏、指针锁定、开始/暂停/继续/重开 |
| ui | `input.js` | 键鼠滚轮事件、指针锁定变化、按钮与设置绑定 |
| — | `main.js` | 初始化编排、`loop`/`updateGameplay`、`window.__ashen` |

## 4. 状态共享约定

模块之间需要共享数据时，遵循以下三条规则：

### 4.1 常量对象 / 数组：直接导入并修改属性或内容

例如 `player`（`player.pos`、`player.health`）、`game`、`enemies`、`weapons`、`colliders`、`keys`、`mouse`、`M`、`TEX`、`CTEX`。
导入的是同一个对象引用，任何模块修改属性都会对所有模块可见。

### 4.2 会被重新赋值的原始值：`export let` 实时绑定 + setter

ES Module 的导入绑定对 `let` 变量是只读的，导入方不能直接赋值。因此这类状态由「拥有者模块」维护，并额外导出 setter：

| 状态 | 拥有模块 | 写入方式 | 主要读取方 |
| --- | --- | --- | --- |
| `renderer` / `scene` / `camera` | `core/state.js` | `setRenderer/setScene/setCamera` | 几乎所有渲染与玩法模块 |
| `weaponScene` / `weaponCamera` | `core/state.js` | `setWeaponScene(scene, cam)` | `weapons/weaponSystem.js`、`render/passes.js`、`render/post.js` |
| `maxAniso` | `core/state.js` | `setMaxAniso` | `textures/pbr.js`、`textures/canvas.js` |
| `gameTime` | `core/state.js` | `advanceGameTime(dt)` | 全局计时、延迟调用、动画 |
| `gameState` | `core/appState.js` | `setGameState` | 输入、HUD、渲染 Pass、主循环 |
| `quality` | `core/appState.js` | `setQualityValue`（由 `render/post.js` 的 `setQuality` 调用） | `render/post.js`、`ui/settings.js` |
| `pointerLocked` | `core/inputState.js` | `setPointerLocked` | `ui/input.js` |
| `sensitivity` | `ui/settings.js` | `setSensitivity` | `ui/input.js` |
| `dead` / `lastFireTime` | `gameplay/player.js` | 模块内直接赋值；对外 `setDead` / `setLastFireTime` | `weapons`、`waves`、`passes`、`post`、`hud`、`input` |
| `baseW` / `baseH` | `render/renderer.js` | `setBaseSize` | `render/post.js` |
| `sky` / `sunLight` / `hemiLight` / `envRT` | `render/sky.js` | 模块内 `initSky()` 赋值 | `render/post.js`、`render/lights.js` |
| `PS_ADD` / `PS_SMOKE` | `fx/particles.js` | 模块内 `createParticleSystems()` 赋值 | 所有特效调用方 |
| `composer` | `render/post.js` | 模块内 `buildComposer()` 赋值 | `main.js` 调试接口 |
| `_fpsValue` | `ui/hud.js` | 模块内 `updateHUD` 更新 | `main.js` 调试接口 |
| `SB` | `world/geometry.js` | `beginBatch()` 赋值 | 几何添加函数 |

实时绑定的含义：拥有者修改变量后，所有导入方读取到的新值都会同步更新，无需额外通知。

### 4.3 函数级循环依赖

项目存在若干循环引用，例如：

- `weaponSystem` ↔ `hud` / `player` / `grenades` / `explosion` / `scoring`
- `player` ↔ `weaponSystem` / `enemy` / `hud`
- `waves` ↔ `player` / `weaponSystem` / `hud` / `enemy`
- `explosion` ↔ `scoring` / `player` / `enemy`

之所以安全，是因为每个模块在**顶层求值阶段**只做三件事：

1. `import` 声明；
2. 函数、类声明；
3. 不访问其他模块运行时值的常量/对象创建（`new THREE.Vector3()`、空数组、常量配置等）。

所有跨模块调用都发生在函数体内部（初始化或游戏循环阶段）。此时 `main.js` 已等待整个依赖图求值完毕，所有绑定都已初始化，不会触发暂时性死区（TDZ）。

> 新增模块时请保持同样约束：不要在模块顶层调用其他模块的函数，也不要在顶层读取其他模块导出的 `let` 变量。

## 5. 初始化流程

入口 [../src/js/main.js](../src/js/main.js) 末尾调用 `init()`，按顺序执行并在步骤间 `await tick()`（让出主线程，使加载进度条能刷新）：

| 进度 | 步骤 | 主要工作 |
| --- | --- | --- |
| 4% | `initRenderer()` | 创建 WebGLRenderer、Scene、主相机，确定基准分辨率 |
| 9% | `buildTextures()` | 生成 13 套程序化 PBR 贴图（颜色/法线/粗糙度） |
| 15% | `buildCanvasTextures()` + `initMaterials()` | 生成画布贴图，组装材质库 `M` |
| 19% | `initSky()` | 天空盒、PMREM 环境贴图、雾、太阳平行光、半球光 |
| 26% | `buildWorld()` | 搭建地面道路、围墙、四大区域、道具、合批、碰撞体、远景 |
| 44% | `initParticleSystems()` | 创建粒子系统、贴花池、曳光池、弹壳池、冲击波池 |
| 52% | `initFireLights()` | 为每个火源创建闪烁点光源，创建 4 盏爆炸闪光灯 |
| 60% | `initWeapons()` | 创建独立武器场景/相机，构建四把枪的视图模型 |
| 70% | `initEnemyMaterials()` + `buildNavGrid()` | 敌人材质、基于碰撞体生成 75×75 寻路网格 |
| 80% | `initPost()` | 按当前画质档位应用阴影分辨率并构建后期链 |
| 88% | 着色器预热 | `renderer.compile(scene, camera)` 与 `renderer.compile(weaponScene, weaponCamera)` |
| 94% | `initHUD()` + 粒子预热 + 菜单相机 | 缓存 HUD 元素、绑定输入、同步设置、预热粒子、渲染首帧 |
| 100% | 进入菜单 | 隐藏加载界面、显示主菜单、`setGameState('menu')`、启动 `requestAnimationFrame(loop)` |

如果初始化任一步抛错，`catch` 会把 `#loadingText` 改成「初始化失败：…」。

## 6. 主循环与时间

### 6.1 时间步进

```js
const now = performance.now();
let dt = (now - _lastFrame) / 1000;
_lastFrame = now;
if (!isFinite(dt) || dt <= 0) dt = 0.016;
dt = Math.min(dt, 0.05); // 限制最大步长，防止切后台后物理穿透
```

- `gameTime` 只在 `menu` 与 `playing` 状态推进（`advanceGameTime(dt)`），暂停时不推进。
- `paused` 时仍调用 `renderFrame(0)` 绘制当前画面（例如在暂停菜单里切换画质会立刻重建后期链并重绘）。

### 6.2 三种状态分支

| `gameState` | 行为 |
| --- | --- |
| `loading` | 直接 return |
| `menu` | 推进 `gameTime` → 菜单环绕相机 `updateMenuCamera` → 执行 `updaters` → `updateEffects` → `renderFrame` |
| `paused` | 只 `renderFrame(0)` |
| `playing` | `updateGameplay(dt)` → `renderFrame(dt)`；玩家阵亡时 `gameState` 仍为 `playing`，由 `dead` 标志控制玩家逻辑与界面 |

### 6.3 `updateGameplay(dt)` 每帧顺序

```text
advanceGameTime(dt)
updatePlayer(dt)      移动/跳跃/碰撞/回血/重生计时
updateCamera(dt)      相机摇晃、呼吸/移动摆动、死亡镜头，更新 playerForward
updateWeapons(dt)     射击、换弹、切枪、开镜、后坐力、视图模型动画
updateGrenades(dt)    手雷物理与引信
updateEnemies(dt)     敌人 AI、分离、头盔物理
updateWaves(dt)       生成敌人、清场判定、下一波计时
updateDelayedCalls()  执行到期的延迟调用（波次开始、油桶重生、炮击落点）
updateEffects(dt)     粒子、曳光、弹壳、冲击波、火焰/烟囱发射、尘埃
updaters[i](dt)       场景注册的每帧回调（目前为霓虹招牌闪烁）
audio.updateListener / audio.update  音频监听器跟随相机
updateHUD(dt)         HUD 刷新
```

顺序有依赖关系：例如相机先更新好朝向，武器才能用最新 `camera.matrixWorld` 计算枪口位置；敌人更新在波次之前，波次才能正确统计存活数量。

### 6.4 延迟调用队列 `delayedCalls`

`core/state.js` 导出数组 `delayedCalls`，元素形如 `{ t: 到期gameTime, fn: () => {...} }`。
`updateDelayedCalls()` 每帧检查 `t <= gameTime` 的条目并执行，然后移除。

用途：

- 整局重置后 2.4 秒启动第一波；
- 油桶被击毁后 0.07 秒爆炸、22 秒后重生；
- 炮火支援的哨声与落点爆炸。

`resetGameState()` 会清空该队列。

### 6.5 `updaters` 队列

`core/state.js` 导出数组 `updaters`，元素为 `(dt) => {}`。`menu` 与 `playing` 状态每帧调用。
目前 `buildWorld()` 注册了一个霓虹招牌闪烁回调（`M.neonShop / M.neonBar / M.neonGas` 的 `emissiveIntensity` 动态变化）。

## 7. 渲染入口

`renderFrame(dt)`（[../src/js/render/post.js](../src/js/render/post.js)）：

1. `updateSunShadow()`：太阳阴影相机跟随玩家并做纹素对齐；
2. `updateLights(dt)`：火焰点光源闪烁、爆炸闪光衰减；
3. `updateGrade()`：根据 `gameState`、`dead`、`player.health`、`player.hurtFlash` 更新调色 Pass 的 `uDamage/uLow/uTime`；
4. `composer.render(dt)`。

## 8. 调试接口

`main.js` 在初始化前挂载 `window.__ashen`，用于浏览器控制台调试与自动化测试，详见 [08-extension-and-debugging.md](08-extension-and-debugging.md)。
