# 06 · 寻路与敌人 AI

相关文件：[ai/nav.js](../src/js/ai/nav.js)、[ai/enemyTypes.js](../src/js/ai/enemyTypes.js)、[ai/enemyModel.js](../src/js/ai/enemyModel.js)、[ai/enemy.js](../src/js/ai/enemy.js)。

## 1. 寻路网格（`nav.js`）

### 1.1 网格

- 单元尺寸 `GRID_CELL = 2`（米），边长 `GRID_N = 75`，覆盖 `150m × 150m`；
- `navBlocked` 为 `Uint8Array(75 × 75)` 阻挡表；
- `buildNavGrid()` 在初始化 70% 时调用：对每个格子中心调用 `circleFree(cx, cz, 0.68)`，不可站立记为 1；
- 复用型数组 `_gScore / _came / _closed` 避免每次寻路分配内存。

坐标换算：

```text
worldToCell(x, z) = (clamp(floor((x + MAP_HALF) / 2), 0, 74), clamp(floor((z + MAP_HALF) / 2), 0, 74))
cellCenter(gx, gz) = (-MAP_HALF + gx·2 + 1, -MAP_HALF + gz·2 + 1)
```

`nearestFreeCell(gx, gz)` 若当前格被阻挡，则在半径 1~8 的环形范围内搜索最近的空闲格。

### 1.2 A*（`findPath(sx, sz, tx, tz)`）

- 起点/终点先映射到最近空闲格；相同则直接返回目标点；
- 8 邻域扩展，禁止斜向穿墙（斜走时要求两个正交邻格都可走）；
- 代价：直走 1，斜走 1.4142；
- 启发函数：八方向距离（octile）`max(dx,dz) + 0.4142·min(dx,dz)`；
- 开放集用二叉最小堆 `MinHeap`（按 `f` 值上浮/下沉）；
- 找到终点后回溯父节点生成格子中心路径；
- 终点若 `circleFree(tx, tz, 0.5)` 则用真实目标点替换最后一个格心；
- **路径拉直**：用 `lineWalkable`（每 0.55m 采样一次 `circleFree(..., 0.52)`）检查两点间是否可直线通过，跳过中间多余拐点，使路径更自然。

### 1.3 其他辅助

- `randomWalkablePoint(cx, cz, minR, maxR)`：在圆环范围内随机采样 30 次，返回第一个 `circleFree(x, z, 0.7)` 的点；用于巡逻目标与出生点兜底。
- `findCoverPoint(ex, ez, px, pz)`：在敌人周围 4 个环（半径 2.3 / 4.6 / 6.9 / 9.2m）各取 14 个方向搜索掩体点，要求：
  1. 该点可站立（`circleFree 0.58`）；
  2. 与玩家距离在 5~32m；
  3. 玩家视线被遮挡（`segmentBlocked` 返回 true）；
  4. 该点左右 1.2m 至少有一侧可站立且能看见玩家（便于探身射击）；
  5. 评分 `半径 + |距离 - 12|·0.35 + 随机(0~1.2)` 越小越好，找到即停止扩大环。

## 2. 敌人类型（`ENEMY_TYPES`）

| 字段 | 含义 |
| --- | --- |
| `name / score` | 显示名、击杀基础分 |
| `hp` | 基础生命（实际血量随波次提升：`round(hp · (1 + 0.055·min(8, wave - 1)))`） |
| `speed / sprintSpeed` | 步行 / 冲刺速度 |
| `acc` | 基础命中率 |
| `burstMin / burstMax / burstInterval / burstCooldown` | 点射发数、发间隔、点射冷却区间 |
| `damage` | 每发伤害（随波次提升：`·(1 + 0.05·min(6, wave - 1))`） |
| `preferMin / preferMax` | 理想交战距离，用于进退走位 |
| `react` | 发现玩家后的反应延迟（秒） |
| `fov` | 视野半角余弦阈值（值越大视野越窄） |
| `grenade / melee` | 是否投掷手雷 / 是否近战 |
| `scale / heavy` | 体型缩放 / 重装标识（影响模型、血量、护目镜颜色等） |
| `gunSound` | 使用哪把枪的枪声音色 |
| `cloth / vest / helmet` | 服装、防弹衣、头盔配色 |

| 兵种 | 血量 | 速度/冲刺 | 命中率 | 点射 | 单发伤害 | 偏好距离 | 反应 | 手雷 | 近战 | 分数 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `rifleman` 步枪兵 | 100 | 3.1 / 4.9 | 0.40 | 3~5 发 ×0.115s，冷却 1.1~2.0s | 9 | 10~20 | 0.55s | 是 | 否 | 100 |
| `rusher` 突击手 | 78 | 4.7 / 6.9 | 0.32 | 4~7 发 ×0.085s，冷却 0.8~1.5s | 7 | 2.5~6 | 0.32s | 否 | 是（16 + 波次加成） | 80 |
| `heavy` 重装兵 | 290 | 2.2 / 2.9 | 0.40 | 9~14 发 ×0.1s，冷却 1.6~2.6s | 8 | 8~15 | 0.7s | 是 | 否 | 200 |

## 3. 敌人模型（`enemyModel.js`）

- `initEnemyMaterials()`：为每个兵种创建共享基础材质 `ENEMY_MATS[type]`：布料 `TEX.fabric`、防弹衣 `TEX.fabric`、头盔 `TEX.metalPaint`、皮肤、深色件、枪械、护目镜（重装兵为红色发光 `MeshBasicMaterial`）。
- `buildEnemyModel(type)`：
  - 为每个敌人克隆一份 `cloth / vest / helmet` 材质（用于受击红闪，不污染其他敌人）；
  - 层级：`root` → `fallPivot`（死亡倒地旋转）→ `body` → 骨盆、左右腿（`leg` + 膝盖 `knee`）、`torsoPivot` → 躯干/防弹衣/弹匣包、`headPivot`（头、下颌、`helmetGroup` 头盔 + 护目镜）、双臂（`armL/R` + 肘 `elbowL/R`）、`gunGroup`（武器 + 枪口局部坐标 `muzzleLocal`）；
  - 重装兵额外加厚防弹衣、肩甲与头盔侧件；
  - 返回 `{ root, fallPivot, body, legL, legR, kneeL, kneeR, torsoPivot, headPivot, helmetGroup, armL, armR, elbowL, elbowR, gunGroup, muzzleLocal, mats }`。
- `solveArmIK(armPivot, elbowPivot, target, poleX, poleY, poleZ)`：两骨解析 IK，让双手在躯干局部空间中始终握在枪上（目标点由 `gunGroup.localToWorld` 再转入 `torsoPivot` 局部坐标得到）。

## 4. `Enemy` 类（`enemy.js`）

### 4.1 构造与主要字段

```js
enemies = []        // 所有敌人（含尸体）
flyingHelmets = []  // 被打飞的头盔
```

`new Enemy(type, x, z)` 初始化：

- 位置、朝向、速度；`hp = maxHp = round(cfg.hp · (1 + 0.055·min(8, wave - 1)))`；
- `buildEnemyModel(type)` 并加入场景；
- 状态 `patrol`、`alerted = false`、`reactTimer`；
- 视觉感知缓存 `visible`、`timeSinceSeen`、`lastKnown`（最后已知玩家位置）；
- 路径 `path / pathIdx / repathT`；
- 动画 `animPhase / animSpeed / aimPitch / crouchT`；
- 战斗计时：`fireCooldown / burstLeft / burstTimer / grenadeCd / coverCd / dodgeCd / meleeCd`；
- 掩体 `coverPoint / coverT / peeking / atCover / peekOff / leanCur`；
- 受击 `staggerT / hitFlash / recoilT / helmetDetached`；
- 死亡 `dead / dying / deathT / deathTarget / deathVel / deathSpin / exploded / removing`；
- 躲避手雷 `fleeT / fleeFrom`。

### 4.2 感知

每帧 `updateAI` 中计算：

```text
dist = 与玩家水平距离
eyeY = pos.y + (1.62 - crouchT·0.42) · scale
可见条件：!player.dead && dist < 65 && (dist < 5 || 玩家在视野锥内 || 已警戒)
          且 !segmentBlocked(敌人眼睛, 玩家胸口)
```

- 首次看到玩家：进入 `react` 反应延迟（随机 0.85~1.2 倍），到期后 `alert(true, dist)`；
- 已经看到则持续更新 `lastKnown`；
- 失去视野时累计 `timeSinceSeen`。

**被瞄准闪避**：已警戒、距离 3~48m 且处于 `engage/chase` 时，若玩家前向与敌人方向点积 > 0.985 持续 0.42 秒，触发 `startDodge()`。

**躲避手雷**：任意激活手雷距敌人 < 7.2m 且引信 > 0.3s 时，设置 `fleeT = 1.3` 并记录手雷位置，期间以 `sprintSpeed × 1.25` 远离；被墙挡住时沿切线逃跑。

### 4.3 状态机

| 状态 | 进入条件 | 行为 | 退出 |
| --- | --- | --- | --- |
| `patrol` 巡逻 | 初始 / 搜索超时 / 玩家死亡 | 在 8~20m 内随机选可行走点，寻路走过去，到达后停留 1.0~2.6s 并左右张望 | 看到玩家或听到噪声 |
| `search` 搜索 | 听到枪声/爆炸；失去目标 | 前往 `lastKnown` 寻路，到达后原地左右张望 4 秒 | 看到玩家 → `engage`/`chase`；4 秒无果 → `patrol` |
| `chase` 追击 | 距离较远（≥ 32m）或丢失视线 | 以 `sprintSpeed` 追向玩家/`lastKnown`；能看到时边走边开火；到达或丢失 → `search`/`engage`；`stateT > 8` 无视野 → `search` | 看到且距离 < 30 → `engage` |
| `engage` 交战 | 看到玩家且距离 < 32 | 面向玩家，按偏好距离径向进退 + 周期性左右横移；`rusher` 贴近；按点射开火；投手雷；残血找掩体；近战 | 丢失视线 0.9s → `chase`；进入 `cover`/`dodge` |
| `cover` 掩体 | 交战且血量 < 90%、冷却到期，找到掩体点 | 先冲刺到掩体；到达后蹲下隐藏，周期性探身（选择能看见玩家的一侧）开火，再缩回；若蹲下仍被看到或超时 → `engage` | 玩家死亡 → `patrol`；超时 → `engage` |
| `dodge` 闪避 | 被瞄准 / 受击时概率触发 | 以 `sprintSpeed × 1.35` 向侧向冲刺 0.45~0.75s，同时可开火 | 计时结束回到 `prevState` |
| `dead` 死亡 | `hp <= 0` | 执行倒地 / 爆炸抛飞动画，6.5s 后下沉，9.9s 后移除 | — |

另外 `fleeT > 0` 时优先执行躲避手雷的逃跑分支，覆盖状态机行为。

### 4.4 射击（`updateBurst` / `fireEnemyShot`）

**点射控制**：

- 点射进行中：按 `burstInterval × rand(0.9~1.15)` 逐发开火，直到 `burstLeft` 归零；
- 空闲且冷却结束：若朝向与玩家方向误差 < 0.4 rad，则随机 `burstMin~burstMax` 发开始一轮点射，并设置下次点射冷却 `burstCooldown`。

**单发命中判定**（概率命中而非真实弹道）：

```text
acc = cfg.acc · (1 + 0.035·min(6, wave-1))
    · clamp(1.12 - dist/70, 0.35, 1.1)     // 距离越远越不准
    · (1 - clamp(玩家速度/12, 0, 0.45)·(冲刺 ? 1.25 : 1))  // 玩家移动降低命中
    · (玩家在空中 ? 0.72 : 1)
    · (敌人移动速度 > 1.2 ? 0.72 : 1)
    · (敌人蹲下 ? 1.12 : 1)
    · (玩家无敌 ? 0 : 1)
acc = clamp(acc, 0.04, 0.78)
```

- 命中时目标点 = 玩家胸口 + 小随机散布；未命中时目标点向玩家侧方/上方随机偏移；
- 从枪口到目标点发射 `rayWorld`：若先撞到场景，在命中点生成对应材质特效；
- 否则若 `willHit` 且枪口到玩家无遮挡：造成 `cfg.damage · (1 + 0.05·min(6, wave-1))` 伤害并调用 `damagePlayer`；
- 否则在目标点后方再检测一次场景命中，生成命中特效；同时计算子弹是否贴近相机（< 1.9m）并播放呼啸声 `audio.sfxWhiz(pan)`；
- 曳光弹：`clipTracerEnd` 在靠近摄像机 2.4m 内把终点截断到镜头前 1.8m，避免巨大光柱；生成曳光、枪口闪光、枪声（带空间位置）；
- 后坐：`recoilT = 1`、`aimPitch += 0.014`、更新 `lastKnown`。

### 4.5 手雷与近战

- **投雷**：`engage` 中若 `cfg.grenade`、冷却结束、距离 8~28m 且可见，并且场上激活手雷 < 3，则调用 `throwEnemyGrenade(this, player.pos.x, player.pos.z)`，冷却 9~15 秒；
- **近战**：`cfg.melee`（突击手）距离 < 1.75m 且冷却结束时，每 1.15 秒造成 `16 + (wave - 1) × 1.5` 伤害（`damagePlayer(..., 'melee')`）。

### 4.6 受击与死亡

`takeDamage(dmg, x, y, z, dx, dy, dz, isHead, weaponId)`：

- 扣血、`hitFlash = 1`（材质自发光红闪）、`staggerT = 0.24`（躯干后仰抖动）；
- 未警戒则立即警戒；更新 `lastKnown`；`patrol/search` 状态被打时立即转 `engage`（可见）或 `chase`；
- **爆头脱盔**：首次爆头且头盔还在时 `detachHelmet()`：把 `helmetGroup` 用 `scene.attach` 脱离模型，加入 `flyingHelmets` 做重力/弹跳物理（落地反弹，8.5s 后下沉，11.5s 后移除）；
- `hp <= 0` → `die()` 返回 `true`；否则冷却允许时有 55% 概率立即触发闪避。

`die(dx, dy, dz, isHead, explosive)`：

- 根据受击方向与敌人朝向决定向后倒下的轴向（`x` 或 `z`）与目标角度；
- 爆炸击杀（`explosive`）会标记 `exploded = true`，赋予水平与向上初速度以及旋转速度，做抛飞物理（落地反弹、1.5s 后倒地静止）；
- 普通击杀在 0.62 秒内缓动倒地；
- `deathT > 6.5` 开始下沉，`sinkT > 3.4` 标记 `removing` 并从场景移除（`updateEnemies` 下一帧从数组删除）。

### 4.7 动画（`updateAnimation`）

纯程序化、无骨骼动画资源：

- 根节点位置/朝向；掩体探身时按 `leanCur` 横向侧移（仅视觉与枪口位置）；
- 按实际速度推进步态相位 `animPhase`，跨过半步时在 18m 内播放脚步声；
- 腿部：前后摆动 + 膝部弯曲 + 侧移外展；下蹲时腿部前抬、膝盖深弯；
- 身体：上下起伏、侧倾；`torsoPivot` 叠加瞄准俯仰、受击踉跄抖动；
- `gunGroup` 跟随瞄准俯仰与后坐 `recoilT`；
- 更新矩阵后用 `gunGroup.matrixWorld` 计算 `muzzleWorld` 枪口位置、用 `headPivot` 计算 `headWorld` 头部中心（供玩家射线爆头判定）；
- 双臂用 `solveArmIK` 实时握住枪的护木与握把。

## 5. 与玩家武器的交互

### 5.1 玩家射线 vs 敌人（`rayEnemy`）

- **头部**：以 `headWorld` 为中心、半径 `0.185 · scale` 的球体求射线交点；
- **躯干**：宽 `0.29·scale`、高从 `0.22·scale` 到 `(1.56 - crouchT·0.38)·scale` 的 AABB（`rayAABB`）；
- 取最近命中；头部命中优先于同样近的躯干命中；返回 `{ t, head }` 或 `null`。

### 5.2 噪声警觉（`notifyEnemiesNoise(x, y, z, radius)`）

- 玩家开枪（`def.noise`：40~65）、爆炸（55）都会调用；
- 半径内未警戒敌人：以 `clamp(1.15 - d/radius, 0.3, 1)` 的概率被惊动，进入 `search` 状态并记录声源为 `lastKnown`；
- 已警戒且在 `radius × 0.75` 内的敌人更新 `lastKnown` 为声源位置。

### 5.3 每帧更新（`updateEnemies`）

1. 倒序遍历 `enemies`：调用 `e.update(dt)`，`removing` 的移除；
2. 存活敌人两两分离：距离 < 0.85m 时互相推开一半重叠量，并用 `resolveCircle(..., 0.4)` 修正与场景的碰撞；
3. 更新 `flyingHelmets` 物理（重力 18，落地反弹 0.35，11.5s 后移除）。
