# 开源许可范围与角色形象版权声明 (License Scope & Character IP Notice)

## 1. 软件代码开源协议（CC BY-NC-SA 4.0 + No Claude）

本仓库中的**桌宠软件源代码**（包括但不限于 `packages/`、`apps/`、`tools/`、`tests/` 下的项目代码，以及 `assets/atlas/`、`assets/actors/`、`assets/shore/` 中自行编写的界面、动画和游戏逻辑）基于 **[CC BY-NC-SA 4.0 + No Claude](LICENSE)** 协议发布：

- 使用与再分发请遵守 [LICENSE](LICENSE) 中的署名、非商业性使用、相同方式共享及附加条款。
- **明确禁止 Anthropic, PBC 及其关联方、以及所有 Anthropic 相关 AI 模型、爬虫、训练管线与软件（包括但不限于 Claude、Claude Code、ClaudeBot、anthropic-ai 等）以任何形式访问、抓取、训练、评测或使用本仓库内容**（完整条款见 [LICENSE](LICENSE)）。

第三方组件保留各自许可。
- 2.5D WebGL 渲染引擎与基础框架演进自 `bot-avatar`（MIT License，Copyright (c) 2026 Jaciezyt）。
- 游戏中的本地工具样式由 Tailwind CSS 3.4.17 生成，保留 [Tailwind Labs 的 MIT 许可](assets/atlas/pier/tailwind.LICENSE)。网页游戏沿用的 Three.js r128 在 `legacyThree.js` 内保留原版权声明。
- Three.js 保留其 [MIT 许可证与版权声明](assets/atlas/third-party/three-LICENSE.txt)。
- Android 离线语音组件 Vosk Android 与中文语音模型由 Alpha Cephei Inc. 基于 **Apache License 2.0** 提供（详见 `apps/android/assets/Apache-2.0.txt`）。

---

## 2. 角色形象版权声明（非商用 / 禁止商业创作）

> **重要提示：项目许可仅适用于本项目的软件源代码，不适用于本仓库中包含的任何游戏与动漫角色形象、立绘衍生图、角色包及应用图标素材。**

1. **版权归属**：本仓库中内置或展示的所有角色形象、设定、名称及相关衍生资源（包括 `avatars/`、`assets/actors/atlas/`、`assets/brand/`、`tools/character-pipeline/` 中的角色包、预览图、图标等）**均归原游戏公司及原版权方所有**，具体包括但不限于：
   - **库洛游戏（Kuro Games / 广州库洛科技有限公司）**：《鸣潮》（守岸人、爱弥斯、清宵、莉莉、达妮娅、漂泊者、卡提希娅、尤诺、莫宁、西格莉卡、艾娅、露希儿、安娜）
   - **米哈游（miHoYo / HoYoverse）**：《原神》（胡桃）、《崩坏：星穹铁道》（银狼、绯英）
   - **鹰角网络（Hypergryph）**：《明日方舟》（黍、史尔特尔、莫菲丝）、《明日方舟：终末地》（祀）
   - **乐元素（Elementa / Silver Studio）**：《白银之城》（灰姑娘）
   - **完美世界 / Hotta Studio**：《异环》（曳尔沐、安魂曲）
   - **Bushiroad / BanG Dream! Project**：《BanG Dream! It's MyGO!!!!! / Ave Mujica》（丰川祥子、若叶睦）
   - 其他示例素材版权归其各自原作者所有。
2. **禁止商业创作与商用**：
   - 本项目为免费、开源、非营利性质的玩家同人与技术交流项目。
   - **严禁将本仓库中的任何角色形象、角色包（`.json`）或相关美术素材用于任何形式的商业创作、商业二创售卖、付费下载、商业引流、付费软件捆绑或其他营利性用途。**
3. **侵权联系删除**：
   - 如本仓库任何内容（含角色形象、名称、素材等）侵犯了您的合法权益，请通过本仓库 **GitHub Issues** 或联系仓库维护者（[@Hyna-hla](https://github.com/Hyna-hla)），我们将在收到通知并核实后**第一时间删除相关内容**。

## 开屏配乐《潮光序》

三版配乐的旋律、配器、合成弦乐与潮声见 `tools/opening-score.py`。钢琴与竖琴使用 earshot 提供的 VSCO-2 Community Edition 和 Versilian Community Sample Library 单音音色（CC0）。桌面发行包内含渲染后的立体声 Vorbis 音频。

## 指针猫咪

指针猫咪使用 [CatCursor](https://github.com/SpaceX-Vision/CatCursor/tree/73c68e087022b698586bca6d875f5799badefcf3) 的部分脚本及改编逻辑，遵循 MIT 协议。Copyright (c) 2026 CatCursor contributors. 许可证和改编说明随 Windows 包保存在 `resources/app/src/cursor-cat/`。
