# 08 · 扩展指南与调试

## 1. 调参入口速查

| 想调整的内容 | 位置 |
| --- | --- |
| 地图尺寸、玩家视点/碰撞半径、重力、手雷引信、基础 FOV、投雷时长 | [../src/js/core/config.js](../src/js/core/config.js) |
| 四把武器的射速、伤害、扩散、后坐力、弹匣、开镜 FOV 等 | [../src/js/weapons/defs.js](../src/js/weapons/defs.js) |
| 三种敌人的血量、速度、命中率、点射、偏好距离、配色 | [../src/js/ai/enemyTypes.js](../src/js/ai/enemyTypes.js) |
| 每波人数与兵种比例、清场奖励、下一波间隔 | [../src/js/gameplay/waves.js](../src/js/gameplay/waves.js) `startWave` / `updateWaves` |
| 击杀分数、爆头/爆炸加成、多杀奖励、连杀里程碑 | [../src/js/gameplay/scoring.js](../src/js/gameplay/scoring.js) |
| 画质档位（分辨率倍率、AO、MSAA、阴影） | [../src/js/render/post.js](../src/js/render/post.js) `QUALITY` |
| 天空参数、雾、太阳光/半球光 | [../src/js/render/sky.js](../src/js/render/sky.js) |
| 调色（色差、暗角、颗粒、红晕、低血量去饱和） | [../src/js/render/passes.js](../src/js/render/passes.js) `GradePass` |
| 粒子系统容量 | [../src/js/fx/particles.js](../src/js/fx/particles.js) `createParticleSystems` |
| 玩家移动速度、跳跃初速、回血速度 | [../src/js/gameplay/player.js](../src/js/gameplay/player.js) `updatePlayer` |
| 爆炸半径/伤害、油桶血量与重生时间 | [../src/js/gameplay/explosion.js](../src/js/gameplay/explosion.js) 及调用处 |
| 枪声音色参数 | [../src/js/audio/audio.js](../src/js/audio/audio.js) `GUN_AUDIO` |

## 2. 新增一把武器

1. **数值定义**：在 [../src/js/weapons/defs.js](../src/js/weapons/defs.js) 的 `WEAPON_DEFS` 追加一个对象，字段含义见 [05-weapons-and-combat.md](05-weapons-and-combat.md)。例如新增 `lmg`：
   ```js
   {
     id: 'lmg', name: '轻机枪', typeLabel: '全自动 · 7.62', auto: true,
     rpm: 750, damage: 24, headMult: 2.0, falloffStart: 25, falloffEnd: 65, falloffMin: 0.6,
     spreadHip: 1.8, spreadAds: 0.35, spreadMove: 0.8, bloomPerShot: 0.3, bloomMax: 2.4, bloomDecay: 5.0,
     recoilPitch: 0.55, recoilYaw: 0.25, recoilKickPos: 0.04, recoilKickRot: 0.05,
     magSize: 60, reserveMax: 240, reloadTime: 3.0,
     pellets: 1, sight: 'reddot', adsFov: 50, adsZ: -0.2, noise: 55, flashScale: 0.4,
   }
   ```
2. **视图模型**：在 [../src/js/weapons/viewmodels.js](../src/js/weapons/viewmodels.js) 中仿照 `buildAR / buildSMG / buildShotgun / buildDMR` 写一个 `buildLMG()`，返回 `parts`：
   - `group`：整枪 `THREE.Group`；
   - `mag`：弹匣（换弹动画会移动它，需有 `position`）；
   - `bolt`：枪机/拉机柄；
   - `flashPos`：枪口焰位置 `Vector3`；
   - 可选 `pump`：泵动护木（对应 `def.pump`）。
   然后在 `GUN_BUILDERS` 中加入 `lmg: buildLMG`。`initWeapons()` 会自动遍历 `WEAPON_DEFS` 完成建模、挂载枪口焰与加入 `weapons` 数组。
3. **HUD 槽位**：在 [../src/index.html](../src/index.html) 的 `#weaponSlots` 中增加对应槽位 `<div class="wslot" data-slot="4">…</div>`，否则 HUD 只显示 4 个槽位。
4. **快捷键**（可选）：[../src/js/ui/input.js](../src/js/ui/input.js) 的 `keydown` 中目前硬编码了 `Digit1~4`，如需 `Digit5` 可仿照添加 `case 'Digit5': switchWeapon(4); break;`。滚轮切换会自动包含新武器。
5. **音效**：`audio.sfxGun(def.id, ...)` 会用 `GUN_AUDIO[id]` 查表，未定义时回退到 `GUN_AUDIO.ar`；想要独立音色可在 `GUN_AUDIO` 中增加 `lmg` 参数。

## 3. 新增一种敌人

1. 在 [../src/js/ai/enemyTypes.js](../src/js/ai/enemyTypes.js) 中添加配置（字段含义见 [06-ai-and-enemies.md](06-ai-and-enemies.md)），配色会自动用于 `initEnemyMaterials()`；
2. 如果 `gunSound` 使用新枪声，需在 `GUN_AUDIO` 中有对应键；
3. 在 [../src/js/gameplay/waves.js](../src/js/gameplay/waves.js) 的 `startWave(n)` 中把新兵种加入 `types` 数组（例如按波次比例）；
4. 模型细节可通过 `cfg.heavy`、`cfg.scale` 控制，若需要全新造型，修改 [../src/js/ai/enemyModel.js](../src/js/ai/enemyModel.js) 的 `buildEnemyModel()`（可依据 `type` 分支）；
5. 特殊行为（如近战、投雷、闪避）通过 `cfg.melee / cfg.grenade` 等配置与 `enemy.js` 中现有状态机自动支持；全新行为可在 `updateAI` 的 `switch (this.state)` 中加分支。

## 4. 新增场景道具或建筑元素

1. **静态几何**：在 [../src/js/world/props.js](../src/js/world/props.js) 写一个 `addXxx(...)`，用 `addBox / addCyl / addPlane / addSphere / addCone / addTorus` 提交几何（必须处于 `buildWorld()` 的 `beginBatch()` 与 `SB.finalize()` 之间）；
2. **碰撞体**：在同一个函数里调用 `addCollider(cx, cz, w, d, h, mat, opts)`；旋转物体可用 `addRotCollider`；
3. **可选标记**：
   - 不参与 AO/阴影的透明或 alphaTest 材质：设置 `material.userData.noShadow = true` 或 `transparent: true`，`buildWorld` 末尾会自动收集进 `noAOObjects`；
   - 需要参与爆炸/射击的油桶：推入 `barrels` 数组并给碰撞体设置 `kind: 'barrel', ref: 油桶对象`（参考 `addExplosiveBarrel`）；
   - 火源：推入 `fireSpots`，`initFireLights()` 与 `updateEffects()` 会自动处理灯光与粒子；
   - 烟囱：推入 `smokeStacks`；
4. **放置**：在 [../src/js/world/buildWorld.js](../src/js/world/buildWorld.js) 对应区域调用你的 `addXxx` 并导入；
5. **材质**：需要新材质时在 `materials.js` 的 `initMaterials()` 中创建并挂到 `M` 上，贴图可通过 `textures/pbr.js`（`createPBR`）或 `textures/canvas.js`（`makeCanvasTex`）生成。

> 注意：`SB.finalize(scene)` 之后 `SB` 不再用于场景构建；需要动态移动/销毁的物体（如敌人、手雷、贴花、粒子）不要合批，应直接创建 `Mesh` 加入场景。

## 5. 新增后期处理或改调色

- 新 Pass 写在 [../src/js/render/passes.js](../src/js/render/passes.js)，参考 `GradePass`（继承 `Pass`，实现 `render`、`setSize`、`dispose`）；
- 在 [../src/js/render/post.js](../src/js/render/post.js) 的 `buildComposer()` 中按顺序 `composer.addPass(...)`，并记得在 `disposeComposer()` 重置对应引用。

## 6. 调试接口 `window.__ashen`

浏览器控制台可用：

```js
// 读取状态
__ashen.state          // 'menu' | 'playing' | 'paused'
__ashen.player         // 玩家对象（位置、血量、手雷、连杀等）
__ashen.game           // 对局统计（score / kills / wave / waveState ...）
__ashen.enemies        // 敌人数组
__ashen.weapons        // 武器数组
__ashen.grenades       // 手雷数组
__ashen.barrels        // 油桶数组
__ashen.camera / renderer / scene / composer
__ashen.quality / fps / dead / curWeapon / playerForward

// 操作
__ashen.startGame(); __ashen.pauseGame(); __ashen.resumeGame(); __ashen.restartGame();
__ashen.respawnPlayer();
__ashen.setQuality('high' | 'medium' | 'low');
__ashen.spawnEnemy('rifleman', 0, 0);
__ashen.explode(x, y, z, { radius: 7, damage: 150, owner: 'player' });
__ashen.damageBarrel(__ashen.barrels[0], 999);
__ashen.notifyEnemiesNoise(0, 0, 0, 60);
__ashen.addScoreForKill(__ashen.enemies[0], { head: true });
__ashen.callArtillery(); __ashen.startWave(5); __ashen.resetGameState();
__ashen.showHitmarker('kill');
__ashen.fireWeapon(w, w.def);        // w = __ashen.weapons[__ashen.curWeapon]
__ashen.switchWeapon(2); __ashen.startReload(); __ashen.startGrenadeThrow();
__ashen.spawnPlayerGrenade();
__ashen.clearEnemies();

// 逐帧推进（不依赖 requestAnimationFrame）
__ashen.tick(1 / 60);                  // 仅在 playing 状态执行 updateGameplay
__ashen.renderOnce();                  // 菜单状态下推进一次菜单相机并渲染一帧
__ashen.mouse.left = true;             // 模拟按住左键（HUD/武器逻辑读取该对象）
__ashen.keys['KeyW'] = true;           // 模拟按键
```

说明：`tick()` 只调用 `updateGameplay(dt)`，不调用 `renderFrame`，适合快速做逻辑自动化测试；实际运行中的渲染由主循环负责。

## 7. 常见坑与约束

1. **必须用 HTTP 服务器打开**：`file://` 下 ES Module 会被 CORS 拦截；页面头部脚本会在加载界面提示。Three.js 来自 CDN，需要联网。
2. **不要直接给导入的 `let` 变量赋值**：例如 `import { gameState } from './core/appState.js'` 后写 `gameState = 'playing'` 会在运行时报 `TypeError: Assignment to constant variable`。应调用对应 setter（`setGameState`、`setPointerLocked`、`setSensitivity`、`setQualityValue`、`advanceGameTime` 等）。ESLint 的 `no-import-assign` 规则可以发现这类错误。
3. **保持模块顶层纯净**：顶层只放 import、函数/类声明、以及不依赖其他模块运行时值的常量初始化。不要在顶层调用其他模块的函数，否则循环依赖时可能读到未初始化的绑定（TDZ）。
4. **共享可变状态优先用对象**：新增全局状态尽量放进已有对象（如 `player`、`game`）或模块导出的对象，只有确实需要整体替换的原始值才用 `export let + setter`。
5. **透明/alphaTest 物体加入 `noAOObjects`**：否则 GTAO 会在地面上投出方形黑块。
6. **动态物体不要合批**：`addBox` 等只用于静态世界；敌人、手雷、贴花、粒子、曳光、弹壳需直接创建 `Mesh`。
7. **新增碰撞体后寻路自动生效**：`buildNavGrid()` 在初始化 70% 时基于当时的 `colliders` 生成，若在运行期动态改变碰撞体，需要重新调用 `buildNavGrid()` 才能反映到寻路上。
8. **HUD 新元素**：在 `src/index.html` 加 id 后，需要同时把 id 加进 `ui/hud.js` 的 `cacheHudEls()` 列表才能在 `_hudEls` 中访问。
9. **重置完整性**：新增玩家/武器/对局状态时，记得在 `resetGameState()`（整局重置）、`resetWeaponState()`（重生/重开）或 `respawnPlayer()` 中复位，避免跨局残留。
10. **世界随机可复现**：世界生成使用 `rng.js` 的 `wrng / wrand / wchoice`（固定种子），修改世界布局时结果稳定可复现；玩法层使用 `utils.js` 的 `rand`（`Math.random`）。
11. **窗口缩放**：`render/post.js` 导出了 `onWindowResize`，但原版没有绑定 `window.resize`；如需自适应可在 `main.js` 初始化后添加 `window.addEventListener('resize', onWindowResize)`。

## 8. 修改后的自检建议

- 语法/导入检查：可用 `npx esbuild src/js/main.js --bundle --format=esm --external:three --external:three/addons/* --outfile=temp.js` 验证所有命名导入/导出能正确解析（完成后删除临时文件）；
- 静态检查：ESLint 开启 `no-undef`、`no-redeclare`、`no-const-assign`、`no-import-assign` 可发现大部分拆分/改名遗漏；
- 运行检查：启动本地服务器打开页面，确认加载界面走到「准备就绪」并进入主菜单，F12 控制台无报错；可用 `__ashen.startGame()` + `__ashen.tick()` 快速验证玩法路径。
