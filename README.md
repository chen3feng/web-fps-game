# 灰烬镇 · ASHEN TOWN

[![在线试玩](https://img.shields.io/badge/在线试玩-点击进入-orange)](https://blog.chen3feng.top/web-fps-game/src/)

> 一个基于 Three.js（WebGL2）的第一人称生存射击游戏，**纯学习项目**。  
> 所有模型、贴图、音效均在运行时由代码程序化生成，不使用任何外部资源文件。

## 项目简介

本项目用于学习 WebGL / Three.js 渲染管线、实时 PBR 材质、粒子特效、程序化内容生成、Web Audio、
寻路与敌人 AI 等游戏开发技术，仅供学习交流使用。

- **技术栈**：原生 ES Module + Three.js 0.170.0（通过 importmap 从 CDN 加载），无需打包构建
- **渲染**：前向渲染 + `EffectComposer` 后期链（GTAO → 武器层 → Bloom → ACES 色调映射 → 自定义调色）
- **世界**：150m × 150m 废弃工业小镇，几何、PBR 纹理、天空、音效全部程序化生成
- **玩法**：波次生存射击，4 把武器、3 种敌人、可引爆油桶、手雷、连杀奖励与炮火支援

## 在线试玩

- **模块化版本（推荐，支持手机触屏）**：<https://blog.chen3feng.top/web-fps-game/src/>
- 单文件版本（仅键鼠，桌面端）：<https://blog.chen3feng.top/web-fps-game/>

> 由 GitHub Pages 托管；`https://chen3feng.github.io/web-fps-game/` 会跳转到上面的自定义域名地址。
> 推荐使用 Chrome / Edge，需要联网加载 CDN 上的 Three.js。手机 / 平板请横屏打开模块化版本，
> 会自动显示虚拟摇杆与触屏按钮，默认使用“低”画质（可在菜单中调整），详见下方“触屏操作”。

## 游戏截图

| 主菜单 | 第一人称战斗 |
| --- | --- |
| ![主菜单](screenshots/main-menu.png) | ![战斗画面](screenshots/gameplay.png) |

| 手机触屏操作（横屏） | 爆炸特效 |
| --- | --- |
| ![手机触屏操作](screenshots/mobile.png) | ![爆炸特效](screenshots/explosion.png) |

## 仓库结构

```
.
├── index.html          # 单文件版本（全部代码内联，可直接双击打开游玩，仅键鼠）
├── requirements.md     # 最初的需求说明
├── screenshots/        # README 中的游戏截图
├── src/                # 模块化 ES Module 版本（推荐阅读）
│   ├── index.html      # 入口页面
│   ├── styles/         # CSS 样式
│   ├── js/             # 按功能拆分的 JS 模块
│   └── README.md       # 模块化版本说明与目录结构
└── doc/                # 技术文档
    └── README.md       # 文档索引与阅读顺序
```

根目录的 `index.html` 是原始单文件版本；`src/` 是拆分后的模块化版本，两者玩法一致，
**推荐从 `src/` 入手阅读代码**。触屏操作只在 `src/` 模块化版本中提供。

## 运行

### 单文件版本

直接用 Chrome / Edge 打开根目录的 `index.html` 即可（需要联网加载 CDN 上的 Three.js）。

### 模块化版本

ES Module 不能通过 `file://` 直接打开，需要本地 HTTP 服务器：

```bash
# 方式一：Python
python -m http.server 8080 --directory src

# 方式二：Node
npx serve src
```

然后浏览器访问 <http://localhost:8080/>。

> Three.js 通过 importmap 从 jsDelivr CDN 加载，需要联网。

## 操作说明

| 按键 | 功能 |
| --- | --- |
| `W` `A` `S` `D` | 移动 |
| 鼠标 | 视角 |
| 鼠标左键 | 射击 |
| 鼠标右键 | 瞄准 / 开镜 |
| `Shift` | 奔跑 |
| `空格` | 跳跃 |
| `R` | 换弹 |
| `1`–`4` / 滚轮 | 切换武器 |
| `G` | 投掷手雷 |
| `F` | 全屏 |
| `Esc` | 暂停 |

### 触屏操作（手机 / 平板）

触摸设备会自动启用触屏模式（也可在菜单“游戏设置 → 触屏操作”中切换，或用 `?touch=1` / `?touch=0` 强制开关），
建议横屏游玩；竖屏时会显示旋转提示。

| 触屏操作 | 功能 |
| --- | --- |
| 左下虚拟摇杆 | 移动（推得越远越快，推到底自动奔跑） |
| 在屏幕上滑动 | 转动视角（右侧空白区域均可） |
| 开火 | 按住连续射击；半自动 / 泵动武器点按单发 |
| 瞄准 | 点按切换开镜 / 瞄准 |
| 跳跃 | 跳跃 |
| 换弹 | 换弹（霰弹枪逐发装填） |
| 手雷 | 投掷手雷 |
| 切枪 | 切换到下一把武器 |
| 暂停（屏幕顶部中间） | 暂停 / 继续 |

## 文档

详细原理与扩展说明见 [doc/README.md](doc/README.md)，包括架构、渲染、世界与碰撞、
玩法系统、武器与战斗、AI 与敌人、特效/音频/UI 以及扩展与调试指南。

## 说明

- 本项目为个人学习项目，代码与文档中可能存在不足，欢迎交流指正。
- Three.js 版权归其作者所有，遵循 MIT 协议；其通过 CDN 引入，未包含在本仓库中。
