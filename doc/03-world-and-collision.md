# 03 · 世界搭建、程序化纹理与碰撞系统

相关文件：[textures/pbr.js](../src/js/textures/pbr.js)、[textures/canvas.js](../src/js/textures/canvas.js)、[materials.js](../src/js/materials.js)、[world/geometry.js](../src/js/world/geometry.js)、[world/collision.js](../src/js/world/collision.js)、[world/helpers.js](../src/js/world/helpers.js)、[world/buildings.js](../src/js/world/buildings.js)、[world/props.js](../src/js/world/props.js)、[world/buildWorld.js](../src/js/world/buildWorld.js)。

整个场景没有任何外部模型或图片资源，全部在加载阶段由代码生成。

## 1. 程序化 PBR 纹理（`buildTextures`）

`TEX` 下共 13 套贴图，每套由 `createPBR(name, size, fn, opts)` 生成：

- `fn(x, y, out)` 按像素写入 `out.r/g/b`（基础色）、`out.rough`（粗糙度）、`out.height`（高度）；
- 颜色写入 `CanvasTexture`（sRGB）；高度图通过差分计算法线得到 `normalMap`；粗糙度写入单独纹理作为 `roughnessMap`；
- 纹理统一 `wrapTex` 平铺、开启各向异性过滤（`maxAniso`）。

| 键名 | 分辨率 | 内容 |
| --- | --- | --- |
| `concrete` | 256 | 混凝土：斑驳底色 + 气孔 + 污渍 |
| `brick` | 256 | 砖墙：错缝砖块与灰缝 |
| `plaster` | 256 | 灰泥墙面：细腻噪点与剥落 |
| `asphalt` | 256 | 沥青路面：颗粒与裂缝 |
| `dirt` | 256 | 泥土地面 |
| `metalRust` | 256 | 锈蚀金属：锈斑 + 金属底色 |
| `metalPaint` | 256 | 喷漆金属：划痕与掉漆 |
| `corrugated` | 256 | 波纹铁皮：竖向波纹高度 |
| `wood` | 256 | 木板：木纹与拼缝 |
| `sandbag` | 128 | 沙袋布纹 |
| `roof` | 256 | 屋顶油毡/瓦面 |
| `fabric` | 128 | 布料纤维 |
| `rubber` | 128 | 橡胶颗粒 |

`pbrMat(tex, opts)` 用这些贴图创建 `MeshStandardMaterial`，并设置 `map / normalMap / roughnessMap`、`color`、`metalness`、`roughness`，把平铺系数写入 `material.userData.tile`。

## 2. 画布贴图（`buildCanvasTextures`）

`CTEX` 下的 2D 贴图：

| 键名 | 用途 |
| --- | --- |
| `glow` | 加性粒子（火焰、火花、光斑）贴图 |
| `smoke` | 烟雾/尘土粒子贴图 |
| `star` | 枪口焰星形贴图 |
| `grass` | 草丛 alphaTest 贴图 |
| `fence` | 铁丝网 alphaTest 贴图 |
| `hole` | 弹孔贴花 |
| `scorch` | 爆炸焦痕贴花 |
| `graffiti` | 涂鸦数组（多张随机文字/图案） |
| `city` | 远景城市剪影（1024×256） |
| `signs` | 商店/酒吧/加油站等招牌文字贴图集合 |
| `hazard` | 黄黑警示斜纹 |
| `shutter` | 卷帘门纹理 |
| `awning` | 条纹遮阳篷 |

## 3. 材质库（`initMaterials`）

`M` 是全局共享的材质表，命名与用途对应：

- 建筑：`concrete / concreteDark / sidewalk / brick / brickDark / plaster / plasterWarm / plasterGrey / roof`；
- 地面：`asphalt / dirt / whiteLine / yellowLine`；
- 金属：`rust / rustDark / metal / metalDark / metalLight / corrugated / corrugatedRust / corrugatedBlue / blackMetal / brass / copper`；
- 其他：`wood / woodDark / sandbag / rubber / fabric`；
- 玻璃：`glass / glassWarm / glassDark`；
- 装饰：`shutter / awning / hazard / ember`；
- 调色板：`M.containers`（8 种集装箱色）、`M.cars`（7 种车漆，含 `burnt`）；
- 玩法相关：`M.explosiveBarrel`（红色油桶）、`M.barrelBand`；
- 透明/alphaTest：`M.grass`、`M.fence`（`userData.noShadow = true`，不投影、不进 AO）；
- 霓虹：`M.neonShop / M.neonBar / M.neonGas` 等自发光材质，基础亮度记录在 `userData.neonBase`。

`buildWorld()` 开头还会补充 `M.puddle`（水洼，低粗糙度高金属度反射天空）、`M.lampGlow`、`M.tailLight`、`M.graffiti`（涂鸦材质数组）。

## 4. 静态几何合批（`geometry.js`）

为了减少 draw call，所有静态场景几何不直接创建 `Mesh`，而是提交给 `StaticBatch`：

### 4.1 添加接口

| 函数 | 说明 |
| --- | --- |
| `beginBatch()` | 新建 `StaticBatch` 赋给模块级 `SB`（`buildWorld` 开头调用） |
| `addBox(mat, x, y, z, w, h, d, opts)` | 立方体，`opts` 支持 `rx/ry/rz` 旋转与 `uv` 缩放 |
| `addCyl(mat, x, y, z, rTop, rBot, h, seg, opts)` | 圆柱/圆台 |
| `addPlane(mat, x, y, z, w, h, opts)` | 平面 |
| `addSphere / addCone / addTorus` | 球 / 圆锥 / 圆环 |
| `mat4(x,y,z,sx,sy,sz,rx,ry,rz)` | 组合变换矩阵，欧拉顺序 `YXZ` |
| `tile(mat)` | 读取材质的平铺系数 `mat.userData.tile ?? 0.3` |

`add*` 默认根据尺寸与材质 `tile` 自动计算 UV 缩放，使贴图按世界尺度平铺；可传 `opts.uv` 覆盖。

### 4.2 合批规则

`SB.add(geom, mat, matrix, uvScale)`：

1. 几何转为非索引，只保留 `position / normal / uv` 三个属性；
2. 应用世界矩阵与 UV 缩放；
3. 按 `材质 uuid + 空间分区` 分桶：用 `matrix` 的平移分量计算 4×4 分区索引（每区 37.5m，地图 150m）；
4. `finalize(scene)`：每个桶用 `mergeGeometries` 合并成一个 `Mesh`，设置 `matrixAutoUpdate = false`，按材质 `userData.noShadow` 决定是否投射/接收阴影，加入场景并返回网格数量。

空间分桶让每个合并网格只覆盖 1/16 地图，保留视锥裁剪能力，避免整个地图变成一个无法裁剪的巨网格。

运行后控制台会输出静态合批网格数与碰撞体数量。

## 5. 建筑与道具生成器

### 5.1 辅助（`helpers.js`）

- `faceBasis(face)`：返回建筑四个面的外法线 `(nx, nz)`、切向 `(tx, tz)` 与旋转角 `ry`（0 朝 +Z，1 朝 -Z，2 朝 +X，3 朝 -X）；
- `wallPos(bx, bz, face, w, d, u, off)`：把墙面局部横向偏移 `u` 换算成世界坐标，用于在墙上贴窗、门、空调、招牌；
- `addRotCollider(cx, cz, w, d, h, mat, ry, opts)`：旋转盒用外接 AABB 近似（`ew = w|cos| + d|sin|`）；
- `local2World(x, z, ry, lx, lz)`：局部坐标转世界坐标。

### 5.2 建筑（`buildings.js`）

- `addBuilding(cfg)`：按 `w/d/h/floors` 生成墙体、楼板、屋顶、窗（`windowTypes` 支持完整玻璃/破损/木板封死等）、门、空调外机、水塔、消防梯；同时注册建筑 AABB 碰撞体；
- `addFactory()`：西北工厂主厂房（大跨度厂房、锯齿/坡屋顶、大门、管道等）；
- `addSmokestack(x, z, rTop, rBot, h)`：烟囱，并把烟口推入 `smokeStacks`；
- `addStorageTank(x, z, r, h)`：圆柱储罐（带爬梯/护栏）；
- `addPipeRack(x1, z1, x2)`：管廊；
- 细部：`addWindowAt / addDoorAt / addACUnit / addWaterTank / addFireEscape`。

### 5.3 道具（`props.js`）

`addContainer / addCar / addBarrier / addSandbagLine / addUtilityPole / addWire / addStreetLamp / addTireStack / addCrate / addPallet / addTrashBin / addRubble / addPuddle / addFenceLine / addGraffiti / addSignPlane / addExplosiveBarrel / addBurningDrum`。

其中：

- 可引爆油桶 `addExplosiveBarrel` 会把对象记录进 `worldState.barrels`，并注册 `kind: 'barrel'` 的碰撞体（`ref` 指向油桶对象），供射线命中与爆炸连锁使用；
- 燃烧油桶 `addBurningDrum` 与燃烧车辆会向 `worldState.fireSpots` 推入火源，后续用于创建点光源与持续火焰粒子；
- 电线材质 `wireMat / wireMat2` 放在 `worldState.js` 中共享。

## 6. 世界布局（`buildWorld`）

地图以原点为中心，`MAP_HALF = 75`，即 150m × 150m。

| 区域 | 位置 | 内容 |
| --- | --- | --- |
| 地面与道路 | 全图 | 泥土地面；东西向主干道（z=0，宽 10.5m）与两条南北支路（x=±40.1，宽 10.5m）；抬高 8cm 的人行道；黄色车道虚线、斑马线、停止线 |
| 围墙 | 四周 | 高 4.8m 混凝土墙 + 墙顶压顶/立柱 + 螺旋铁丝网（`addTorus` 环）+ 纵向铁丝；4 个 `kind: 'wall'` 碰撞体 |
| 西北 · 工厂区 | x<0, z<0 | `addFactory()` 主厂房、附属办公楼、2 座烟囱、3 个储罐、管廊、废料堆、木箱、托盘、围栏与油桶 |
| 东北 · 集装箱堆场 | x>0, z<0 | 围栏（西侧与南侧留出入口）、27 个集装箱按网格堆叠（1~2 层）、轮胎堆、木箱、托盘 |
| 西南 · 居民街区 | x<0, z>0 | 多栋住宅/商铺楼（2~4 层）、卷帘门、遮阳篷、霓虹招牌、酒吧、杂物 |
| 东南 · 加油站废墟 | x>0, z>0 | 加油站立柱与顶棚（含倾斜柱）、3 台油泵、便利店/砖楼/公寓、霓虹招牌、废料、木箱、轮胎、垃圾桶、涂鸦 |
| 十字路口 | 中心 | 废弃车辆（含一辆燃烧车辆）、水泥隔离墩、L 形沙袋工事 |
| 街道设施 | 全图 | 电线杆、悬链线电线（`addWire`）、跨路口电线、路灯（`M.lampGlow` 发光） |
| 环境细节 | 全图 | 水洼、瓦砾、木箱、轮胎、垃圾桶、涂鸦 |
| 危险物 | 全图 | 燃烧油桶（火源）与可引爆红油桶（`barrels`） |

### 6.1 合批后的额外对象

1. `SB.finalize(scene)` 输出所有静态合并网格；
2. **枯草**：650 株十字交叉面片 `InstancedMesh`（`M.grass`，alphaTest），随机分布并避开道路与碰撞体，`frustumCulled = false`，加入 `noAOObjects`；
3. **远景城市剪影**：4 块 270×66 的平面（`CTEX.city`，`MeshBasicMaterial`，`renderOrder = -5`），放在地图外侧 ±118m 处形成天际线，加入 `noAOObjects`；
4. **远处烟柱**：3 个 `far: true` 的 `smokeStacks`，由 `updateEffects` 持续喷出大尺寸慢速烟团；
5. **AO 排除收集**：遍历场景，把 `transparent`、`alphaTest > 0` 或 `userData.noShadow` 的网格加入 `noAOObjects`；
6. **招牌闪烁**：向 `updaters` 注册霓虹灯亮度动画。

## 7. 碰撞系统（`collision.js`）

### 7.1 碰撞体结构

```js
{
  minX, maxX, minZ, maxZ, minY, maxY, // 轴对齐包围盒（AABB）
  mat,                                 // 材质名，用于命中特效（metal/concrete/wood/dirt...）
  solid,                               // 是否阻挡角色移动（默认 true）
  occlude,                             // 是否遮挡视线与 AI 感知（默认 true）
  bullet,                              // 是否阻挡子弹射线（默认 true）
  kind,                                // 语义类型：wall / column / pump / barrel ...
  ref,                                 // 关联对象（例如油桶对象）
}
```

`addCollider(cx, cz, w, d, h, mat, opts)` 以中心 `(cx, cz)` 和宽 `w`、深 `d`、高 `h` 创建，返回碰撞体引用（油桶等动态物体保存它以便销毁/恢复）。

### 7.2 射线与 AABB（slab 法）

`rayAABB(ox, oy, oz, dx, dy, dz, minX, minY, minZ, maxX, maxY, maxZ, maxT)`：

- 对 X/Y/Z 三个轴分别计算进入/离开参数 `t1/t2`，取最大进入值 `tmin` 与最小离开值 `tmax`；
- 若 `tmin > tmax` 或起点在盒内（`axis === -1`）返回 `null`；
- 返回 `{ t, nx, ny, nz }`，法线指向射线来向（`-sign(d)`）。

`rayWorld(ox, oy, oz, dx, dy, dz, maxDist, filter)`：

- 遍历所有 `bullet` 碰撞体，维护最近命中 `best.t` 作为后续 `maxT` 上界；
- 额外检测地面 `y = 0`（当 `dy < 0`，材质 `dirt`，`collider: null`）；
- 返回 `{ t, nx, ny, nz, mat, collider }` 或 `null`。

### 7.3 视线遮挡

`segmentBlocked(ax, ay, az, bx, by, bz)`：把线段归一化为射线，遍历所有 `occlude` 碰撞体，若命中参数在 `(0.0001, len - 0.05)` 内则返回 `true`。用于：

- AI 视觉判定；
- 爆炸伤害遮挡衰减；
- 掩体点选择。

### 7.4 圆与 AABB 碰撞解算

`resolveCircle(pos, radius)`（玩家、敌人使用）：

- 迭代 2 次，跳过 `!solid` 或高度 `maxY < 0.45` 的碰撞体（低矮物体不挡人）；
- 取圆心到 AABB 最近点 `(clamp(x), clamp(z))`，若距离小于半径则沿最近点方向推出；
- 圆心在盒内时比较四条边的穿透深度，沿最小穿透方向推出；
- 最后把坐标限制在地图边界内 `±(MAP_HALF - 2.2)`。

`circleFree(x, z, radius)`：不做推出，只判断该圆是否与任何实体碰撞体相交且在边界内。用于出生点、寻路网格、道具摆放检查。

## 8. 世界动态数据（`worldState.js`）

| 导出 | 内容 |
| --- | --- |
| `fireSpots` | 火源列表：`{x, y, z, scale, intensity, dist, kind, sound, light, acc, smokeAcc, sparkAcc}` |
| `smokeStacks` | 烟囱/烟柱：`{x, y, z, rate, size, far?, kind, acc}` |
| `barrels` | 可引爆油桶：`{x, z, hp, alive, exploded, group, collider}` |
| `wireMat / wireMat2` | 电线材质，供 props 与 buildWorld 共享 |
