# 灰烬镇 · ASHEN TOWN 技术文档

本目录详细说明 `src/` 模块化版本的运行原理、模块职责、核心算法与扩展方式。
文档面向想读懂代码、调整玩法或继续扩展的读者。

## 文档索引

| 文档 | 内容 |
| --- | --- |
| [01-architecture.md](01-architecture.md) | 工程架构、模块依赖、状态共享约定、初始化流程、主循环 |
| [02-rendering.md](02-rendering.md) | 渲染器、天空与光照、后期处理链、画质档位、缩放 |
| [03-world-and-collision.md](03-world-and-collision.md) | 程序化纹理与材质、静态合批、世界布局、碰撞与射线检测 |
| [04-gameplay-systems.md](04-gameplay-systems.md) | 玩家控制、手雷、爆炸与油桶、波次、计分与连杀奖励 |
| [05-weapons-and-combat.md](05-weapons-and-combat.md) | 武器参数、第一人称视图模型、射击/后坐力/换弹/开镜流程 |
| [06-ai-and-enemies.md](06-ai-and-enemies.md) | 寻路网格、A*、掩体点、敌人模型与状态机 AI |
| [07-fx-audio-ui.md](07-fx-audio-ui.md) | 粒子系统、贴花/曳光/弹壳/冲击波、爆炸特效、WebAudio、HUD、菜单与输入 |
| [08-extension-and-debugging.md](08-extension-and-debugging.md) | 如何新增武器/敌人/道具、调参入口、调试接口与常见坑 |

## 一句话概览

- **技术栈**：原生 ES Module + Three.js 0.170.0（importmap 从 CDN 加载），无需打包构建。
- **入口**：[../src/index.html](../src/index.html) → [../src/js/main.js](../src/js/main.js)。
- **渲染**：WebGL2，前向渲染 + `EffectComposer` 后期链（GTAO → 武器层 → Bloom → ACES → 自定义调色）。
- **世界**：150m × 150m 废弃工业小镇，全部几何、纹理、音效均为运行时程序化生成。
- **玩法**：波次生存射击，4 把武器、3 种敌人、可引爆油桶、连杀奖励与炮火支援。

## 快速开始

```bash
# 在项目根目录执行（不能直接双击 file:// 打开）
python -m http.server 8080 --directory src
# 浏览器访问 http://localhost:8080/
```

## 建议阅读顺序

1. [01-architecture.md](01-architecture.md)：先理解模块如何组织、状态如何共享、一帧发生了什么。
2. [02-rendering.md](02-rendering.md)：画面是怎么一步步合成出来的。
3. [03-world-and-collision.md](03-world-and-collision.md)：地图、建筑、碰撞体从哪来。
4. [04-gameplay-systems.md](04-gameplay-systems.md) 与 [05-weapons-and-combat.md](05-weapons-and-combat.md)：玩法核心。
5. [06-ai-and-enemies.md](06-ai-and-enemies.md)：敌人如何思考与行动。
6. [07-fx-audio-ui.md](07-fx-audio-ui.md)：视听反馈与界面交互。
7. [08-extension-and-debugging.md](08-extension-and-debugging.md)：动手改东西时查阅。
