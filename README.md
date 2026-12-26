<p align="center">
  <img src="assets/brand/app-icon.png" width="128" height="128" alt="黑海岸终端图标（莉莉团子）" />
</p>

<h1 align="center">黑海岸终端 · Black Shores Terminal</h1>

[下载已发布版本](https://github.com/Hyna-hla/black-shores-terminal/releases/latest) · [3.9.1 使用说明](V3.9.1.md) · [玩法与验证](V3.1.md) · [构建与签名](V3.md)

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

## v3.9.1 桌宠与移动端

Windows 与 Android 都收录了 43 位桌宠。新增的 17 位修正了转头时额角的遮挡，配有各自的互动短句。安卓点主界面的角色名可以搜索、筛选和定位当前角色，首页底栏和角色库都能开启悬浮窗。Windows 的「桌面互动」里可以启用指针猫咪、耄耋皮肤和按键计数器。

## v3.5.1 桌宠转头

沿用莉莉已修好的脸层，逐一修整其余 25 位角色的双侧脸缘、鬓发和耳根。修补随角色包编译，原始分层图和运行时转头参数保留。可在[角色检查图](tools/character-pipeline/qa)中按角色查看九个角度和三种表情。

## v3.5.0 巡潮行

从「潮汐群岛 → 游乐场 → 巡潮行」进入。每座岛有 7 间相连的小地图，主路通向首领，支路可刷怪采晶。按 M 打开航路图。拖动走位，靠近后武器自动出手。敌我近战起手后都会锁定，白环亮起时按闪身避伤。移动蓄满后松开方向释放回潮。清除守卫、击败首领，逐步解锁六个武器槽。敌人固定刷新并增加通用攻击，潮晶增加生命、回复和移速。武器带火、水、雷、风元素和随机词条，沿用远征的同阶强化。详见[航路、掉落与强化](V3.1.md)。

## v3.2.0 沉钟遗港

从「深潮远征」或「群岛游乐场」进入。遗港使用当前桌宠的装备、强化、套装和培养。选定一个想刷的部位，100 秒内穿过栈道、船坞和沉钟台，击破守港人。失败和中途撤离无消耗。23 名角色使用分段全身动作，另外三名以浮灵形态出战。详情见[操作与掉落](V3.1.md)。

## v3.1.1 新增三位桌宠

在角色库中选择「鸣潮」可找到艾娅、露希儿和安娜。Windows 陪伴主页、悬浮桌宠、Android 和工坊都使用同一份角色名册。三位新角色有独立的桌宠互动，动作演练保留原有 23 套全身动作。切换桌宠不会替换战斗素材。

若叶睦转头时，双耳的轮廓和阴影会随脸一起移动。Windows 陪伴主页也会加载角色的独立呆毛层。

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

# 4. 打包签名 Android APK（输出至 apps/android/release/黑海岸终端-v3.1.1.apk）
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
