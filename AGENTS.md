# AGENTS.md — 黑海岸终端（Black Shores Terminal）项目开发规范

## 1. 单一工作区强制约定

- 本仓库（本机权威路径：`D:\Codex\2026-12-29\black-shores-terminal-v3.18.0\repo`，远端：`https://github.com/Hyna-hla/black-shores-terminal.git`）为《黑海岸终端》**唯一开发工作区**。
- **所有后续功能开发、问题修复、小游戏更新、桌宠迭代、自动化测试与打包发布，一律集中在本仓库内进行**。
- 需要并行推进多项任务时，请使用 `git checkout -b <branch>` 或 `git worktree`，完成后通过 Git 合并回 `main`；**严禁**再拷贝整份目录或解压旧版源码 ZIP 在外部新建平行工程目录。
- 所有构建发布物（免安装目录、`Setup.exe`、`.sha256`、源码归档包）通过环境变量 `OMNI_WIN_OUTPUT` / `OMNI_INSTALLER_OUTPUT` 输出到仓库外部目录（本机统一为 `D:\Codex\2026-12-29\black-shores-terminal-v3.18.0\outputs`），严禁将临时产物、个人配置或签名密钥提交进 Git。

## 2. 《夜潮酒馆》美术画风基准

- 凡为《夜潮酒馆 · 雨泊港》（独立版 `D:\Codex\2026-12-28\new-chat-2\work\game`、杯中幻夜汇编源 `D:\Codex\2026-12-29\d-codex-2026-12-29-1-2\work` 及本仓库 `assets/atlas/pier/tavern.html`）制作或重绘角色立绘、动画帧、第一人称手部道具及终局 CG，**必须严格参照** `C:\Users\Legion\Doubao\chats\2026-12-29\new-chat-1\絶滅博物館でお茶会を_角色美术素材` 的哥特暗黑童话绘本画风（粗深梅紫可变墨线、简洁平涂二分明暗、浓墨睫毛与绘本头身比），严禁偏离该画风基准。

## 3. 仓库内不可误删的关键依赖

- `apps/android/scenes/*`：Windows 桌面端打包脚本 `tools/lib/stage-atlas.mjs` 会直接跨目录引用此处的 4 张海景底图，不可因仅做 Windows 更新而删除 `apps/android/`。
- `V3.12.0.md`、`V3.15.0.md`、`V3.15.2.md`、`V3.16.0.md`、`V3.16.0-tavern.md`、`V3.17.0.md`、`V3.18.0.md`、`docs/home.md`、`LICENSE`、`NOTICE.md`：`apps/desktop/scripts/build-win.mjs` 打包时直接读取这些文档。
- `assets/desktop/*` 与 `assets/actors/*`：由 `stage-assets.mjs` 与 `stage-companions.mjs` 动态装配使用。
- `tools/character-pipeline/work/*`：43 位 2.5D 团子角色的分层原画，供 `packs-all23.test.mjs` / `packs-batch1a.test.mjs` 与后续立绘精修使用。
- 严禁提交 `*.jks`、`.signing-pass`、`.env`、`node_modules/`、`vendor/`、`release/`、`dist/`。

## 4. 常用开发与构建命令

```powershell
# 安装工作区依赖（及超频战场子模块依赖）
pnpm install --frozen-lockfile
npm --prefix games/overdrive ci --prefer-offline

# 准备桌面资源并运行回归测试（使用 --test-concurrency=1 避免 stage-assets 竞争 vendor/）
node apps/desktop/scripts/stage-assets.mjs
node --test --test-concurrency=1 tests/desktop-app.test.mjs tests/arcade-files.test.mjs tests/tavern.test.mjs tests/phoebe-motion.test.mjs
npm --prefix games/overdrive exec -- node --test test/*.test.mjs

# 构建 Windows 免安装版与 NSIS 安装包（输出至仓库外 outputs 目录）
$env:OMNI_WIN_OUTPUT = 'D:\Codex\2026-12-29\black-shores-terminal-v3.18.0\outputs\BlackShores-Terminal-v3.18.0-Windows'
$env:OMNI_INSTALLER_OUTPUT = 'D:\Codex\2026-12-29\black-shores-terminal-v3.18.0\outputs'
node apps/desktop/scripts/build-win.mjs
node apps/desktop/scripts/build-installer.mjs
```
