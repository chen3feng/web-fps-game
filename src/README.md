# 灰烬镇 · ASHEN TOWN（模块化版本）

基于 Three.js 0.170.0 的第一人称生存射击游戏，由原单文件 `index.html` 拆分而来。
根目录的 `index.html` 是原始单文件版本，同样支持键盘鼠标、手机触屏与游戏手柄；本目录是便于阅读、学习和维护的规范 ES Module 工程，两者功能保持同步。

## 运行

ES Module 不能通过 `file://` 直接打开（浏览器会拦截跨文件模块加载），需要本地 HTTP 服务器：

```bash
# 方式一：Python
python -m http.server 8080 --directory src
# 方式二：Node
npx serve src
```

然后浏览器访问 `http://localhost:8080/`。Three.js 通过 importmap 从 jsDelivr CDN 加载，需要联网。

## 目录结构

```
src/
├── index.html              入口页面：DOM 骨架 + importmap + 加载 ./js/main.js
├── manifest.webmanifest    PWA 清单（独立窗口、图标、横屏方向）
├── styles/
│   ├── base.css            变量、页面重置、菜单通用组件
│   ├── overlays.css        加载界面、死亡结算界面
│   └── hud.css             游戏内 HUD 样式
└── js/
    ├── main.js             初始化流程、主循环、调试接口 window.__ashen
    ├── materials.js        共享材质库（M / pbrMat / initMaterials）
    ├── core/
    │   ├── config.js       全局常量（地图尺寸、重力、视场角等）
    │   ├── i18n.js         国际化（中英文文案表、系统语言检测、语言切换）
    │   ├── utils.js        数学与工具函数（clamp、lerp、damp、rand…）
    │   ├── rng.js          可复现随机数（mulberry32 / 世界生成随机）
    │   ├── noise.js        值噪声 / fbm / 山脊噪声
    │   ├── state.js        引擎运行时状态（renderer / scene / camera / gameTime…）
    │   ├── appState.js     应用状态（gameState / quality）
    │   └── inputState.js   输入状态（keys / mouse / lookDelta / pointerLocked / touchMove / padMove / pad）
    ├── textures/
    │   ├── pbr.js          程序化 PBR 纹理（铝板、混凝土、锈铁、砖墙、沥青…）
    │   └── canvas.js       画布纹理（光晕、烟雾、弹孔、招牌、涂鸦…）
    ├── world/
    │   ├── geometry.js     静态几何合批器（StaticBatch + addBox/addCyl…）
    │   ├── collision.js    AABB 碰撞体、射线检测、圆形碰撞解算
    │   ├── helpers.js      墙面朝向、旋转碰撞体等辅助
    │   ├── buildings.js    建筑、工厂、烟囱、储罐、管廊
    │   ├── props.js        集装箱、车辆、路障、电线杆、路灯、油桶等道具
    │   ├── buildWorld.js   世界搭建总流程（地面、围墙、四大区域、街道）
    │   └── worldState.js   场景动态数据（火源、烟囱、油桶、电线材质）
    ├── fx/
    │   ├── particles.js    粒子系统（加法发光 / 普通烟雾）
    │   ├── decals.js       弹孔与焦痕贴花池
    │   ├── tracers.js      曳光弹池
    │   ├── shells.js       弹壳物理
    │   ├── shockRings.js   冲击波光环
    │   ├── impact.js       枪口焰、枪口烟、命中火花/尘土、血雾
    │   ├── explosionFx.js  爆炸视觉组合
    │   └── effects.js      特效初始化与每帧更新
    ├── audio/
    │   └── audio.js        WebAudio 程序化音效与空间化
    ├── weapons/
    │   ├── defs.js         四把武器数值定义（WEAPON_DEFS）
    │   ├── viewmodels.js   第一人称视图模型建模与材质
    │   └── weaponSystem.js 射击、换弹、切枪、开镜、后坐力、手雷投掷、武器层渲染
    ├── ai/
    │   ├── nav.js          网格寻路（A* + 视线平滑）与掩体点
    │   ├── enemyTypes.js   敌人兵种配置
    │   ├── enemyModel.js   敌人模型、骨骼、手臂 IK
    │   └── enemy.js        敌人状态机、射击、投雷、受击与死亡
    ├── gameplay/
    │   ├── gameData.js     对局统计、波次、出生点
    │   ├── player.js       玩家移动/跳跃/碰撞、生命、死亡重生、相机
    │   ├── grenades.js     手雷投掷、弹跳、引信
    │   ├── explosion.js    范围爆炸、油桶殉爆与重生、延迟调用
    │   ├── scoring.js      击杀计分、连杀奖励、炮火支援
    │   └── waves.js        波次生成、清场奖励、整局重置
    ├── render/
    │   ├── renderer.js     WebGLRenderer / Scene / Camera 初始化
    │   ├── sky.js          黄昏天空、PMREM 环境贴图、雾、太阳光
    │   ├── lights.js       火光闪烁、爆炸闪光池、阴影跟随
    │   ├── passes.js       自定义 Pass（武器层、GTAO 排除、调色）
    │   └── post.js         后期链构建、画质档位、窗口缩放、渲染入口
    └── ui/
        ├── hud.js          HUD 更新与各类界面反馈
        ├── settings.js     鼠标灵敏度与设置 UI 同步
        ├── menus.js        全屏、指针锁定、开始/暂停/继续/重开
        ├── input.js        鼠标键盘滚轮事件与按钮绑定
        ├── touch.js        触屏操作层：触屏模式检测/切换、虚拟摇杆、视角拖动、触屏动作按钮
        ├── gamepad.js      手柄支持：轮询 Web Gamepad API，映射移动/视角/射击/瞄准/动作按键
        └── pwa.js          PWA 支持：注册 Service Worker（../sw.js）与“安装应用”按钮
```

## 架构说明

### 启动顺序（`main.js` 的 `init()`）

```
initRenderer → buildTextures → buildCanvasTextures + initMaterials → initSky
→ buildWorld → initParticleSystems → initFireLights → initWeapons
→ initEnemyMaterials + buildNavGrid → initPost → 着色器预热 → initHUD
→ 进入主菜单
```

每一步之间用 `await tick()` 让出主线程以刷新加载进度条。
`initPWA()` 会注册仓库根目录的 `../sw.js`（离线缓存）并绑定“安装应用”按钮（仅 HTTPS / localhost 生效）。

### 每帧流程

```
requestAnimationFrame(loop)
├─ menu    : gameTime 推进 → 菜单相机 → updaters → updateEffects → renderFrame
├─ paused  : renderFrame(0)
└─ playing : updateGameplay(dt) → renderFrame(dt)
             ├─ updatePlayer / updateCamera
             ├─ updateWeapons / updateGrenades
             ├─ updateEnemies / updateWaves
             ├─ updateDelayedCalls / updateEffects / updaters
             ├─ 音频监听器与更新
             └─ updateHUD
```

渲染链：`RenderPass → GTAO → WeaponPass → UnrealBloom → OutputPass → GradePass`。

### 模块间共享状态

- 常量对象/数组（如 `player`、`game`、`enemies`、`weapons`、`colliders`）直接 `import` 后通过属性或方法修改。
- 需要跨模块重新赋值的原始值（`gameState`、`quality`、`pointerLocked`、`sensitivity`、`dead`、`gameTime`、`renderer/scene/camera` 等）通过 `export let` 实时绑定 + `setXxx()` 设置函数维护，避免循环依赖下的只读导入问题。
- 模块间存在函数级循环引用（如 `weaponSystem ↔ hud/player`、`waves ↔ enemy/player`），所有模块顶层只声明函数、常量与对象，不在模块求值阶段访问其他模块的运行时值，由 `main.js` 在全部模块加载完成后统一调用 `init()`。

### 调试接口

浏览器控制台可通过 `window.__ashen` 访问玩家、敌人、武器、波次等对象，并可调用 `tick(dt)`、`renderOnce()`、`startGame()`、`setQuality()` 等做逐帧测试。
