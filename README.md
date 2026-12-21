# 灰烬镇 · ASHEN TOWN

[![在线试玩](https://img.shields.io/badge/在线试玩-点击进入-orange)](https://blog.chen3feng.top/ashen-town/src/)

> 一个基于 Three.js（WebGL2）的第一人称生存射击游戏，**纯学习项目**。  
> 所有模型、贴图、音效均在运行时由代码程序化生成，不使用任何外部资源文件。

## 项目简介

本项目用于学习 WebGL / Three.js 渲染管线、实时 PBR 材质、粒子特效、程序化内容生成、Web Audio、
寻路与敌人 AI 等游戏开发技术，仅供学习交流使用。

- **技术栈**：原生 ES Module + Three.js 0.170.0（通过 importmap 从 CDN 加载），无需打包构建
- **渲染**：前向渲染 + `EffectComposer` 后期链（GTAO → 武器层 → Bloom → ACES 色调映射 → 自定义调色）
- **世界**：150m × 150m 废弃工业小镇，几何、PBR 纹理、天空、音效全部程序化生成
- **玩法**：波次生存射击，4 把武器、3 种敌人、可引爆油桶、手雷、连杀奖励与炮火支援
- **多语言**：支持简体中文 / English，默认跟随系统语言，可在主菜单或暂停菜单中切换
- **多端操作**：键盘鼠标、手机触屏，以及游戏手柄（基于 Web Gamepad API，连接后自动识别）

## 在线试玩

- **模块化版本（推荐，支持手机触屏）**：<https://blog.chen3feng.top/ashen-town/src/>
- 单文件版本（支持手机触屏，也可直接打开本地文件）：<https://blog.chen3feng.top/ashen-town/>

> 由 GitHub Pages 托管；`https://chen3feng.github.io/ashen-town/` 会跳转到上面的自定义域名地址。
> 推荐使用 Chrome / Edge，需要联网加载 CDN 上的 Three.js。手机 / 平板请横屏打开，
> 会自动显示虚拟摇杆与触屏按钮，默认使用“低”画质（可在菜单中调整），详见下方“触屏操作”。
> 两个版本均支持安装为 PWA 应用，详见下方“安装为应用（PWA）”。

## 安装为应用（PWA）

两个版本都提供了 Web App Manifest 与 Service Worker，可以像原生应用一样安装到桌面或手机主屏幕，
并以独立窗口（横屏）运行：

- **Chrome / Edge（桌面）**：打开在线试玩地址，点击地址栏右侧的“安装”图标；
  或点击主菜单中的“安装应用”按钮（浏览器支持时才会出现）。
- **Android（Chrome / Edge）**：打开在线试玩地址，浏览器会提示“安装应用”或通过菜单“添加到主屏幕 / 安装应用”。
- **iOS（Safari）**：点击分享按钮 → “添加到主屏幕”。

首次联网加载后，Service Worker 会缓存页面、脚本、样式、图标以及 CDN 上的 Three.js 模块，
之后即使离线也能从主屏幕启动游戏（发布新版本时更新 `sw.js` 中的 `VERSION` 即可刷新缓存）。
`file://` 直接打开单文件版时浏览器不启用 Service Worker，但游戏本身仍可正常运行。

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
├── index.html          # 单文件版本（全部代码内联，可直接双击打开游玩，支持键鼠与触屏）
├── manifest.webmanifest # 单文件版本的 PWA 清单
├── sw.js               # Service Worker（离线缓存，同时服务单文件版与模块化版）
├── icons/              # PWA 图标（192 / 512 / maskable / apple-touch-icon）
├── requirements.md     # 最初的需求说明
├── screenshots/        # README 中的游戏截图
├── src/                # 模块化 ES Module 版本（推荐阅读）
│   ├── index.html      # 入口页面
│   ├── manifest.webmanifest # 模块化版本的 PWA 清单
│   ├── styles/         # CSS 样式
│   ├── js/             # 按功能拆分的 JS 模块
│   └── README.md       # 模块化版本说明与目录结构
└── doc/                # 技术文档
    └── README.md       # 文档索引与阅读顺序
```

根目录的 `index.html` 是原始单文件版本；`src/` 是拆分后的模块化版本，两者玩法一致，
均支持键盘鼠标、手机触屏与游戏手柄，**推荐从 `src/` 入手阅读代码**。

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

### 手柄操作（Web Gamepad API）

支持标准映射的游戏手柄（Xbox / PlayStation 等），通过浏览器原生 Web Gamepad API 识别，
连接后自动生效，无需任何设置或驱动；主菜单会自动显示手柄按键说明。单文件版与模块化版均支持。

| 手柄按键 | 功能 |
| --- | --- |
| 左摇杆 | 移动（推到底或按下 L3 自动奔跑） |
| 右摇杆 | 视角（灵敏度跟随“灵敏度”设置） |
| `RT` / `LT` | 射击 / 瞄准（支持模拟扳机） |
| `A`（×） | 跳跃；阵亡时立即重生；主菜单中开始游戏 |
| `B`（○） | 投掷手雷 |
| `X`（□） | 换弹 |
| `Y`（△）/ `RB` / 十字键右 | 下一把武器 |
| `LB` / 十字键左 | 上一把武器 |
| `Start` | 开始游戏 / 暂停 / 继续 |

> 手柄无需指针锁定；同一设备可随时在键鼠、触屏与手柄之间切换使用。

## 文档

详细原理与扩展说明见 [doc/README.md](doc/README.md)，包括架构、渲染、世界与碰撞、
玩法系统、武器与战斗、AI 与敌人、特效/音频/UI 以及扩展与调试指南。

## 说明

- 本项目为个人学习项目，代码与文档中可能存在不足，欢迎交流指正。
- Three.js 版权归其作者所有，遵循 MIT 协议；其通过 CDN 引入，未包含在本仓库中。
