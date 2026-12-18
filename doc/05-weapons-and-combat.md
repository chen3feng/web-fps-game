# 05 · 武器系统与射击战斗

相关文件：[weapons/defs.js](../src/js/weapons/defs.js)、[weapons/viewmodels.js](../src/js/weapons/viewmodels.js)、[weapons/weaponSystem.js](../src/js/weapons/weaponSystem.js)。

## 1. 武器数值定义（`WEAPON_DEFS`）

四把武器完全由数据驱动：

| 字段 | 含义 |
| --- | --- |
| `id / name / typeLabel` | 标识、显示名、弹药类型文案 |
| `auto` | 是否全自动（否则半自动，需要松开左键才能再开火） |
| `rpm` | 每分钟射速，射击间隔 `60 / rpm` 秒 |
| `damage / headMult` | 基础伤害与爆头倍率 |
| `falloffStart / falloffEnd / falloffMin` | 距离衰减：≤ start 为全额，≥ end 为 `falloffMin` 倍，中间线性插值 |
| `spreadHip / spreadAds / spreadMove` | 腰射/开镜基础扩散、移动附加扩散（角度制） |
| `bloomPerShot / bloomMax / bloomDecay` | 连射扩散累积、上限与衰减速度 |
| `recoilPitch / recoilYaw` | 每发上跳与水平随机偏移（角度制） |
| `recoilKickPos / recoilKickRot` | 视图模型弹簧后坐（位移/旋转冲量系数） |
| `magSize / reserveMax / reloadTime` | 弹匣容量、备弹上限、换弹时长 |
| `shellTime / pumpTime` | 霰弹枪逐发装填间隔 / 泵动时间 |
| `pellets` | 每次射击弹丸数 |
| `sight / adsFov / adsZ` | 瞄具类型、开镜 FOV、开镜时枪模 Z 偏移 |
| `noise / flashScale` | 枪声惊动敌人的半径、枪口焰缩放 |

| 武器 | 射速 | 伤害 | 爆头 | 弹匣/备弹 | 换弹 | 弹丸 | 开镜 FOV | 特点 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `ar` 突击步枪 | 620 | 26 | ×2.2 | 30 / 210 | 2.15s | 1 | 48 | 全自动，均衡 |
| `smg` 冲锋枪 | 920 | 17 | ×1.9 | 32 / 256 | 1.95s | 1 | 56 | 高射速，近距离强 |
| `shotgun` 泵动霰弹枪 | 70 | 13×9 | ×1.5 | 6 / 48 | 2.0s（逐发 0.52s） | 9 | 58 | 半自动、泵动 0.62s、可打断换弹 |
| `dmr` 精确射手步枪 | 210 | 68 | ×2.6 | 10 / 80 | 2.45s | 1 | 20 | 半自动、瞄准镜、远距离衰减小 |

## 2. 武器场景与初始化（`initWeapons`）

`initWeapons()`（由 `main.js` 在初始化 60% 时调用）：

1. `initWeaponMaterials()` 构建 `WM` 材质：`metal / metalDark / polymer / tan / accent / glove / sleeve / cuff / lens / lensRed / lensGreen / scopeLens / brass`；
2. `setWeaponScene(new THREE.Scene(), new THREE.PerspectiveCamera(60, aspect, 0.01, 10))`；
3. 添加武器场景固定灯光：环境光 `0x8a99b8` 0.85、暖色主平行光 `0xffcf9a` 2.3、冷色补光 `0x6f8fc8` 0.9，以及枪口点光源 `weaponLight(0xffb070, 0, 3.5, 2)`；
4. 创建共享的枪口焰材质（`CTEX.star`，加法混合，HDR 颜色 `(2.2, 1.75, 1.05)`，`depthTest: false`，`fog: false`）；
5. 遍历 `WEAPON_DEFS`，用 `GUN_BUILDERS[def.id]()` 建模，得到 `parts`（包含 `group`、`mag`、`bolt`、`pump`、`flashPos` 等）；
   - 枪模网格不投射/接收阴影；
   - 在 `flashPos` 处添加枪口焰平面 `parts.flash`（初始隐藏），记录 `flashBase = def.flashScale`、`baseMagPos`、`baseBoltPos`；
   - 加入 `weaponScene`，并推入 `weapons` 数组：`{ def, mag, reserve, group, parts }`；
6. 当前武器 `curWeapon = 0`，只有 0 号枪模可见。

### 视图模型（`viewmodels.js`）

- 辅助函数：`wBox / wCyl / wLimb / wGlove / addArmsDefault`，用基础几何拼出枪身、弹匣、枪机、握把、瞄具、手臂与手套；
- 四个建模函数：`buildAR / buildSMG / buildShotgun / buildDMR`，通过 `GUN_BUILDERS = { ar, smg, shotgun, dmr }` 暴露；
- 每把枪返回的 `parts` 至少包含：`group`（整枪根节点）、`mag`（弹匣，用于换弹动画）、`bolt`（枪机/拉机柄）、`pump`（霰弹枪护木，可选）、`flashPos`（枪口位置）。

## 3. 武器状态（`weaponSystem.js` 模块级变量）

| 变量 | 含义 |
| --- | --- |
| `weapons` / `curWeapon` | 武器列表与当前索引（`export let`，供 HUD、调试接口读取） |
| `fireCooldown` | 距离下次可开火的时间 |
| `semiLatch` / `emptyClickLatch` | 半自动扳机锁存 / 空仓提示音锁存（松开左键复位） |
| `reloading / reloadT / reloadStage` | 换弹状态、剩余时间、阶段（0~3） |
| `pumpT / pumpSoundPlayed` | 霰弹枪泵动计时与音效标记 |
| `adsT` | 开镜过渡值 0~1（`export let`，供 HUD/移动/相机读取） |
| `switching` | 切枪对象 `{ from, to, t, dur, swapped }` 或 `null` |
| `throwT / throwSpawned` | 投雷动作剩余时间、是否已生成手雷 |
| `bloom` | 连射扩散累积值 |
| `sprintT` | 冲刺持枪姿态过渡 |
| `landDip / landVel` | 落地下沉弹簧（由 `applyLandingImpact` 写入） |
| `swayCur` | 鼠标惯性造成的武器滞后位移 |
| `bobPhase` | 移动摆动相位 |
| `weaponLight / muzzleFlashT / muzzleFlashMesh` | 枪口闪光灯与枪口焰 |
| `recoilSpring` | 视图模型后坐力弹簧 `{p, pv, r, rv}` |

## 4. 每帧更新（`updateWeapons`）

按顺序处理：

1. **冷却与扩散恢复**：`fireCooldown` 递减；`bloom` 按 `bloomDecay · dt · (0.55 + bloom·0.4)` 衰减；
2. **泵动**：`pumpT` 递减，进行到 55% 时播放泵动音效；
3. **切枪**：`switching.t += dt`；到 50% 时长时交换 `curWeapon`、切换枪模可见性、取消换弹与扩散；到 `dur`（0.52s）结束；
4. **投雷**：`throwT` 递减，进度跨过 55% 时调用 `spawnPlayerGrenade()`（保证手雷在动作中段飞出）；
5. **开镜**：`canAds = !dead && !switching && throwT <= 0 && !player.sprinting && !reloading`；按住右键且允许时目标为 1，否则为 0；`adsT = damp(adsT, target, 进入 13 / 退出 11, dt)`；
6. **换弹**：
   - **逐发装填**（`shellReload`，霰弹枪）：换弹中按住左键且弹匣有弹可打断换弹并立即开火；否则 `reloadT` 到期时装 1 发（`mag++`, `reserve--`），播放 `shell` 音效，满弹或备弹耗尽结束，否则继续 `shellTime`；
   - **整匣换弹**：按进度触发阶段音效与动作——16% `magout`，52% 完成弹药转移 `magin`，74% `bolt`，100% 结束；
7. **开火**：
   - 未在换弹/切枪/投雷且未阵亡时，`wantFire = mouse.left && (def.auto || !semiLatch)`；
   - 冷却结束且泵动结束时：若弹匣为空，首次点击播放空仓声并自动开始换弹（有备弹时）；否则调用 `fireWeapon(w, def)`；
8. **锁存复位**：松开左键时 `emptyClickLatch = semiLatch = false`；
9. **枪口灯光与枪口焰**：`weaponLight.intensity` 向 0 阻尼衰减；`muzzleFlashT` 归零后隐藏枪口焰；
10. **鼠标惯性**：读取并清零 `inputState.lookDelta`，换算成 `swayCur` 目标并阻尼跟随（开镜时在视觉阶段大幅减弱）；
11. **弹簧积分**：`recoilSpring` 用刚度 150、阻尼 16 的弹簧积分；`landDip/landVel` 用刚度 95、阻尼 15 的弹簧积分；
12. **FOV**：`targetFov = lerp(BASE_FOV, def.adsFov, adsT)`，同时更新主相机与武器相机投影；
13. **视图模型动画**：`updateWeaponVisual(dt, w, def)`。

## 5. 开火（`fireWeapon`）与命中判定（`castPlayerShot`）

### 5.1 扩散与弹丸方向

```text
spread = lerp(spreadHip, spreadAds, adsT)
       + moveFactor · spreadMove · (1 - adsT·0.6)
       + airFactor · (1 - adsT·0.5)
       + bloom · (1 - adsT·0.35)
       + (sprinting ? 1.8 : 0)
```

- `moveFactor = clamp(水平速度 / 7.5, 0, 1)`，`airFactor = grounded ? 0 : 0.7`；
- 每颗弹丸在扩散圆锥内采样：`r = sqrt(random) · tan(spread)`，随机方位角 `a`，方向 = `fwd + right·cos(a)·r + up·sin(a)·r` 并归一化（`sqrt` 保证圆盘内均匀分布）。

### 5.2 每次开火的完整流程

1. `w.mag--`，`fireCooldown = 60 / rpm`，半自动设置 `semiLatch = true`；
2. 对每颗弹丸调用 `castPlayerShot(camera.position, dir, def)`；
3. **曳光弹**：每次开火最多前 3 颗命中距离 > 3.5m 的弹丸生成曳光；起点从相机前方 3m 开始（避免贴近相机变成巨大光柱），`thickness 0.028, life 0.05`，暖色 HDR；
4. **枪口效果**：显示枪口焰网格并随机旋转/缩放，`muzzleFlashT = 0.048`，`weaponLight.intensity` 设为 3.4（霰弹枪 5.2）；
5. **枪口烟**：在相机前方 0.9m 处生成世界空间烟雾粒子；
6. **后坐力**：
   - 视角上跳 `player.pitch += recoilPitch·DEG·adsMul·rand(0.85~1.15)`，水平偏移 `player.yaw += recoilYaw·DEG·adsMul·rand(-1~1)`，`adsMul = 1 - adsT·0.3`；
   - 视图模型弹簧冲量：`recoilSpring.pv.z += recoilKickPos·70·kickScale·rand(...)`、`pv.y`、`rv.x`、`rv.z`，`kickScale = 1 - adsT·0.45`；
7. **连射扩散**：`bloom = min(bloomMax, bloom + bloomPerShot)`；
8. **镜头震动**：霰弹枪 0.014，其余 0.006，时长 0.1s；
9. **音效与 AI 听觉**：`audio.sfxGun(def.id, false)`，`notifyEnemiesNoise(camera.pos, def.noise)` 让范围内敌人警觉；
10. **抛壳**：在相机右前方生成弹壳，继承部分玩家速度（`ejectShell`）；
11. **泵动**：`def.pump` 时设置 `pumpT = pumpTime`；
12. 记录 `lastFireTime`（玩家脱战计时用），刷新武器 HUD。

### 5.3 `castPlayerShot(ox, oy, oz, dx, dy, dz, def)`

1. `rayWorld(..., maxDist = 160)` 得到最近的场景命中 `wh`，设 `bestT = wh ? wh.t : 160`；
2. 遍历存活敌人，用 `rayEnemy(e, ..., bestT)` 做头部球体 + 身体包围盒检测，取更近者记录 `bestEnemy / bestHead`；
3. **命中敌人**：
   - 距离衰减：`falloff = bestT <= falloffStart ? 1 : lerp(1, falloffMin, clamp01((bestT - falloffStart) / (falloffEnd - falloffStart)))`；
   - `dmg = damage · falloff · (head ? headMult : 1)`；
   - 生成血雾 `spawnBlood`（爆头 12 个粒子，否则 8 个）；
   - `bestEnemy.takeDamage(dmg, ...)` 返回是否击杀；
   - `showHitmarker(kind)` 与 `audio.sfxHitmarker(kind)`，`kind` 为 `kill / head / hit`；
   - 击杀时调用 `addScoreForKill(enemy, { head, explosive: false })`；
4. **命中场景**：
   - 若命中油桶碰撞体（`collider.kind === 'barrel'` 且有 `ref`）：`damageBarrel(ref, 40, ...)` 并播放金属命中特效；
   - 否则按碰撞体材质调用 `spawnImpactEffects`（金属火花、混凝土尘土、木头碎屑、泥土等）；
5. **未命中**：返回 `dist = maxDist` 的远端位置。

## 6. 换弹、切枪与投雷入口

| 函数 | 触发 | 行为 |
| --- | --- | --- |
| `startReload()` | R 键 / 空仓自动 | 条件：未阵亡、未换弹、未切枪、未投雷、泵动结束、`mag < magSize`、`reserve > 0`；设置 `reloading` 与初始 `reloadT` |
| `switchWeapon(idx)` | 1~4 键 / 滚轮 | 条件：未阵亡、未切枪、未投雷、索引不同且合法；创建 `switching`（0.52s），中断换弹/泵动/扩散 |
| `startGrenadeThrow()` | G 键 | 条件：未阵亡、未投雷、未切枪、`player.grenades > 0`；中断换弹，`throwT = THROW_DUR` |
| `resetWeaponState()` | 重生 / 重开 | 所有武器弹药补满、切回 0 号枪、清零所有计时与弹簧、隐藏枪口焰、刷新 HUD |

## 7. 视图模型动画（`updateWeaponVisual`）

每帧计算枪模根节点 `parts.group` 的位置与旋转：

- **腰射 ↔ 开镜**：腰射基准位置 `(0.17, -0.165, -0.42)`、旋转 `(0.02, 0.055, 0)`；开镜时位置过渡到 `(0, 0, def.adsZ)`、旋转归零；
- **鼠标惯性**：`swayCur` 加到位置/旋转上，开镜时缩放系数 `lerp(1, 0.1, adsT)`；
- **呼吸晃动**：低频正弦，开镜时衰减 82%；
- **移动摆动**：按 `bobPhase` 与移动速度产生位移和横滚，开镜时衰减 86%，冲刺时再减半；
- **冲刺姿态**：`sprintT` 插值出枪口朝右下收枪的姿态；
- **后坐力弹簧**：把 `recoilSpring.p / r` 叠加到位置与旋转；
- **落地下沉**：`landDip` 叠加到 `py` 与 `rx`；
- **换弹动画**：
  - 霰弹枪：整枪侧倾 + 上下轻微点动；
  - 其他武器：整枪侧倾；进度 16%~45% 弹匣下移拔出，45%~72% 新弹匣推入；72%~90% 枪机/拉机柄后拉再复位；
- **泵动护木**：`pumpT` 期间 `parts.pump.position.z` 按 `sin(πp)` 往复 0.085m；
- **切枪**：`switching` 期间枪模向下/向右/旋转收起再抬起；
- **投雷**：`throwT` 期间枪模向左下方摆动；
- **瞄准镜**：`def.scope` 且 `adsT > 0.86` 时隐藏整枪网格，由 HUD 的 `#scopeOverlay` 全屏瞄准镜遮罩接管画面。

`applyLandingImpact(impact)` 由玩家落地时调用：

```js
landDip = Math.min(0.05, impact * 0.0045);
landVel -= Math.min(1.9, impact * 0.22);
```

## 8. 与其他系统的交互

- **玩家移动**：`adsT > 0.3` 时移动速度降低；`reloading` 时 ×0.85；冲刺会取消开镜并影响武器姿态；
- **HUD**：`updateWeaponHUD()` 在弹药/武器/换弹状态变化时刷新；`updateHUD` 每帧读取 `adsT / bloom / reloading / switching / throwT` 绘制准星与提示；
- **相机**：`updateWeapons` 修改主相机 FOV；后坐力直接修改 `player.pitch / player.yaw`；
- **敌人**：枪声通过 `notifyEnemiesNoise` 传播；命中通过 `rayEnemy / takeDamage` 结算；
- **计分**：击杀调用 `addScoreForKill`，连杀奖励会反向调用 `refillReserveAmmo / refillAllAmmo` 修改 `weapons` 弹药。
