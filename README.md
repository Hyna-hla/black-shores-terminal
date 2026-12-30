<p align="center">
  <img src="assets/brand/app-icon.png" width="128" height="128" alt="黑海岸终端图标（莉莉团子）" />
</p>

<h1 align="center">黑海岸终端 · Black Shores Terminal</h1>

## 3.19.1 指针伙伴 · Windows x64

在「外观与互动 → 指针伙伴」中选择猪群友或猫咪爱弥斯。猪群友会伸蹄按 +1、翻肚和飘魂，猫咪爱弥斯会抱着手柄玩游戏、和小海豹一起吹风扇。两位都支持桌面跟随、预览、三档大小与独立固定动作。详见[操作说明](V3.19.1.md)和[模型重建方法](tools/cursor-pals/README.md)。

## 3.18.0 全分支旗舰整合版 · Windows x64

本版完整整合 2026-12-29 全部分支演进：**效率工具八件套（3.17.0）**、**游戏库与桌宠便签（3.16.0）**、**《夜潮酒馆》哥特绘本 91 图演出 + 杯中幻夜 + 灯下残局 + 三阶亲密度终幕画廊（3.16.0）**、**菲比指针伙伴 吹泡泡 / 躲猫猫 / 手势捧星（3.15.2）** 与 **《超频战场》970 级强化 + 7 模式 + 10 张地图（3.15.0）**。详见 [3.18.0 整合说明](V3.18.0.md)。

> **开发工作区规范**：后续全部开发、修复、测试与发版请统一集中在本唯一 Git 工作区（本机路径 `D:\Codex\2026-12-29\black-shores-terminal-v3.18.0\repo`）内通过 Git 分支推进，切勿再复制整份目录或解压旧版源码包新建平行工程。详见项目根目录 [AGENTS.md](AGENTS.md)。

## 3.10.1 海岸漫游版 · Windows x64

## 常用角色与快捷操作

在全角色库点右上角的星标，可以把角色放进「收藏」。回到陪伴主页，点时间旁的「常用」可收藏当前角色，或直接切换到收藏和最近陪伴的角色。已收藏的角色在列表中只出现一次，最近陪伴最多显示 8 位。收藏和最近陪伴仅保存在本机当前应用资料中，两端独立。

便笺页点各社区旁的「添加」再填写账号，临时收起时会保留本次填写的备注和区服。再次点当前导航项可回到列表顶部。

在左侧点「快速查找」或按 Ctrl + K 搜索功能和角色。角色库里按 Ctrl + F 搜索，Esc 先清空搜索框。设置页标题旁可直达指针伙伴、固定动作、生活联动和主题与场景。

在「外观与互动 → 固定动作」选好伙伴、动作和停留位置。指针伙伴关闭时只在面板预览，点击「启用并固定」才会出现在桌面，选择「恢复跟随」可结束固定。

详见 [使用与接入说明](V3.10.1.md)。

## 3.10.0 生活联动版 · Windows x64

在「外观与互动 → 桌面互动」设置固定动作与打字演出。耄耋保留无耳圆头造型。生活联动提供电脑读数、Home Assistant 只读接入、事件提醒和局域网接力。详见 [使用与接入说明](V3.10.0.md)。

## 3.9.9 伙伴厨房版 · Windows x64

灯塔开场在标题完全显现后停留 2 秒。滑动换人可以预览下一位伙伴。种下的作物能做三道料理，换取专属回信和带有种植效果的回礼。详见 [使用说明](V3.9.9.md)。

Windows 构建会自动打包共享的伙伴动画和菜圃代码。要更新配套的 Android 源码，请在本项目安装依赖后运行 `node tools/sync-companions.mjs <Android 工程目录>`，再按 Android 工程内的说明构建 APK。

## 3.9.8 指针互动版 · Windows x64

娅娅和露希尔会转身跟随、向点击处伸手，在独立的「表演」区跳舞。露希尔的尾巴会随步伐、转弯和停步摆动。操作和兼容性见[本版使用说明](V3.9.8.md)。本目录用于构建 Windows 版，同批 Android 4.0.1 工程单独提供。

可在完成依赖安装后运行 `node --test tests/companion-motion.test.mjs` 检查跟随、点击、互动切换和尾巴动作。

## 3.9.6 本地整合版 · Windows x64

新增《黑冰金花》和《赛博深井弹珠机》，合入双指针伙伴、暖木家园的寻路与住户模型更新。参见[本版使用说明](V3.9.6.md)。下方的发布链接与 Android 构建说明来自原项目，本地整合版没有发布或签名。

### 构建桌面端

使用 Node.js 24 与 pnpm 11。在解压后的源码根目录打开 PowerShell。

~~~powershell
pnpm install --frozen-lockfile
pnpm run pet:exe
~~~

生成文件位于 `apps/desktop/release/黑海岸终端-win32-x64/黑海岸终端.exe`。源码包已包含两款游戏的离线页面，普通桌面构建无需另装游戏依赖。基础工程、控制中心、两套指针伙伴和原有资源一并保留。

### 修改新游戏

源码在 `games/blackice` 和 `games/pachinko`。两个目录各有独立的 npm 依赖锁。保留两个目录上层的 `games/pier.ts`。单独开发时仍可用各自的 `npm run dev`。改动后从根目录执行以下命令。

~~~powershell
foreach ($game in 'blackice', 'pachinko') {
    Push-Location "games/$game"
    npm ci
    npm test
    Pop-Location
}
node games/build.mjs
pnpm run pet:exe
~~~

`games/build.mjs` 合并游戏脚本、图片、字体和样式，更新页面脚本哈希后写入 `assets/atlas/pier/`。`games/port.js` 负责桌面端的加载、暂停、音效、选项及保存。离线页面只从游乐场的沙盒加载。控制中心沿用原有本地存储位置，两款新游戏各用独立键。测试入口为 `pnpm test`。

[下载已发布版本](https://github.com/Hyna-hla/black-shores-terminal/releases/latest) · [3.9.5 使用说明](V3.9.5.md) · [玩法与验证](V3.1.md) · [构建与签名](V3.md)

<p align="center">
  跨游戏 2.5D 灵动桌宠、多社区签到与实时体力便笺整合平台（Windows + Android + Web 工坊）
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/Software%20License-CC%20BY--NC--SA%204.0%20(No%20Anthropic)-7fe3ff.svg" alt="CC BY-NC-SA 4.0 + No Claude" /></a>
  <a href="NOTICE.md"><img src="https://img.shields.io/badge/Character%20IP-All%20Rights%20Reserved%20by%20Original%20Holders-ffb870.svg" alt="Character IP Notice" /></a>
</p>

---

> [!IMPORTANT]
> **版权与非商用声明（请先阅读）**
> - 本项目**桌宠软件源代码**采用 **[CC BY-NC-SA 4.0 + No Claude](LICENSE)** 发布：**禁止所有 Anthropic 相关 AI（Claude / Claude Code / ClaudeBot 等）或软件以任何形式使用本仓库**；
> - 本仓库中涉及的**所有角色形象、名称及衍生头像包均归原游戏公司 / 原版权方所有**，本软件协议**不涵盖**任何第三方角色形象；
> - **严格禁止将本项目的任何角色形象用于商业创作、付费售卖、商业引流或其他营利性用途**；
> - 本项目仅为非商业免费开源玩家工具，**如有侵权，请提交 GitHub Issue 或联系 [@Hyna-hla](https://github.com/Hyna-hla)，核实后第一时间删除**。详见 [NOTICE.md](NOTICE.md)。

---

## v3.9.5

Windows 和 Android 共用 43 位内置桌宠和 3D 睡衣娅娅。新版带来灯塔开场、[暖木家园](docs/home.md)、液体猫咪双玩法、掘壁越狱与尸潮公路。

娅娅走路时双臂前后交替摆动，提膝会带动同侧睡衣。第二段舞里有点步、挥手和收腿，头发和袖口随动作回摆。也可以让她去角落钓鱼。

- Windows 在「外观与互动 → 桌面互动」选择娅娅，开启指针伙伴。
- Android 从主页进入「游乐场」，轻触、拖动或选择钓鱼。打开「悬浮娅娅」可以切换系统悬浮窗角色。

详见[操作与安装](V3.9.5.md)。两端可分别下载，安卓沿用正式签名。

## 群岛游乐场

进入「潮汐群岛」，点右上角的「游乐场」。选好出战角色后，点「动作演练」就能看待机、普攻、技能、大招、战败和胜利六套动作。更换出战角色不会切换桌宠。

- **深潮远征**保留八个部位的装备、强化、培养和通关记录。升级时，同类装备优先保留强化等级高、品质高的一件，其余放回仓库。
- **背包乱斗**共五轮，每局从相同的八件装备开始。摆放和战利品只影响当局，离开或重开即清空，不读取远征养成。
- **沉钟遗港**使用当前桌宠的远征装备，支持横向与纵深移动、三段连击、闪避反击与首领破甲。**双人守潮、弹刃登塔**分别考验组队打断和弹射时机。离线试玩页可直接在浏览器打开，存档与客户端分开。

## ✨ 角色阵容预览

内置 43 位 2.5D 桌宠，支持导入自定义 `.json` 角色包。其中 17 位角色在六层基础上增加独立的呆毛层，可随转头和触碰回弹。

![首批 26 位角色预览](tools/character-pipeline/qa/all-23-showcase.png)

---

## 🧩 核心特性

- **🖥️ Windows 桌面端 (`apps/desktop`)**
  - 原生透明置顶无边框桌宠（去除 Win11 DWM 边线、像素级 Alpha 点击穿透、静止时零空转开销）；
  - 全屏鼠标视线跟随、四边贴靠探头、窗口顶框栖息、双宠同屏贴贴共振、摸头/投喂/专注番茄钟与可选外接 AI 对话；
  - 控制中心统一整合**全角色库**、**实时体力便笺与多社区多账号签到**及**外观与互动设置**；
  - 独立打包脚本自动写入多尺寸 `.ico` 图标，输出便携版 `黑海岸终端.exe`。
- **📱 Android 手机端 (`apps/android`)**
  - 原生主应用 + `SYSTEM_ALERT_WINDOW` 跨应用系统悬浮窗 + Vosk 中文离线语音唤醒；
  - 兼容 Android 8.0 ~ Android 16（4 字节未压缩对齐 + V1/V2/V3 三重签名），桌宠 WebView 严格本地防火墙隔离（HTTP 403 拦截公网），认证与便笺请求运行在独立的 Keystore 加密与域名白名单 L3 桥接层。
- **📋 多社区签到与实时体力便笺 (`packages/community-core`)**
  - 双端共用同一套社区引擎，覆盖米游社（原神 / 崩铁）、库街区（鸣潮）、森空岛（明日方舟 / 终末地）、异环社区与白银之城社区；
  - 支持同社区多账号隔离（凭证仅保存在本机 OS 加密库 `safeStorage` / Android Keystore，脱敏备份递归剔除全部密钥）；
  - 本地时钟推演实时体力回满倒计时（零后台轮询），触发人机验证时立即暂停并交由官方可见窗口人工完成。
- **🎨 Web 预览台与 6 层角色制作工坊 (`apps/workbench`)**
  - 内置全部 43 位角色实时交互预览与 6 层 UGC `.json` 角色包制作导出，支持本地一键热推送至桌面端。

---

## 🏗️ 仓库架构

```text
├── packages/
│   ├── avatar-core/        # 2.5D WebGL 渲染引擎与 <bot-avatar> 组件
│   ├── maker/              # 分层角色包编译与 Rig 预设核心
│   ├── roster/             # 跨游戏统一角色与作品名册（Single Source of Truth）
│   ├── community-core/     # 双端共享的多账号社区签到与实时便笺引擎
│   ├── vue/ & react/       # Vue 3 / React 组件封装
├── apps/
│   ├── desktop/            # Windows Electron 桌宠与控制中心（黑海岸终端.exe）
│   ├── android/            # Android 主应用 + 系统悬浮窗 + 离线语音（黑海岸终端.apk）
│   └── workbench/          # Web 在线预览台与 6 层 UGC 制作工坊
├── avatars/                # 43 位内置角色 AvatarPack v2 成品包
├── assets/actors/          # 游乐场分层角色、动作与分镜
├── assets/atlas/           # 双端共用的群岛、远征与游乐场
├── assets/brand/           # 黑海岸终端（莉莉团子）多端应用图标资产
├── tools/                  # 角色制包流水线、9 宫格视觉 QA、品牌图标生成与资源分发器
└── tests/                  # 自动化单测、E2E 与安全回归测试套件
```

---

## 🚀 快速开始

环境要求：[Node.js >= 20](https://nodejs.org/)、`pnpm`；如需构建 Android APK，需配置 JDK 17+ 与 Android SDK 35 / Build Tools 35.0.0 / NDK。

```bash
# 1. 安装依赖
pnpm install

# 2. 启动桌面端开发模式
pnpm pet

# 3. 打包 Windows 独立便携版（输出至 apps/desktop/release/黑海岸终端-win32-x64/黑海岸终端.exe）
pnpm pet:exe

# 4. 打包签名 Android APK（输出至 apps/android/release/黑海岸终端-v3.9.5.apk）
pnpm pet:apk

# 5. 启动 Web 角色工坊开发服务
pnpm dev

# 6. 运行类型检查与全量自动化测试
pnpm typecheck && pnpm test

# 7. 生成可离线打开的游乐场试玩页
node tools/arcade-preview.mjs
```

---

## ⚖️ 开源协议与版权声明

1. **桌宠软件代码**：本项目软件代码基于 **[CC BY-NC-SA 4.0 + No Claude](LICENSE)** 发布——**禁止所有 Anthropic 相关 AI、爬虫与软件使用本仓库**（保留上游 `bot-avatar` MIT 版权声明；Android 离线语音依赖 Vosk 基于 Apache-2.0 协议）。
2. **角色形象版权归属**：本仓库中涉及的**所有角色形象、美术设定及名称版权均归其原游戏公司 / 原版权方所有**（包括库洛游戏、米哈游、鹰角网络、乐元素、完美世界 / Hotta Studio、Bushiroad / BanG Dream! Project 等，完整清单见 [NOTICE.md](NOTICE.md)）。
3. **禁止商业创作**：**严禁将本项目中的任何角色形象、角色包或衍生素材用于商业创作、付费分发、商业引流或任何营利性用途**。
4. **侵权删除通道**：本项目为纯非商业开源学习与玩家自制工具，**如有侵权请联系删除**（请在本仓库提交 Issue 或联系 [@Hyna-hla](https://github.com/Hyna-hla)）。
