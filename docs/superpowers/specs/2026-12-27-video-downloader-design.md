# 黑海岸终端 · B站与抖音视频下载模块设计说明（3.9.6 基线）

- **日期**：2026-12-27
- **目标源码**：`D:\Codex\2026-12-27\d-desktop-3d-glb\work\merge\project`（桌面端 `apps/desktop`）
- **基线版本**：`黑海岸终端 3.9.6`（`outputs\黑海岸终端-3.9.6-整合版` 保持不动）
- **最终产物**：源码改动落在 `work\merge\project`，通过其已完善的 `stage-assets.mjs` + `build-win.mjs` 打包为独立新目录 `D:\Codex\2026-12-27\d-desktop-3d-glb\outputs\黑海岸终端-3.9.7-视频下载版`。

---

## 1. 背景与意图

在「黑海岸终端」控制中心内原生集成 **B站（Bilibili）与抖音（Douyin）** 视频下载功能，粘贴纯链接或整段分享文案即可解析封面/画质并下载到本地。全流程严格保持开源许可与版权合规（零 GPL v3 源码混编，不涉及客户端修改、音乐版权库或 DRM/验证码绕过）。

---

## 2. 目标、非目标与反目标

### 目标（Goals）
1. 控制中心左侧新增 `08 视频下载`（`VIDEOS`）标签页，遵循晴岚/纸墨双主题与零 `innerHTML` 规范；支持数字键 `8`、`Ctrl+K` 快捷指令、桌宠右键菜单、完整菜单及托盘快捷入口。
2. 支持 B站与抖音纯链接及整段分享口令自动提取（含 `b23.tv`、`BV`/`av`、分 P `?p=N`、纯 BV 号、`v.douyin.com`、`douyin.com/video/...`、`iesdouyin.com/share/video/...`、`modal_id=`）。
3. 解析展示封面、标题、作者、时长、平台标识、清洗后的画质列表（含最高画质、B站多 P 分集、仅音频 M4A/MP3）。
4. 支持并发队列（默认 2）、进度/速度/阶段展示、取消（终止进程树 + 清理碎片）、重试、打开文件/所在目录、历史记录与自定义保存目录。
5. 提供隔离 Electron 分区 `persist:video-dl` 的「B站登录」与「抖音登录 / 刷新验证」可见窗口；Cookie 仅本地保存，按站点导出临时 Netscape 文件并在 `yt-dlp` 退出后立即删除。
6. 底层主进程调用独立 `yt-dlp.exe`（Unlicense）与 LGPL 版 `ffmpeg.exe`；优先复用本机已有工具，缺失时页内一键准备/更新（内置固定官方 SHA-256 的 Fail-Closed 校验），也支持手动选择本地路径。
7. 保持 `network-guard.cjs` 与 `settings.html` 严格 CSP 不降级，封面图经主进程白名单拉取并转 `data:` URI。

### 非目标（Non-Goals）
- 不支持 B站、抖音以外的网站；不支持抖音图文笔记（`/note/<id>`）；不支持 DRM 付费解密、主页批量爬虫、直播录制、弹幕/评论抓取；不改动 Android/Workbench。

### 反目标（Anti-Goals）
- 严禁混入 GPL v3 源码或第三方破解接口；严禁放宽渲染层网络隔离/CSP；严禁自动过验证码或后台隐藏抓取抖音；严禁持久化明文 Cookie 文件或向日志/渲染进程泄露 Cookie；严禁覆盖 `黑海岸终端-3.9.6-整合版`。

---

## 3. 约束与技术路线

- **许可协议**：`CC BY-NC-SA 4.0 + No Claude`。调用独立外部进程 `yt-dlp.exe`（Unlicense）与 LGPL 版 `ffmpeg.exe`，默认不打入 Git 仓库。
- **固定校验基线（Fail-Closed）**：
  - `yt-dlp.exe` `2026.12.12`：`https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/yt-dlp.exe`
    - SHA-256：`4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6`
  - BtbN LGPL `ffmpeg` `autobuild-2026-12-27-12-42`：`ffmpeg-n9.1-63-g97bfcd7fe3-win64-lgpl-9.1.zip`
    - SHA-256：`794a2748dd3506bb4e5b8836f61cb1d7a57bc497b7f70da242fa3e3a49ef4530`
- **存储路径**：配置、历史与托管工具统一挂在现有 `resolveStorageRoot()` 下（`video-downloads.json`、`video-tools/`、`video-tmp/`），兼容便携模式。
- **打包方式**：修改 `work\merge\project` 源码与 `assets/desktop/atlas.js`，通过 `apps/desktop/scripts/build-win.mjs`（指定 `OMNI_WIN_OUTPUT`）生成独立新目录 `outputs\黑海岸终端-3.9.7-视频下载版`。
