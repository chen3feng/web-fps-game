# 04 · 玩法系统：玩家、手雷、爆炸、波次与计分

相关文件：[gameplay/gameData.js](../src/js/gameplay/gameData.js)、[gameplay/player.js](../src/js/gameplay/player.js)、[gameplay/grenades.js](../src/js/gameplay/grenades.js)、[gameplay/explosion.js](../src/js/gameplay/explosion.js)、[gameplay/scoring.js](../src/js/gameplay/scoring.js)、[gameplay/waves.js](../src/js/gameplay/waves.js)。

## 1. 对局数据（`gameData.js`）

```js
game = {
  score, kills, wave, waveState,      // waveState: 'idle' | 'active' | 'cleared'
  waveTotal, waveKilled,              // 当前波次总数与已击杀
  spawnQueue: [], spawnTimer,         // 待生成敌人队列与生成计时
  waveClearedT,                       // 清场后到下一波的倒计时
  multiKill, lastKillTime,            // 多杀统计（2.6 秒窗口）
  artilleryCount, startDelay, shotsFired,
}
wave = 1             // 供敌人 AI 读取的当前波次（setWave 同步）
spawnPoints = [...]  // 16 个玩家出生/重生候选点
```

敌人血量按 `wave` 缩放（见 [06-ai-and-enemies.md](06-ai-and-enemies.md)）。

## 2. 玩家（`player.js`）

### 2.1 数据结构

```js
player = {
  pos: Vector3, vel: Vector3,
  yaw, pitch,                       // 视角（弧度），pitch 限制 ±1.45
  health: 100, maxHealth: 100,
  grenades: 3, maxGrenades: 4,
  grounded, sprinting, jumpLatch,
  invuln,                           // 重生后的短暂无敌时间
  lastDamageTime, dead,
  deathT, deathRoll, respawnT,      // 死亡镜头与自动重生倒计时
  hurtFlash, bobT, stepPhase, hbT,  // 受伤红晕、相机摆动、脚步相位、心跳计时
  killStreak, streak3, streak5, streak7, streak10,
}
```

模块级还有：`dead`（全局阵亡标志，`export let` + `setDead`）、`lastFireTime`（+ `setLastFireTime`）、`playerForward`（水平朝向单位向量，供阴影与武器使用）、`camShake`。

### 2.2 每帧更新（`updatePlayer`）

**阵亡分支**：累加 `deathT`、递减 `respawnT`（初始 4 秒），归零后调用 `respawnPlayer()`。

**存活逻辑**：

1. **输入方向**：W/S 前后、A/D 左右，按 `yaw` 转换为世界方向并归一化；
2. **冲刺条件**：按住 Shift + 向前 + 未按鼠标左右键 + `adsT < 0.2` + 不在换弹/投雷/切枪 + 落地；
3. **速度**：步行 `4.6`，冲刺 `7.4`；开镜时乘 `lerp(1, 0.62, adsT)`；换弹时乘 `0.85`；
4. **加速阻尼**：`damp(vel, target, grounded ? 13 : 2.6, dt)`，空中操控明显变弱；
5. **跳跃**：落地时按空格，`vel.y = 7.6`，`jumpLatch` 防止长按连跳；
6. **重力**：`GRAVITY = 22`；落地时调用 `applyLandingImpact(impact)` 让武器下沉，播放落地音效并触发轻微镜头震动；
7. **位移与碰撞**：水平位移后与敌人保持 0.84m 最小间距，然后 `resolveCircle(player.pos, PLAYER_RADIUS)` 解算静态碰撞；
8. **脚步声**：落地且水平速度 > 1.2 时推进 `stepPhase`，超过 1 播放脚步并清零；
9. **脱战回血**：距上次受伤超过 5 秒，每秒回复 9 点；
10. **低血量心跳**：生命 < 35 时每 1.15 秒播放一次心跳音效。

### 2.3 受伤、死亡与重生

`damagePlayer(amount, srcX, srcZ, kind)`：

- `dead` 或 `invuln > 0` 或 `amount <= 0` 时忽略；
- 扣血、记录 `lastDamageTime`、叠加 `hurtFlash`（驱动调色 Pass 红晕）；
- 播放受伤音效、按伤害值触发镜头震动、添加方向受伤指示器；
- 生命 ≤ 0 时调用 `playerDie()`。

`playerDie()`：

- 置 `dead = true`、`player.dead = true`，`respawnT = 4.0`，随机 `deathRoll`（死亡时镜头侧倾方向）；
- 清空鼠标按键、触发一次强震、调用 HUD `onPlayerDeath()` 显示结算界面。

`respawnPlayer()`：

- 在 `spawnPoints` 中筛选 `circleFree` 的出生点，按「离最近敌人越远越好 + 随机 0~4」打分选最优；
- 重置位置、速度、朝向（面向地图中心）、生命、`invuln = 3.0`、手雷至少 2 个、连杀计数；
- `resetWeaponState()`、隐藏死亡界面、清除 `dead`；
- 把处于 `engage` 状态的敌人切到 `search` 并清空弹匣计数与路径，给玩家喘息时间。

### 2.4 相机（`updateCamera`）

- **阵亡**：1.1 秒内用缓动把相机从视点高度 `EYE_HEIGHT` 降到 0.42m，俯仰过渡到 -0.16，并加上 `deathRoll` 侧倾；
- **存活**：
  - 移动摆动：按速度推进 `bobT`，产生垂直/水平偏移与轻微横滚；
  - 落地下沉：`landDip * 1.3`；
  - 镜头震动：`camShake` 衰减后叠加多频正弦位移与横滚；
  - 位置 = `player.pos + (0, EYE_HEIGHT, 0) + 摆动 + 震动`，旋转顺序 `YXZ`，`pitch + sy`、`yaw + sx`；
  - `camera.updateMatrixWorld(true)` 后计算水平前向 `playerForward`（供太阳阴影跟随、武器朝向等使用）；
  - `hurtFlash` 向 0 阻尼衰减。

`addCameraShake(amp, dur)`：新震动强度不小于当前剩余强度时才替换，避免弱震动覆盖强震动。

## 3. 手雷（`grenades.js`）

### 3.1 投掷

- **玩家**：按下 G 触发 `startGrenadeThrow()`（武器系统），`throwT = THROW_DUR = 0.56s`；在动作进度到 55% 时调用 `spawnPlayerGrenade()`：
  - 消耗 1 枚手雷，从相机位置沿视线前方 0.55m、右侧 0.22m 生成；
  - 初速度 = 视线方向 × 16.5 + 向上 3.2 + 玩家速度的一半（水平）/ 30%（垂直）；
  - 引信 `GRENADE_FUSE = 2.4s`。
- **敌人**：`throwEnemyGrenade(e, px, pz)` 根据与玩家的距离计算飞行时间 `t = clamp(d / 11.5, 0.75, 1.7) ± 随机`，并预判玩家移动 `target = player.pos + player.vel * t * 0.55`，用抛体公式反推初速度：
  ```text
  vy = (0.12 - sy + 0.5·g·t²) / t
  ```
  引信 2.6s。

`spawnGrenade(owner, x, y, z, vx, vy, vz, fuse)` 创建手雷网格（球体 + 拉杆）、随机旋转轴与角速度，推入 `grenades` 数组。

### 3.2 物理与引爆（`updateGrenades`）

每帧对每颗手雷：

1. `fuse -= dt`；
2. 重力 `vel.y -= GRAVITY * dt`，位置积分；
3. **地面** `y < 0.075`：落地后若下落速度 < -1.3 则反弹（垂直速度 × 0.38，水平 × 0.7，播放弹跳声），否则贴地并用指数摩擦 `exp(-3.2dt)` 减速；
4. **静态碰撞盒**：以半径 0.09 的圆与实体碰撞体做解算，反弹法向速度（恢复系数约 0.42），撞击够强时播放弹跳声；
5. 坐标限制在地图边界内；
6. 同步网格位置并绕随机轴旋转；
7. 每 0.05 秒喷出一缕 `PS_SMOKE` 烟雾拖尾；
8. `fuse <= 0`：标记失效、移除网格并调用 `explode(ex, ey, ez, { radius, damage, owner })`：
   - 玩家手雷：半径 7.5，伤害 150；
   - 敌人手雷：半径 7.0，伤害 120。

已失效的手雷在下一帧从数组与场景移除。

## 4. 爆炸与油桶（`explosion.js`）

### 4.1 `explode(x, y, z, opts)`

参数：`radius`（默认 7）、`damage`（默认 150）、`owner`（`'grenade' | 'player' | 'enemy' | 'barrel' | 'artillery'`）。

执行顺序：

1. **视觉与听觉**：`spawnExplosionFX`、`audio.sfxExplosion`（音量随半径缩放）；
2. **镜头震动**：按相机到爆心距离衰减 `shakeAmp = clamp(1 - d/(radius·5.5), 0, 1) · 0.085`；
3. **惊动敌人**：`notifyEnemiesNoise(x, y, z, 55)`；
4. **玩家伤害**（存活时）：
   - 判定距离 `pd`（到玩家胸口高度 `pos.y + 0.9`），最大范围 `radius × 1.35`；
   - 衰减系数 `f = 1 - pd/maxD`，再按 `f²·0.9 + f·0.1` 曲线；
   - 玩家与爆心之间有遮挡（`segmentBlocked`）时伤害 × 0.28；
   - 自己投出的手雷对自身伤害 × 0.7；
   - 造成伤害时把玩家沿水平方向击退 `6·f`，落地状态下 `f > 0.35` 会被掀起 `vel.y += 2.6·f`；
5. **敌人伤害**：
   - 判定距离到敌人胸口 `pos.y + 1.0`，最大范围 `radius × 1.5`；
   - 同样曲线衰减，遮挡时 × 0.3；
   - 调用 `e.takeDamage(..., 'explosion')`，击杀后 `addScoreForKill(e, { explosive: true })`；
6. **油桶连锁**：范围内 `radius × 1.25` 的存活油桶直接 `damageBarrel(b, 999, ...)`。

### 4.2 可引爆油桶

`damageBarrel(b, dmg, hx, hy, hz, dx, dy, dz)`：

- 未命中/已爆炸/已死亡时忽略；
- 扣血 `b.hp -= dmg`（初始 30）；未爆时在命中点喷少量火花粒子；
- 血量 ≤ 0：
  - 标记 `alive = false, exploded = true`，隐藏网格，并把碰撞体 `solid/bullet/occlude` 全部关闭；
  - 通过 `delayedCalls` 延迟 0.07 秒引爆：`explode(b.x, 0.6, b.z, { radius: 8.5, damage: 190, owner: 'barrel' })`；
  - 引爆时再向 `delayedCalls` 推入 22 秒后执行的 `respawnBarrel(b)`。

`respawnBarrel(b)`：若玩家阵亡或距离油桶小于 3.5m，则 2 秒后重试；否则恢复可见、血量 30 与碰撞体，允许再次引爆。

子弹命中油桶（`kind === 'barrel'` 的碰撞体）每次造成 40 点伤害（见武器文档）。

### 4.3 延迟调用队列

`updateDelayedCalls()` 每帧倒序遍历 `delayedCalls`，执行所有 `gameTime >= t` 的回调并移除；回调异常会被捕获并打印，不影响其他调用。

## 5. 波次系统（`waves.js`）

### 5.1 波次编成（`startWave(n)`）

| 项目 | 规则 |
| --- | --- |
| 总人数 | `count = min(20, 4 + 2n)` |
| 重装兵 `heavy` | `n >= 3` 时 `min(5, floor((n - 1) / 2))` |
| 突击手 `rusher` | `n >= 2` 时 `min(9, floor(n * 0.8) + 1)` |
| 步枪兵 `rifleman` | 其余全部（至少 1） |

- 兵种数组洗牌后作为 `game.spawnQueue`，`game.waveTotal` 记录总数；
- `spawnTimer = 0.6`；
- 玩家存活时手雷 +1；
- 显示波次横幅并播放波次开始音效；
- 把上一波已死亡但尚未移除的尸体 `deathT` 提前到 6.6，促使其尽快清理。

### 5.2 生成与推进（`updateWaves`）

**`active` 状态**：

- 队列非空时：倒计时 `spawnTimer`，当 `alive.length < maxAlive`（`5 + min(4, wave)`）且玩家未阵亡时，从队列取一个兵种，用 `findEnemySpawnPoint()` 选点生成；
  - 生成后令敌人面向玩家；
  - 70% 概率直接进入警戒追击：`alerted = true`、`state = 'chase'`、记录玩家位置并计算路径；
  - 下次生成间隔 `rand(0.7, 1.6)` 秒。
- 队列为空且场上无存活敌人：进入 `cleared` 状态：
  - `waveClearedT = 6.0`；
  - 奖励 `400 + wave × 150` 分；
  - 生命 +45（不超过上限）、手雷 +2（不超过上限）；
  - 每把武器备弹补到至少 75% 上限；
  - 显示清场横幅、播放连杀音效。

**`cleared` 状态**：倒计时 `waveClearedT`，归零后 `startWave(game.wave + 1)`。

**`idle` 状态**：等待 `delayedCalls` 中安排的首波启动。

### 5.3 敌人出生点选择（`findEnemySpawnPoint`）

随机采样 90 个点：

- 必须 `circleFree(x, z, 0.85)` 且与玩家距离 ≥ 22m；
- 评分 = `距离 × 0.6 + 随机(0~12)`；
- 若距离 > 30m 且玩家到该点视线被遮挡，额外 +28（优先在玩家看不到的地方出现）；
- 取评分最高者；找不到时退回 `randomWalkablePoint(player.pos, 26, 60)` 或固定点 `(-60, 60)`。

### 5.4 整局重置（`resetGameState`）

由开始游戏 / 重新开始调用：

- 移除所有敌人、飞出的头盔、手雷；
- 清空 `delayedCalls`；
- 所有油桶恢复满血、可见、碰撞体开启；
- 玩家状态复位（位置选第一个空闲出生点、面向中心、满血、手雷 3、无敌 2 秒、清空连杀与移动状态）；
- `resetWeaponState()` 恢复四把武器弹药并切回 1 号武器；
- `game` 统计清零、`wave` 重置为 1、`waveState = 'idle'`；
- 通过 `delayedCalls` 在 2.4 秒后调用 `startWave(1)`。

## 6. 计分、连杀奖励与炮火支援（`scoring.js`）

### 6.1 击杀计分（`addScoreForKill(enemy, info)`）

每个敌人只结算一次（`enemy.scoreGiven`）：

| 条件 | 加分 | 标签 |
| --- | --- | --- |
| 基础击杀 | `cfg.score`（步枪兵 100 / 突击手 80 / 重装兵 200） | 击杀 xx |
| 爆头 `info.head` | 额外 +50% 基础分 | 爆头击杀 xx |
| 爆炸击杀 `info.explosive` | 额外 +30% 基础分 | 爆炸击杀 xx |

多杀（2.6 秒内连续击杀）：

| 连杀数 | 额外分数 | 标签 |
| --- | --- | --- |
| 2 | +150 | 双杀 |
| 3 | +300 | 三杀 |
| 4 | +500 | 四杀 |
| ≥5 | +500 | 狂暴连杀 |

结算后：累加 `game.score / kills / waveKilled`，显示飘分、击杀播报，多杀时弹出连杀横幅。

### 6.2 连杀里程碑（每条命一次）

| 连杀数 | 奖励 | 额外分 |
| --- | --- | --- |
| 3 | `refillReserveAmmo()`：所有武器备弹补满 | +100 |
| 5 | 生命回满、手雷 +2 | +200 |
| 7 | `callArtillery()` 炮火支援 | +300 |
| 10 | `refillAllAmmo()`：所有武器弹匣与备弹补满 | +500 |

每条命（死亡重生或整局重置）通过 `streak3/5/7/10` 标记重置。

### 6.3 炮火支援（`callArtillery`）

- 对每个存活敌人安排 2 发炮弹：落点分别在敌人周围 ±2m 与 ±3.5m 内随机；
- 场上没有敌人时在玩家周围 ±8~10m 落 2 发；
- 总炮弹数超过 14 发时随机删减；
- 每发炮弹：
  - 落点前 0.95 秒通过 `delayedCalls` 播放哨声；
  - 到期时先从高空（y=26）生成一条向下喷射的加性火焰粒子尾迹，再调用 `explode(x, 0.8, z, { radius: 8.5, damage: 230, owner: 'artillery' })`。
