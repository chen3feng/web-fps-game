# 07 · 特效、音频与界面交互

相关文件：[fx/particles.js](../src/js/fx/particles.js)、[fx/decals.js](../src/js/fx/decals.js)、[fx/tracers.js](../src/js/fx/tracers.js)、[fx/shells.js](../src/js/fx/shells.js)、[fx/shockRings.js](../src/js/fx/shockRings.js)、[fx/impact.js](../src/js/fx/impact.js)、[fx/explosionFx.js](../src/js/fx/explosionFx.js)、[fx/effects.js](../src/js/fx/effects.js)、[audio/audio.js](../src/js/audio/audio.js)、[ui/hud.js](../src/js/ui/hud.js)、[ui/settings.js](../src/js/ui/settings.js)、[ui/menus.js](../src/js/ui/menus.js)、[ui/input.js](../src/js/ui/input.js)、[ui/touch.js](../src/js/ui/touch.js)、[ui/gamepad.js](../src/js/ui/gamepad.js)。

## 1. 粒子系统（`particles.js`）

### 1.1 实例与容量

- `PS_ADD`：1600 个粒子的加性混合系统（`AdditiveBlending`，贴图 `CTEX.glow`），用于火焰、火花、光斑、尘埃；
- `PS_SMOKE`：1700 个粒子的普通混合系统（`NormalBlending`，贴图 `CTEX.smoke`），用于烟雾、尘土、碎屑、血雾；
- 由 `createParticleSystems()` 创建（`fx/effects.js` 的 `initParticleSystems()` 调用）；
- 全局风 `WIND = { x: 1.5, z: 0.55 }`，粒子可按 `wind` 系数受风影响。

### 1.2 渲染实现

`ParticleSystem` 使用 `InstancedBufferGeometry` + 自定义 `ShaderMaterial`：

- 基础几何是 1×1 平面（`position / uv / index`）；
- 实例属性：
  - `iPos`（vec3 世界位置）；
  - `iColor`（vec4 HDR 颜色 + alpha）；
  - `iSize`（vec2 宽高）；
  - `iRot`（float 旋转角）；
- 顶点着色器从 `viewMatrix` 取相机右/上向量，在视图空间做公告板展开，再应用旋转，保证粒子始终面向相机；
- 片元着色器采样贴图，`a = t.a * vColor.a`，`a < 0.004` 直接丢弃，输出 `vColor.rgb * t.rgb`（允许 > 1 的 HDR 值，配合 Bloom 发光）；
- 网格 `frustumCulled = false`，`renderOrder`：加性 12、普通 11，`depthWrite = false`，`depthTest = true`；
- 加入 `noAOObjects`，不参与 GTAO 计算。

### 1.3 粒子生命周期（`spawn` / `update`）

`spawn(x, y, z, vx, vy, vz, opts)` 从对象池找一个空闲粒子（找不到则覆盖游标位置），支持参数：

| 参数 | 含义 |
| --- | --- |
| `life / delay` | 寿命与延迟出现时间 |
| `size0 / size1` | 起始/结束尺寸（线性插值） |
| `color0 / color1` | 起始/结束 HDR 颜色 |
| `alpha0 / alpha1` | 起始/结束透明度 |
| `rot / rotVel` | 初始旋转与角速度 |
| `gravity / drag / wind` | 重力、空气阻力、风影响系数 |
| `bounce / floor` | 是否落地反弹（反弹系数 0.38）及地面高度 |
| `fadeIn` | 淡入时间 |
| `trail` | `'fire'` 或 `'smoke'`，周期性产生拖尾子粒子 |

`update(dt)` 每帧遍历所有槽位：

- 处理延迟、寿命；物理更新（重力、阻力、风、位移、地面反弹、旋转）；
- 拖尾：把待生成拖尾推入 `_trailQueue`，遍历结束后统一生成到 `PS_ADD`（火焰拖尾）或 `PS_SMOKE`（烟雾拖尾）；
- 按 `t = age / life` 插值颜色/透明度/尺寸并写入实例属性数组，设置 `geo.instanceCount = 活跃数`；
- 标记属性 `needsUpdate`，一次 draw call 渲染全部粒子。

## 2. 其他特效池

| 文件 | 池容量 | 说明 |
| --- | --- | --- |
| `decals.js` | 弹孔 60、焦痕 14 | `PlaneGeometry` + `MeshBasicMaterial`（透明、`depthWrite: false`、`polygonOffset` 防止 z-fighting）。`placeDecal` 按法线把平面贴到命中表面并偏移 0.014m；`spawnBulletHole` 随机旋转并循环复用；`spawnScorch` 生成地面焦痕（尺寸 `radius × 1.75`） |
| `tracers.js` | 22 条 | 单位 `BoxGeometry` 缩放拉长到起点到终点，用 `setFromUnitVectors` 对齐方向；加法混合、HDR 颜色；每帧按 `life/maxLife` 淡出 |
| `shells.js` | 30 个 | 弹壳圆柱体；`ejectShell` 赋予初速度与随机角速度；`updateEffects` 中重力 20、落地反弹 0.36 并播放 `audio.shellClink`，4.5 秒后回收 |
| `shockRings.js` | 8 个 | `RingGeometry` 水平放置，加法混合；扩散缓动 `1 - (1-k)^2.2`，尺寸 `lerp(0.5, maxR, e)`，透明度线性衰减 |

以上对象均加入 `noAOObjects`。

## 3. 命中与爆炸特效

### 3.1 `impact.js`

- `spawnMuzzleFlash(pos, dir, scale)`：敌人枪口的加性光斑（两层，极短寿命），世界空间使用；玩家枪口焰则是武器场景中的平面网格（见武器文档）；
- `spawnMuzzleSmoke(x, y, z, dx, dy, dz)`：2 个枪口烟粒子；
- `spawnImpactEffects(x, y, z, nx, ny, nz, mat, dirX, dirY, dirZ)`：按碰撞体材质分支：
  - `metal`：9 颗反弹火花 + 闪光 + 轻烟 + 弹孔 + `audio.ricochet` 跳弹声；
  - `wood`：7 片木屑 + 烟尘 + 弹孔；
  - `dirt` / `rubber`：尘土粒子（dirt 额外一团尘雾）；
  - 其他（混凝土/砖墙）：6 颗碎屑 + 4 团灰尘 + 小闪光 + 弹孔；
- `spawnBlood(x, y, z, dx, dy, dz, amount)`：血雾团 + 少量带重力的血滴粒子（`PS_SMOKE`）。

### 3.2 `explosionFx.js`（`spawnExplosionFX(x, y, z, radius)`）

按 `R = radius` 组合：

1. 火球核心 1 个大加性粒子 + 24 个向外喷射的火球；
2. 36 颗高速火花（带重力、落地反弹）；
3. 9 块带 `trail: 'fire'` 的燃烧碎片（重力 13、落地反弹）；
4. 18 个沿地面扩散的扬尘环粒子；
5. 26 个黑色烟柱粒子（部分延迟出现，持续数秒，受风影响）；
6. 2 个冲击波环（贴地短促）；
7. `y < 3` 时生成地面焦痕 `spawnScorch(x, z, R·1.75)`；
8. 从 `explosionLights` 池取一盏闪光灯，强度 `120·(R/7)`，0.22 秒内衰减。

### 3.3 每帧特效更新（`updateEffects(dt)`）

`fx/effects.js`：

1. `PS_ADD.update(dt)`、`PS_SMOKE.update(dt)`；
2. 曳光弹：寿命递减、透明度按剩余寿命比例衰减、到期隐藏；
3. 弹壳：重力、位移、落地反弹与音效、旋转、寿命到期回收；
4. 冲击波环：扩散缓动与淡出；
5. **持续火焰**：遍历 `fireSpots`，按 `16 + 8·scale` 的速率发射火焰粒子、按 `4.5 + 2.5·scale` 发射黑烟、按 `2.5 + 1.5·scale` 发射火星；
6. **烟囱 / 远处烟柱**：遍历 `smokeStacks`，按 `1/rate` 的间隔发射烟团（`far` 的烟柱更大更慢，形成远景氛围）；
7. **漂浮尘埃**：围绕相机 ±9m 每秒约 9 个微弱发光的尘埃粒子，随缓慢风漂移。

## 4. 音频系统（`audio.js`）

### 4.1 初始化与节点图

`audio = new AudioSys()`。WebAudio 在浏览器中需要用户手势才能启动，因此 `audio.init()` 在 `startGame / resumeGame / restartGame` 中调用（首次点击「开始游戏」时创建 `AudioContext`；若已挂起则 `resume()`）。

```text
声源 → master Gain(0.82) → DynamicsCompressor(阈值 -14, 膝 22, 比率 8, 起音 3ms, 释放 0.25s) → destination
声源 → send Gain → Convolver(程序化 2.7s 室外混响 IR) → reverbGain(0.34) → master
```

- `_makeIR(dur)` 生成带早期衰减、低通平滑的立体声脉冲响应，营造空旷室外感；
- 预生成 2 秒白噪声缓冲 `noiseBuf`，所有噪声类音效复用它；
- 合成原语：
  - `_noise(t0, dur, peak, type, freq, q, out, rate, attack)`：噪声源 → 双二阶滤波器 → 包络增益；
  - `_tone(t0, dur, peak, type, f0, f1, out, attack)`：振荡器 → 指数频率滑音 → 包络增益；
  - `_spatial(x, y, z, opts)`：`PannerNode`（HRTF、inverse 距离模型、refDistance 4、maxDistance 180、rolloff 1.1），按距离附加低通滤波（`11000 / (1 + dist·0.045)`，限制 420~12000Hz），并连接混响 send；
  - `_direct(gain)`：非空间化的主输出 + 混响 send。

### 4.2 空间化与环境音

- `updateListener(pos, fwd, up)`：每帧在 `updateGameplay` 末尾把监听器同步到相机位置与朝向；
- `_startAmbience()`：
  - 风声：循环白噪声 → 低通 360Hz（由 LFO 调制频率）+ 增益 LFO；
  - 火焰循环声：为 `fireSpots` 中 `sound: true` 的火源各建一个空间化带通噪声源，增益在 `update(dt)` 中按多频正弦产生噼啪起伏；
- `update(dt)`：更新火焰声起伏；`distTimer` 每 7~16 秒随机触发一次远处爆炸声 `_distantExplosion` 或远处交火 `_distantGunfire`（带低通与重混响）。

### 4.3 音效一览

| 方法 | 用途 |
| --- | --- |
| `sfxGun(id, isEnemy, x, y, z)` | 枪声：高频爆裂噪声 + 中频枪体 + 低频冲击 + 机械声，参数来自 `GUN_AUDIO`（ar/smg/shotgun/dmr 各有 `crack/body/bodyFreq/low/lowF/dur/mech/rate`）；玩家枪声直接输出，敌人枪声空间化 |
| `sfxExplosion(x, y, z, size)` | 爆炸：低频冲击 + 长噪声 + 碎片声，空间化 |
| `sfxFootstep(sprint, vol)` / `sfxLand(v)` / `sfxJump()` | 脚步 / 落地 / 跳跃 |
| `sfxReload(stage, id)` | 换弹阶段：`magout / magin / bolt / shell / pump / empty` |
| `shellClink(x, y, z, vol)` | 弹壳落地叮当声（有最小间隔节流） |
| `ricochet(x, y, z)` | 金属跳弹声 |
| `sfxWhiz(pan)` | 子弹从耳边掠过的呼啸声（按左右声道偏移） |
| `sfxHitmarker(kind)` | 命中反馈音（hit/head/kill 音高不同） |
| `sfxHurt()` / `sfxHeartbeat()` | 玩家受伤 / 低血量心跳 |
| `sfxPin()` / `sfxBounce(x,y,z,vol)` | 手雷拔销 / 弹跳 |
| `sfxWhistle(delay, dur)` | 炮弹下落哨声 |
| `sfxStreak()` / `sfxWaveStart()` | 连杀奖励 / 波次开始提示音 |

## 5. HUD（`ui/hud.js`）

### 5.1 元素缓存

`cacheHudEls()` 按 id 把界面元素缓存进 `_hudEls`，包括：`hud, healthNum, healthFill, healthDelay, grenadeTag, weaponTag, weaponName, ammoMag, ammoReserve, ammoType, scoreNum, killsNum, waveNum, fps, objSub, streakInfo, crosshair, hitmarker, damageDirs, reloadHint, grenadeWarn, invulnTag, scopeOverlay, waveBanner, wbMain, wbSub, streakBanner, sbMain, sbSub, scorePopups, killFeed, deathOverlay, dsKills, dsScore, dsWave, respawnTimer, mainMenu, pauseMenu, loading, loadingBar, loadingText`。

### 5.2 每帧刷新（`updateHUD(dt)`）

仅在 `gameState === 'playing'` 且 `_hudEls.hud` 存在时执行：

| 区块 | 逻辑 |
| --- | --- |
| FPS | 每 0.5 秒用帧数/时间计算 `_fpsValue` 并显示 |
| 生命值 | 显示当前血量；血条宽度按比例；< 35 切换 `.low` 样式；延迟条 `healthDelayVal` 缓慢追赶（每秒下降 26） |
| 手雷 | 显示 `手雷 × n`，为 0 时变红 |
| 右上统计 | 得分、击杀、波次 |
| 左上目标 | `active`：存活敌人 = 场上存活 + 生成队列，并显示增援数；`cleared`：区域已肃清；其他：准备迎战 |
| 连杀提示 | 连杀 ≥ 2 且存活时显示下一里程碑还差多少 |
| 准星 | 扩散值由武器腰射/开镜扩散、移动、扩散累积、腾空、冲刺组合而成；映射为 `--gap`（4.5~44px）与 `--len`；阵亡、开镜 > 0.4、切枪、投雷时隐藏 |
| 瞄准镜 | `def.scope` 且 `adsT > 0.5` 时淡入 `#scopeOverlay`（`(adsT-0.5)/0.38`） |
| 命中标记 | `hitmarkerT` 倒计时，透明度与缩放动画 |
| 受伤指示 | 每个指示器把世界方向换算为相对玩家朝向的角度，旋转红色扇形并淡出 |
| 换弹提示 | 换弹中 / 弹匣空 / 低弹药时显示对应文案 |
| 手雷警告 | 最近的敌方激活手雷 < 9.5m 时闪烁显示距离与剩余引信 |
| 无敌提示 | `player.invuln > 0` 时显示剩余秒数 |
| 重生倒计时 | 阵亡时显示 `respawnT` |

### 5.3 事件型 HUD 函数

| 函数 | 说明 |
| --- | --- |
| `updateWeaponHUD()` | 刷新武器名、弹匣数（低弹药 `.low`）、备弹、弹药类型、顶部武器标签、武器槽 `.active` |
| `showHitmarker(kind)` | 显示命中标记并附加 `head` / `kill` 样式，持续 0.26 秒 |
| `addKillFeed(text, head, explosive)` | 向击杀播报追加条目（最多保留 6 条，3.6 秒后淡出移除） |
| `addScorePopup(pts, label, head)` | 屏幕中上部随机位置生成飘分元素，1.25 秒后移除 |
| `showWaveBanner(main, sub)` | 波次横幅，3.4 秒后隐藏 |
| `showStreakBanner(main, sub)` | 连杀/奖励横幅，2.9 秒后隐藏 |
| `addDamageIndicator(srcX, srcZ, amount)` | 添加受伤方向指示器（最多 6 个） |
| `onPlayerDeath()` | 填充死亡统计并显示死亡界面，清空键盘与鼠标按键状态 |
| `hideDeathOverlay()` | 隐藏死亡界面 |
| `resetHudState()` | 重置 `healthDelayVal = 100`、`hitmarkerT = 0`（开始/重开时调用） |

## 6. 设置（`ui/settings.js`）

- `sensitivity`（默认 1.0，`export let`）与 `setSensitivity(v)`；
- `syncSettingsUI()`：
  - 根据 `quality` 高亮所有 `.qbtns .qbtn` 中 `data-q` 匹配的按钮；
  - 把所有 `input[data-role="sens"]` 滑条同步为当前灵敏度；
  - 把所有 `[data-role="sensVal"]` 文本更新为两位小数。

### 多语言（`core/i18n.js`）

- 语言偏好保存在 `localStorage` 的 `ashen_lang`（`'auto' | 'zh' | 'en'`），默认 `'auto'`：
  通过 `navigator.languages` 检测系统语言，`zh*` 使用中文，`en*` 使用英语，其他语言回退英语；
- `initI18n()` 在 `main.js` 初始化最开始调用，绑定 `[data-role="lang"] .qbtn` 语言按钮并调用 `applyI18n()`；
- `applyI18n()` 翻译所有带 `data-i18n`（纯文本）或 `data-i18n-html`（富文本）属性的元素，
  同步 `<html lang>`、`document.title`、apple-touch-icon 标题与语言按钮高亮，并触发 `onLangChange` 回调；
- 动态文案统一通过 `t(key, params)` 获取（支持 `{name}` 占位符），武器名 / 敌人名使用 getter 延迟取词；
- `setLangPref(pref)` 切换语言并立即刷新界面（无需重启）；`onLangChange(fn)` 用于刷新武器 HUD 等动态内容；
- 新增语言：在 `STRINGS` 中加入对应语言表、在 `detectSystemLang()` 中识别语言代码，并在页面语言按钮中增加选项。

## 7. 菜单流程（`ui/menus.js`）

| 函数 | 状态变化与动作 |
| --- | --- |
| `toggleFullscreen()` | 在 `requestFullscreen` / `exitFullscreen` 间切换，忽略 Promise 拒绝 |
| `requestLock()` | 对渲染器 canvas 调用 `requestPointerLock()` |
| `startGame()` | 非 playing/paused 时：`audio.init()`、隐藏死亡/主菜单/暂停菜单、显示 HUD、`setGameState('playing')`、`resetHudState()`、`resetGameState()`、`requestLock()`、`updateWeaponHUD()` |
| `pauseGame()` | 仅 playing 时：`setGameState('paused')`、清空鼠标键盘、显示暂停菜单、`setPointerLocked(false)`、退出指针锁定 |
| `resumeGame()` | 仅 paused 时：`audio.init()`、`setGameState('playing')`、隐藏暂停菜单、`requestLock()` |
| `restartGame()` | paused/playing 时：`audio.init()`、隐藏各菜单、显示 HUD、`setGameState('playing')`、`resetHudState()`、`resetGameState()`、`requestLock()`、`updateWeaponHUD()` |

`setPointerLocked(false)` 立即把状态置为未锁定，避免异步 `pointerlockchange` 回调误触发二次暂停。

## 8. 输入控制（`ui/input.js`）

`initInput()` 绑定：

### 8.1 指针锁定

- `pointerlockchange`：记录 `was = pointerLocked`，更新 `pointerLocked = (document.pointerLockElement === canvas)`；若失去锁定则清空输入，并且「之前是锁定状态且正在游玩」时调用 `pauseGame()`；
- `pointerlockerror`：`setPointerLocked(false)`。

### 8.2 鼠标

- `mousemove`：仅在 `playing`、已锁定、未阵亡时生效；
  - `sens = 0.0022 × sensitivity`；
  - `player.yaw -= movementX × sens`；
  - `player.pitch = clamp(pitch - movementY × sens, -1.45, 1.45)`；
  - `lookDelta` 累加鼠标位移，供武器惯性摆动使用；
- `mousedown`（canvas）：未锁定时先请求锁定；阵亡时点击直接重生；左键 `mouse.left = true`，右键 `mouse.right = true`；
- `mouseup`（window）：释放对应按键；
- `contextmenu`：阻止默认菜单；
- `wheel`：`playing`、未阵亡、未切枪时，按滚动方向循环切换武器。

### 8.3 键盘

- `keydown`：
  - `F11` 放行（浏览器全屏）；
  - `KeyF`：在 playing/paused/menu 切换全屏并阻止默认；
  - `Escape`：playing 时若指针已锁定则退出锁定（由 `pointerlockchange` 触发暂停），否则直接 `pauseGame()`；paused 时 `resumeGame()`；
  - 非 playing 忽略其余按键；
  - 空格与方向键 `preventDefault()`；
  - `keys[e.code] = true`；
  - 阵亡时按空格/回车：`respawnPlayer()` + `requestLock()`；
  - 忽略自动重复 `e.repeat`；
  - `KeyR` 换弹、`KeyG` 投雷、`Digit1~4` 切换武器。
- `keyup`：`keys[e.code] = false`；
- `blur`（窗口失焦）：清空键盘与鼠标状态。

### 8.4 界面按钮

- `btnStart → startGame`、`btnResume → resumeGame`、`btnRestart → restartGame`、`btnFsMenu / btnFsPause → toggleFullscreen`；
- `btnRespawn`：在 playing/paused 时，若处于暂停则切回 playing 并隐藏暂停菜单，然后 `respawnPlayer()` + `requestLock()`；
- `.qbtns .qbtn` 点击 → `setQuality(b.dataset.q)`；
- `input[data-role="sens"]` 输入 → `setSensitivity(clamp(parseFloat(value) || 1, 0.2, 3))` + `syncSettingsUI()`；
- 最后调用一次 `syncSettingsUI()` 初始化界面状态。

### 8.5 手柄（`ui/gamepad.js`）

基于浏览器原生 Web Gamepad API（`navigator.getGamepads()` + `gamepadconnected` / `gamepaddisconnected`），
无需第三方库；`initGamepad()` 在 `initHUD()` 中调用，`updateGamepad(dt)` 由主循环每帧在状态分支前调用：

- **连接检测**：`gamepadconnected` / `gamepaddisconnected` 与每帧轮询共同维护 `padConnected` 状态，
  切换 `body.gamepad-connected` 类以在主菜单显示手柄按键说明；断开时清空 `pad` / `padMove`；
- **摇杆**：`readStick()` 先做径向死区（0.18）再归一化到 0..1；
  - 左摇杆（axes 0/1）→ `padMove.x / y`（y 取反为前进），与键盘、触屏摇杆在 `updatePlayer()` 中叠加；
    推到底或按下 L3（button 10）→ `padMove.sprint = true`；
  - 右摇杆（axes 2/3）→ 直接修改 `player.yaw / player.pitch`（角速度 2.6 / 1.9 rad/s × sensitivity，
    带 `mag^0.7` 精细曲线），并把位移累加进 `lookDelta` 供武器惯性摆动；
- **扳机与按键**：RT（button 7）→ `pad.fire`，LT（button 6）→ `pad.ads`（模拟量阈值 0.35），
  在 `updateWeapons()` 中与 `mouse.left / mouse.right` 取或；A（button 0）→ `pad.jump`，在 `updatePlayer()` 中与空格取或；
- **动作按键**（按下沿触发，`prevPressed` 记录上一帧状态）：B（1）手雷、X（2）换弹、
  Y（3）/ RB（5）/ 十字键右（15）下一把武器、LB（4）/ 十字键左（14）上一把武器；
- **菜单与死亡**：Start（9）在主菜单开始、游戏中暂停、暂停中继续；主菜单按 A 也可开始；
  阵亡时按 A 立即重生；非 `playing` 状态会清空移动 / 开火 / 瞄准 / 跳跃输入；
- 手柄不依赖指针锁定，可与键鼠、触屏同时使用。
