# B站与抖音视频下载模块 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在黑海岸终端 3.9.6 桌面端控制中心新增原生 `08 视频下载` 模块，支持 B站与抖音视频/音频链接解析、画质与分 P 选择、并发下载队列、隔离窗口登录/访客验证，以及经 SHA-256 校验的 `yt-dlp` + LGPL `ffmpeg` 内核管理，并打包为独立 `黑海岸终端-3.9.7-视频下载版`。

**Architecture:** 沿用控制中心 `07 账号切换` 的纯主进程 CommonJS 模块 + 严格鉴权 IPC + 渲染层零 `innerHTML` 原生 JS/CSS 模式。主进程拆分为链接提取校验（`video-links.cjs`）、外部内核探测与 Fail-Closed 安装（`video-runtime.cjs`）、隔离分区登录与临时 Cookie 导出清理（`video-auth.cjs`）、解析/队列/封面代理/原子持久化（`video-downloader.cjs`）和 IPC 桥接（`video-ipc.cjs`）；渲染层提供 `video-view.js` / `video-view.css` 并接入 `settings.html`、`settings.js`、`settings-preload.cjs`、`main.cjs`、`tide-tray.*` 与 `assets/desktop/atlas.js`。

**Tech Stack:** Electron 35, Node.js (CommonJS `*.cjs` + ESM tests `node:test`), Vanilla JS/CSS (zero `innerHTML`, strict CSP), `yt-dlp.exe` (Unlicense external CLI), `ffmpeg.exe` (LGPL external CLI).

**Spec:** `docs/superpowers/specs/2026-12-27-video-downloader-design.md`

## Global Constraints

- 仓库许可协议为 `CC BY-NC-SA 4.0 + No Claude`：严禁复制任何 GPL v3 项目代码；仅通过子进程调用外部独立 `yt-dlp.exe`（Unlicense）与 LGPL 版 `ffmpeg.exe`。
- 严格限定支持站点为 **B站 (`bilibili`)** 与 **抖音 (`douyin`)** 视频/音频；显式拒绝抖音图文笔记（`/note/<id>`）及其他站点。
- 不放宽 `network-guard.cjs` 对 `session.defaultSession` 的纯本地防火墙，不放宽 `settings.html` 的 CSP（`img-src 'self' data:`）；封面图必须经主进程 HTTPS 白名单拉取并转 `data:` URI（≤ 5 MB）。
- 渲染层严格零 `innerHTML`（全部使用 `document.createElement` / `textContent` / SVG DOM API）。
- IPC 处理器必须校验 `event.sender === settingsWin.webContents && event.senderFrame === settingsWin.webContents.mainFrame`。
- 严禁后台隐藏抓取抖音、严禁自动绕过人机验证、严禁把 Cookie 写入日志或发送至渲染进程；临时 `cookies-*.txt` 必须在 `finally` 及启停时删除。
- 镜像下载采用 Fail-Closed SHA-256 校验：`yt-dlp.exe` `2026.12.12` = `4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6`；BtbN LGPL `ffmpeg-n9.1-63-g97bfcd7fe3-win64-lgpl-9.1.zip` (`autobuild-2026-12-27-12-42`) = `794a2748dd3506bb4e5b8836f61cb1d7a57bc497b7f70da242fa3e3a49ef4530`。
- 最小窗口 `900×650` 下完整可用，左侧 `00`～`08` 九个导航项在 `650px` 高度下不得遮挡底部主宠卡，兼容 `qinglan` 与 `paper` 主题。
- 所有配置、历史、工具目录挂载在 `resolveStorageRoot()` 下（`video-downloads.json`、`video-tools/`、`video-tmp/`）；打包输出到新目录 `outputs\黑海岸终端-3.9.7-视频下载版`，绝不修改 `outputs\黑海岸终端-3.9.6-整合版`。

## Review Focus

1. **短链重定向越界与图文笔记（`b23.tv` / `v.douyin.com` 跳转至 `/note/<id>` 或非 B站/抖音域名）**：短链展开必须二次校验目标主机与路径，跳转到 `/note/<id>` 返回 `UNSUPPORTED_NOTE`，跳转到非目标站点返回 `UNSUPPORTED_SITE`，且限制最大重定向次数防死循环（Task 1 测试固定）。
2. **取消下载与退出应用的进程树清理及 Windows 文件锁**：取消正在下载/合流的任务或 `before-quit` 时，必须按进程树终止子进程并容错清理 `.part`/`.ytdl`/临时 Cookie（忽略 `ENOENT`/`EBUSY` 不崩溃），并重置状态不卡死队列槽位（Task 3、Task 4 测试固定）。
3. **重名文件、非法 Windows 文件名、路径穿越与文件已删处理**：输出目录自动创建，标题清理非法字符，`openFile`/`openFolder` 仅接受历史记录中已知路径且文件不存在时返回友好中文提示而非抛异常（Task 4、Task 5 测试固定）。
4. **缺 `ffmpeg` 时选择需合流的 DASH 画质、异常 `yt-dlp` 进度/元数据**：缺少 `ffmpeg` 且选定分离视频流或 MP3 转换时提前给出带 `install-ffmpeg` 动作的中文错误；空/缺字段 `formats` 与非法进度字符串不产生 `NaN` 或崩溃（Task 4 测试固定）。
5. **损坏的 `video-downloads.json`、重启残留运行态、镜像校验失败不破坏旧内核**：JSON 损坏时降级默认状态并保留 `.corrupt` 备份；重启时残留 `queued`/`downloading`/`merging` 任务自动标记为 `canceled` 可重试；内核下载 SHA-256 不匹配时删除 `.tmp` 且保持原有可用二进制完好（Task 2、Task 4 测试固定）。

---

### File Map

| File | Responsibility |
| :--- | :--- |
| `apps/desktop/src/video-links.cjs` | 纯逻辑：从粘贴文案提取 B站/抖音链接、规范化 URL（含 BV 号、`?p=`、`modal_id`）、拒绝 `/note/` 及非支持站点、短链安全展开与二次校验。 |
| `apps/desktop/src/video-runtime.cjs` | 外部工具探测（自定义 → `<storageRoot>/video-tools` → `vendor/tools` → PATH）、版本读取、Fail-Closed SHA-256 下载/校验/解压安装与在线直连更新。 |
| `apps/desktop/src/video-auth.cjs` | 隔离分区 `persist:video-dl` 窗口管理（B站登录、抖音登录/验证）、按站登录态查询、按站导出临时 Netscape Cookie 文件与必删清理、退出登录。 |
| `apps/desktop/src/video-downloader.cjs` | `yt-dlp` 元数据解析、画质归整、分 P 提取、封面白名单代理、并发下载队列、进度解析、进程树取消、中文错误映射与原子历史持久化。 |
| `apps/desktop/src/video-ipc.cjs` | 主进程 IPC 控制器（`video:invoke` 严格鉴权、`video:change` 节流推送、目录/文件选择弹窗、`before-quit` 清理）。 |
| `apps/desktop/src/video-view.js` | 控制中心 `08 视频下载` 前端交互逻辑（零 `innerHTML`）。 |
| `apps/desktop/src/video-view.css` | `08 视频下载` 晴岚/纸墨双主题与 `900×650` 响应式样式。 |
| `apps/desktop/src/settings.html` | 左侧新增 `08 视频下载` 导航项、新增 `#tab-videos` 区块并引入 `video-view.js`/`video-view.css`。 |
| `apps/desktop/src/settings-preload.cjs` | `settingsAPI` 暴露 `video` 与 `onVideoChange`。 |
| `apps/desktop/src/settings.js` | `ROUTE_ORDER` 与 `ROUTE_META` 注册 `videos`（数字键 `8` 直达）。 |
| `apps/desktop/src/shore-ui.css` | 微调 `#mainNav` 竖向间距，确保 9 项导航在 `650px` 高度下不挤压底部主宠卡。 |
| `apps/desktop/src/main.cjs` | 挂载 `video-ipc.cjs`、`openSettingsWindow` 白名单、桌宠右键/完整菜单与托盘路由加入 `videos`。 |
| `apps/desktop/src/tide-tray.cjs`, `tide-tray.html`, `tide-icons.js` | 托盘快捷面板新增「视频下载」图标入口并加入 action 白名单。 |
| `assets/desktop/atlas.js` | `Ctrl+K` 快捷指令 `NAV_PAGES` 新增 `08 视频下载`。 |
| `tests/video-links.test.mjs`, `tests/video-runtime.test.mjs`, `tests/video-auth.test.mjs`, `tests/video-downloader.test.mjs` | 全链路离线单元测试（不依赖外网，覆盖 Review Focus 全部 5 类边界）。 |

---

### Task 1: B站与抖音链接提取、规范化与短链校验 (`video-links.cjs`)

**Files:**
- Create: `apps/desktop/src/video-links.cjs`
- Test: `tests/video-links.test.mjs`

**Interfaces:**
- Consumes: Node built-ins (`node:url`, optional injected `fetchImpl` for redirect expansion).
- Produces:
  - `extractVideoLink(rawInput: string) -> { ok: true, site: 'bilibili'|'douyin', url: string, originalUrl: string, isShort: boolean, page: number|null } | { ok: false, code: 'EMPTY'|'NO_URL'|'UNSUPPORTED_SITE'|'UNSUPPORTED_NOTE', message: string }`
  - `resolveVideoLink(rawInput: string, options?: { fetchImpl?: typeof fetch, maxHops?: number, timeoutMs?: number }) -> Promise<ExtractResult>`
  - `isAllowedCoverUrl(rawUrl: string) -> boolean`

- [ ] **Step 1: Write failing tests in `tests/video-links.test.mjs`**

Test cases to assert:
- `extractVideoLink` parses B站 standard URL (`https://www.bilibili.com/video/BV1xx411c7mD/?p=3&spm_id_from=333`), keeps `p=3`, strips tracking params, returns `site: 'bilibili'`.
- `extractVideoLink` parses B站 mobile URL (`m.bilibili.com/video/av170001`), bare BV id (`BV1GJ411x7h7`), and share text containing `https://b23.tv/abc123` (`isShort: true`).
- `extractVideoLink` parses Douyin full share copy (`3.58 复制打开抖音，看看【xxx】 https://v.douyin.com/iRNBho6/ 04/12`) -> `site: 'douyin'`, `isShort: true`; parses `https://www.douyin.com/video/7345678901234567890`, `https://www.iesdouyin.com/share/video/7345678901234567890/`, and `https://www.douyin.com/jingxuan?modal_id=7345678901234567890` (normalized to `https://www.douyin.com/video/7345678901234567890`).
- `extractVideoLink` rejects `https://www.douyin.com/note/7345678901234567890` with `code: 'UNSUPPORTED_NOTE'` and message containing `图文笔记`.
- `extractVideoLink` rejects YouTube / NetEase / QQ Music / arbitrary URLs with `code: 'UNSUPPORTED_SITE'` and message containing `仅支持 B站 和 抖音`; rejects empty text (`EMPTY`) and plain text without URL/BV (`NO_URL`).
- `resolveVideoLink` with mocked `fetchImpl` expands `https://v.douyin.com/note1/` redirecting to `https://www.douyin.com/note/123` -> returns `UNSUPPORTED_NOTE`; expands `https://b23.tv/evil` redirecting to `https://example.com/x` -> returns `UNSUPPORTED_SITE`; enforces `maxHops` redirect loop guard; normalizes `https://b23.tv/ok` redirecting to `https://www.bilibili.com/video/BV1xx411c7mD?p=2&share_source=copy` -> returns clean Bilibili URL with `page: 2`.
- `isAllowedCoverUrl` accepts `https://i0.hdslb.com/bfs/archive/x.jpg` and `https://p3-pc-sign.douyinpic.com/a.jpeg`; rejects `http://i0.hdslb.com/...`, `https://evil.example.com/a.jpg`, `file:///etc/passwd`, and `https://hdslb.com.evil.com/x.jpg`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/video-links.test.mjs` (from `D:\Codex\2026-12-27\d-desktop-3d-glb\work\merge\project`)
Expected: FAIL (`Cannot find module '.../video-links.cjs'`)

- [ ] **Step 3: Implement `apps/desktop/src/video-links.cjs`**

Implement `extractVideoLink`, `resolveVideoLink`, and `isAllowedCoverUrl`:
- Regex extract first `https?://...` URL (stripping trailing Chinese/ASCII punctuation like `，。！？）】》"'`), or fallback to standalone `/\b(BV[0-9A-Za-z]{10})\b/`.
- Host allowlists for Bilibili (`www.bilibili.com`, `bilibili.com`, `m.bilibili.com`, `b23.tv`) and Douyin (`www.douyin.com`, `douyin.com`, `v.douyin.com`, `m.douyin.com`, `www.iesdouyin.com`, `iesdouyin.com`).
- For Bilibili `/video/(BV...|av...)`, sanitize URL to `https://www.bilibili.com/video/<id>` plus `?p=<int>` only when `p` is a positive integer (`>= 1`).
- For Douyin `modal_id=<digits>`, normalize to `https://www.douyin.com/video/<digits>`. Explicitly check `/note/` path before video match and return `UNSUPPORTED_NOTE`.
- `resolveVideoLink` follows manual redirects (`redirect: 'manual'`, `maxHops = 5`, `timeoutMs = 10000`, desktop Chrome UA) only for `isShort: true` links, validating each hop is `http:`/`https:`, and re-validates final URL through `extractVideoLink`.
- `isAllowedCoverUrl` requires `https:` protocol and exact/subdomain match against `hdslb.com`, `bilivideo.com`, `douyinpic.com`, `byteimg.com`, `snssdk.com`, `bytedance.com`, `pstatp.com`, `douyincdn.com`, `amemv.com`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/video-links.test.mjs`
Expected: PASS (all tests green)

---

### Task 2: 外部内核探测与 Fail-Closed SHA-256 安装/更新 (`video-runtime.cjs`)

**Files:**
- Create: `apps/desktop/src/video-runtime.cjs`
- Test: `tests/video-runtime.test.mjs`

**Interfaces:**
- Consumes: Node built-ins (`node:fs`, `node:path`, `node:crypto`, `node:child_process`, `node:stream/promises`), optional injected `fetchImpl`, `execFileImpl`, `extractZipImpl`.
- Produces:
  - `PINNED_TOOLS`: `{ ytDlp: { version: '2026.12.12', filename: 'yt-dlp.exe', url: 'https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/yt-dlp.exe', sha256: '4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6' }, ffmpeg: { version: 'autobuild-2026-12-27-12-42 (9.1 LGPL)', filename: 'ffmpeg-n9.1-63-g97bfcd7fe3-win64-lgpl-9.1.zip', url: 'https://github.com/BtbN/FFmpeg-Builds/releases/download/autobuild-2026-12-27-12-42/ffmpeg-n9.1-63-g97bfcd7fe3-win64-lgpl-9.1.zip', sha256: '794a2748dd3506bb4e5b8836f61cb1d7a57bc497b7f70da242fa3e3a49ef4530' } }`
  - `parseSha256Sums(text: string, targetFilename: string) -> string|null`
  - `createVideoRuntime({ storageRoot, vendorDir?, platform?, envPath?, fetchImpl?, execFileImpl?, extractZipImpl? })` returning:
    - `detect(prefs?: { customYtDlpPath?: string, customFfmpegPath?: string }) -> Promise<{ ytDlp: ToolStatus, ffmpeg: ToolStatus, ready: boolean, canMux: boolean }>` where `ToolStatus = { found: boolean, path: string, source: 'custom'|'managed'|'vendor'|'system'|'none', version: string }`
    - `installMissing(options?: { prefs?, proxy?, onProgress?: (p) => void, signal?: AbortSignal }) -> Promise<RuntimeResult>`
    - `updateYtDlp(options?: { prefs?, proxy?, onProgress?: (p) => void, signal?: AbortSignal }) -> Promise<RuntimeResult>`

- [ ] **Step 1: Write failing tests in `tests/video-runtime.test.mjs`**

Test cases to assert:
- Detection priority order: `custom` > `managed` (`<storageRoot>/video-tools`) > `vendor` (`<vendorDir>/tools`) > `system` (PATH lookup), skips non-existent paths, queries version via `execFileImpl`.
- `parseSha256Sums` extracts lowercase 64-hex hash for exact filename `yt-dlp.exe` (ignoring `yt-dlp_x86.exe` or malformed lines).
- `installMissing` skips `ffmpeg` when system `ffmpeg.exe` is already detected, downloads pinned `yt-dlp.exe`, falls back to mirror URL when direct GitHub fails, verifies SHA-256 against `PINNED_TOOLS.ytDlp.sha256`, writes atomically via `.tmp` -> rename.
- **Review Focus #5**: When mirror returns tampered bytes (SHA-256 mismatch), `installMissing` rejects with hash-mismatch error, deletes `.tmp`, and leaves any pre-existing managed `yt-dlp.exe` intact.
- `installMissing` when `ffmpeg` is missing downloads pinned LGPL zip, verifies `PINNED_TOOLS.ffmpeg.sha256`, calls `extractZipImpl` to extract `ffmpeg.exe` (and `ffprobe.exe` if present) into `<storageRoot>/video-tools/`, and removes temp zip.
- `updateYtDlp` fetches official `github.com/yt-dlp/yt-dlp/releases/latest` + official `SHA2-256SUMS` from `github.com` only, verifies downloaded `yt-dlp.exe` against that official sum; when direct `github.com` is unreachable, fails closed with actionable guidance (never trusts a mirror's checksum file).

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/video-runtime.test.mjs`
Expected: FAIL (`Cannot find module '.../video-runtime.cjs'`)

- [ ] **Step 3: Implement `apps/desktop/src/video-runtime.cjs`**

Key implementation details:
- Export `PINNED_TOOLS`, `MIRROR_PREFIXES` (`['', 'https://gh-proxy.com/', 'https://ghfast.top/']`), `parseSha256Sums`, `createVideoRuntime`.
- Use Node `fetch` (or Windows proxy-aware fetch via `electron.net.fetch` when injected by main process, falling back to global `fetch`) streaming to `.tmp` while updating `crypto.createHash('sha256')` and emitting `{ tool, stage, percent, detail }` progress.
- Default `extractZipImpl` on Windows uses `tar.exe -xf <zip> -C <tempDir>` (built into Windows 10/11) with fallback to PowerShell `Expand-Archive`, then searches extracted tree for `bin/ffmpeg.exe` and `bin/ffprobe.exe`, atomically copies into `<storageRoot>/video-tools/`, and deletes temp extract folder + zip in `finally`.
- Validate `customYtDlpPath` / `customFfmpegPath` are existing files (and reject directories).

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/video-runtime.test.mjs`
Expected: PASS

---

### Task 3: 隔离分区登录窗口与临时 Cookie 生命周期 (`video-auth.cjs`)

**Files:**
- Create: `apps/desktop/src/video-auth.cjs`
- Test: `tests/video-auth.test.mjs`

**Interfaces:**
- Consumes: Electron (`session`, `BrowserWindow`, injectable for unit tests), `node:fs`, `node:path`, `node:crypto`.
- Produces:
  - `VIDEO_AUTH_PARTITION = 'persist:video-dl'`
  - `formatNetscapeCookies(cookies: Array<Cookie>, allowedHosts: string[]) -> string`
  - `summarizeSiteAuth(site: 'bilibili'|'douyin', cookies: Array<Cookie>) -> { site, loggedIn: boolean, hasVisitorCookies: boolean, label: string, cookieCount: number }`
  - `createVideoAuth({ storageRoot, getParentWindow, electronUi?, onStatusChange? })` returning:
    - `getStatus() -> Promise<{ bilibili: SiteAuthSummary, douyin: SiteAuthSummary }>`
    - `openWindow(site: 'bilibili'|'douyin', targetUrl?: string) -> Promise<{ ok: boolean, message?: string }>`
    - `clearSite(site: 'bilibili'|'douyin') -> Promise<{ ok: boolean }>`
    - `withTempCookieFile(site: 'bilibili'|'douyin', fn: (cookiePath: string|null) => Promise<T>) -> Promise<T>`
    - `cleanupTempCookies() -> void`
    - `closeWindows() -> void`

- [ ] **Step 1: Write failing tests in `tests/video-auth.test.mjs`**

Test cases to assert:
- `formatNetscapeCookies` outputs valid `# Netscape HTTP Cookie File` header + 7-column tab-separated lines, strictly filters out cookies from other domains (e.g. when exporting `'bilibili'`, drops `.douyin.com` and `.evil.com` cookies), strips CR/LF/tabs from values, and handles session cookies (`expirationDate` missing -> `0`).
- `summarizeSiteAuth('bilibili', cookies)` reports `loggedIn: true` only when non-empty `SESSDATA` exists on `bilibili.com`.
- `summarizeSiteAuth('douyin', cookies)` distinguishes `loggedIn: true` (`sessionid` or `sessionid_ss` present) vs `hasVisitorCookies: true` (`ttwid` or `__ac_signature` present, `label: '已获取访客态'`).
- **Review Focus #2**: `withTempCookieFile('bilibili', fn)` writes a random filename under `<storageRoot>/video-tmp/cookies-*.txt` when cookies exist, passes `null` when none exist, and **always deletes** the file in `finally` even if `fn` throws.
- `cleanupTempCookies()` removes stale `cookies-*.txt` files left under `<storageRoot>/video-tmp/` and ignores missing directory without throwing.
- `clearSite('bilibili')` removes only Bilibili cookies from the injected session and preserves Douyin cookies.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/video-auth.test.mjs`
Expected: FAIL (`Cannot find module '.../video-auth.cjs'`)

- [ ] **Step 3: Implement `apps/desktop/src/video-auth.cjs`**

Key implementation details:
- Strict domain filtering helper (`cookieMatchesSite`): `bilibili` -> `bilibili.com`, `biligame.com`, `hdslb.com`; `douyin` -> `douyin.com`, `iesdouyin.com`.
- `openWindow(site, targetUrl)` validates optional `targetUrl` matches the site's host allowlist (otherwise falls back to `https://passport.bilibili.com/login` for Bilibili or `https://www.douyin.com/` for Douyin), opens a single reusable visible `BrowserWindow` per site using `partition: VIDEO_AUTH_PARTITION`, `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, clean desktop Chrome UA (no `Electron/` token), polls/listens to `did-finish-load` & `cookies.on('changed')` to notify `onStatusChange()` when login/visitor cookies update, and closes cleanly without leaking secrets.
- `withTempCookieFile` creates `<storageRoot>/video-tmp/` if missing, writes `cookies-<randomBytes(8).hex>.txt` with `mode: 0o600`, executes `await fn(filePath)`, and calls `try { fs.rmSync(filePath, { force: true }); } catch {}` in `finally`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/video-auth.test.mjs`
Expected: PASS

---

### Task 4: 核心解析、队列、封面代理与持久化引擎 (`video-downloader.cjs`)

**Files:**
- Create: `apps/desktop/src/video-downloader.cjs`
- Test: `tests/video-downloader.test.mjs`

**Interfaces:**
- Consumes: `video-links.cjs` (`resolveVideoLink`, `isAllowedCoverUrl`), `video-runtime.cjs` (`createVideoRuntime`), `video-auth.cjs` (`createVideoAuth`).
- Produces:
  - `normalizeQualityOptions(info: object, site: 'bilibili'|'douyin') -> Array<{ id: string, label: string, formatSelector: string, mode: 'video'|'audio-m4a'|'audio-mp3', height: number, fps: number, needsFfmpeg: boolean, ext: string, sizeBytes: number|null }>`
  - `parseProgressLine(line: string) -> { percent: number|null, speed: string, eta: string, downloadedBytes: number|null, totalBytes: number|null } | null`
  - `translateYtDlpError(stderr: string, site: 'bilibili'|'douyin') -> { message: string, action: null|'login-bilibili'|'login-douyin'|'install-ffmpeg'|'update-ytdlp'|'install-ytdlp' }`
  - `sanitizeOutputStem(title: string) -> string`
  - `createVideoDownloader({ storageRoot, defaultDownloadDir, runtime, auth, spawnImpl?, fetchImpl?, openExternalPath?, showInFolder?, trashItem?, onChange? })` returning:
    - `getSnapshot() -> Promise<DownloaderSnapshot>`
    - `parse(rawInput: string) -> Promise<{ ok: boolean, item?: ParsedVideo, error?: string, action?: string|null }>`
    - `enqueue({ url, site, title, coverDataUrl?, qualityId, formatSelector, mode, needsFfmpeg, episodeIndex?, episodeTitle?, saveDir? }) -> Promise<{ ok: boolean, taskId?: string, error?: string, action?: string|null }>`
    - `cancel(taskId: string) -> Promise<{ ok: boolean }>`
    - `retry(taskId: string) -> Promise<{ ok: boolean, error?: string, action?: string|null }>`
    - `remove(taskId: string, deleteFile?: boolean) -> Promise<{ ok: boolean, error?: string }>`
    - `clearCompleted() -> Promise<{ ok: boolean }>`
    - `openFile(taskId: string) -> Promise<{ ok: boolean, error?: string }>`
    - `openFolder(taskId?: string) -> Promise<{ ok: boolean, error?: string }>`
    - `updatePrefs(patch: { saveDir?, proxy?, customYtDlpPath?, customFfmpegPath?, defaultQuality? }) -> Promise<{ ok: boolean, snapshot?: DownloaderSnapshot, error?: string }>`
    - `shutdown() -> Promise<void>`

- [ ] **Step 1: Write failing tests in `tests/video-downloader.test.mjs`**

Test cases to assert:
- `normalizeQualityOptions`: given B站 DASH formats (2160p/1080p60/1080p/720p/480p video-only + m4a audio), deduplicates by height/high-fps tier, marks `needsFfmpeg: true`, prepends `最高画质（自动）`, appends `仅音频（M4A 原声）` and `仅音频（MP3）` (`needsFfmpeg: true`); given empty or malformed `formats` (Review Focus #4), safely falls back to `最高画质（自动）` + audio options without throwing.
- `parseProgressLine`: parses `download: 42.5%| 5.20MiB/s|00:12|10485760|24672256|NA` into numeric `percent: 42.5`, `speed: '5.20MiB/s'`, `eta: '00:12'`; returns `null` (never `NaN`) on malformed/partial lines (Review Focus #4).
- `translateYtDlpError`: maps Douyin `Fresh cookies (not necessarily logged in) are needed` -> Chinese guidance + `action: 'login-douyin'`; B站 `Sign in to confirm` / `HTTP Error 412` / `大会员` -> `action: 'login-bilibili'`; missing `ffmpeg` error -> `action: 'install-ffmpeg'`.
- `sanitizeOutputStem`: strips Windows illegal characters `<>:"/\|?*`, control chars, trailing dots/spaces, and caps length cleanly (Review Focus #3).
- Concurrency & lifecycle with mocked `spawnImpl`:
  - Enqueuing 3 tasks runs at most 2 simultaneously, starts the 3rd when one finishes, captures `after_move:filepath` into `task.outputPath`, updates stage to `merging` on `[Merger]`/`[ExtractAudio]` stdout lines, and transitions to `done`.
  - **Review Focus #4**: Enqueuing a task with `needsFfmpeg: true` (DASH video or MP3) when `runtime.detect().ffmpeg.found === false` immediately rejects with `{ ok: false, action: 'install-ffmpeg' }` instead of spawning `yt-dlp`.
  - **Review Focus #2**: Calling `cancel(taskId)` terminates the child process (using `taskkill /PID <pid> /T /F` on win32 or `child.kill()` in mock), deletes matching `.part`/`.ytdl` temp files, releases concurrency slot so queued task #3 starts, and marks task `canceled`.
  - **Review Focus #5**: Corrupt `video-downloads.json` on startup backs up to `.corrupt` and loads clean defaults; tasks persisted as `downloading`/`queued`/`merging` from a prior crash reload as `canceled` (retryable); atomic write uses `.tmp` -> rename.
  - **Review Focus #3**: `openFile(taskId)` / `openFolder(taskId)` rejects unknown task IDs and returns a friendly error if the file was deleted on disk.
  - Cover proxy fetches HTTPS allowlisted image and returns `data:image/jpeg;base64,...`; skips non-allowlisted hosts or responses > 5 MB and returns `''` gracefully.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/video-downloader.test.mjs`
Expected: FAIL (`Cannot find module '.../video-downloader.cjs'`)

- [ ] **Step 3: Implement `apps/desktop/src/video-downloader.cjs`**

Key implementation details:
- Use `MAX_CONCURRENT = 2`, `MAX_HISTORY = 100`, `MAX_EPISODES = 200`, `MAX_COVER_BYTES = 5 * 1024 * 1024`.
- `parse(rawInput)`:
  1. Call `resolveVideoLink(rawInput)`. If `!res.ok`, return error directly.
  2. Check `runtime.detect(prefs)`. If `!ytDlp.found`, return `{ ok: false, error: '尚未准备好下载内核 yt-dlp，请先点击顶部「一键准备内核」。', action: 'install-ytdlp' }`.
  3. Inside `auth.withTempCookieFile(res.site, ...)`, spawn `yt-dlp` with `['--dump-single-json', '--no-warnings', '--encoding', 'utf-8', '--no-call-home', ...cookieArgs, ...proxyArgs, ...(res.site === 'bilibili' ? ['--yes-playlist', '--playlist-end', String(MAX_EPISODES)] : ['--no-playlist']), res.url]`.
     *(Note: for B站 single-video links, `--dump-single-json` returns either a single video object or a playlist object with `entries` when multi-P; when `entries` exists, map episode list `[{ index, title, duration, url }]` and inspect the requested `?p=N` or first entry's `formats`!)*
  4. Fetch cover via main-process `fetchImpl` only if `isAllowedCoverUrl(thumbnail)`, enforcing `content-type` starts with `image/` and size ≤ 5 MB, setting appropriate `Referer` (`https://www.bilibili.com/` for B站 covers since `hdslb.com` checks Referer!).
- `enqueue`: creates `saveDir` with `fs.mkdirSync(dir, { recursive: true })`, checks `ffmpeg` requirement if `needsFfmpeg`, constructs `-f` args + `--merge-output-format mp4` + `--ffmpeg-location` + `--windows-filenames` + `--no-overwrites` + `--newline` + `--progress-template` + `--print after_move:filepath`, pushes to queue, persists atomically, triggers pump.
- `shutdown()`: cancels all active child processes, waits briefly (≤ 1500ms), runs `auth.cleanupTempCookies()`, flushes state.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/video-downloader.test.mjs`
Expected: PASS

---

### Task 5: 主进程 IPC、菜单、托盘与预加载接入 (`video-ipc.cjs`, `main.cjs`, `settings-preload.cjs`, `tide-tray.*`)

**Files:**
- Create: `apps/desktop/src/video-ipc.cjs`
- Modify: `apps/desktop/src/settings-preload.cjs:1-54`
- Modify: `apps/desktop/src/main.cjs:1508-1515, 1602-1606, 1995-2022, 2334-2338, 2799-2815`
- Modify: `apps/desktop/src/tide-tray.cjs:70-75`, `apps/desktop/src/tide-tray.html:32-37`, `apps/desktop/src/tide-icons.js:20-26`
- Test: `tests/video-ipc.test.mjs`

**Interfaces:**
- Consumes: `video-runtime.cjs`, `video-auth.cjs`, `video-downloader.cjs`.
- Produces:
  - `attachVideoDownloader({ windowForSettings, resolveStorageRoot, vendorDir, electronUi? }) -> { shutdown: () => Promise<void> }`
  - Renderer preload API on `window.settingsAPI`:
    - `video: (op: string, payload?: object) => Promise<object>`
    - `onVideoChange: (cb: (snapshot: object) => void) => void`

- [ ] **Step 1: Write failing tests in `tests/video-ipc.test.mjs`**

Test cases to assert:
- Rejects IPC calls whose `sender !== settingsWin.webContents` or `senderFrame !== settingsWin.webContents.mainFrame` with `{ ok: false, error: '不可用' }`.
- Routes valid `op` strings (`status`, `parse`, `download`, `cancel`, `retry`, `remove`, `clearHistory`, `openFile`, `openFolder`, `pickSaveDir`, `updatePrefs`, `runtime.install`, `runtime.update`, `runtime.pick`, `auth.open`, `auth.clear`) and rejects unknown `op`.
- Throttles bursts of `video:change` pushes (≤ 1 push per ~150ms plus trailing flush).
- Static contract assertions on `apps/desktop/src/main.cjs`, `settings-preload.cjs`, `network-guard.cjs`:
  - `main.cjs` wires `video-ipc.cjs`, allows `'videos'` in `openSettingsWindow` and `quickAction`, calls `videoDownloader.shutdown()` on `before-quit`, and preserves `isStrictlyLocalPetUrl` unchanged.
  - `settings-preload.cjs` exposes `video` and `onVideoChange`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/video-ipc.test.mjs`
Expected: FAIL (`Cannot find module '.../video-ipc.cjs'`)

- [ ] **Step 3: Implement `video-ipc.cjs` and wire `main.cjs`, `settings-preload.cjs`, `tide-tray.*`**

Key wiring:
- `video-ipc.cjs`: instantiates `createVideoRuntime`, `createVideoAuth`, `createVideoDownloader` with `storageRoot: resolveStorageRoot()`, `defaultDownloadDir: path.join(app.getPath('downloads'), '黑海岸视频')`, native `dialog.showOpenDialog` for `pickSaveDir` and `runtime.pick`, `shell.openPath` / `shell.showItemInFolder` / `shell.trashItem`, `net.fetch` (Electron proxy-aware fetch) passed into runtime & downloader.
- `main.cjs`:
  - Mount `const videoDownloader = require('./video-ipc.cjs').attachVideoDownloader({ windowForSettings: () => settingsWin, resolveStorageRoot, vendorDir });` right below `accountCenter`.
  - Add `'videos'` to `openSettingsWindow` tab allowlist and `quickAction` allowlist.
  - Add `{ label: '视频下载…', click: () => openSettingsWindow('videos') }` to `petMenu` and `buildMenuTemplate` right after `账号切换…`.
  - In `before-quit`, call `videoDownloader.shutdown()` (best-effort non-blocking cleanup).
- `tide-tray.cjs`, `tide-tray.html`, `tide-icons.js`:
  - Add `'videos'` to `tide-tray.cjs` hide-on-action list.
  - Add a clean `download` SVG glyph in `tide-icons.js` and add a square quick button `<button class="sq" data-op="videos" title="视频下载（B站 / 抖音）" aria-label="视频下载" data-icon="download"></button>` in `tide-tray.html` footer (preserves the 5-column top nav grid cleanly!).

- [ ] **Step 4: Run tests to verify pass**

Run: `node --test tests/video-ipc.test.mjs tests/desktop-app.test.mjs`
Expected: PASS (both new IPC tests and existing desktop-app contract tests pass!)

---

### Task 6: 控制中心 `08 视频下载` 界面、双主题样式与 `Ctrl+K` 接入

**Files:**
- Create: `apps/desktop/src/video-view.js`
- Create: `apps/desktop/src/video-view.css`
- Modify: `apps/desktop/src/settings.html:33-44, 115-146, 955-995`
- Modify: `apps/desktop/src/settings.js:19-33`
- Modify: `apps/desktop/src/shore-ui.css:35-42`
- Modify: `assets/desktop/atlas.js` (`NAV_PAGES` array)
- Test: `tests/video-view.test.mjs`

**Interfaces:**
- Consumes: `window.settingsAPI.video(op, payload)`, `window.settingsAPI.onVideoChange(cb)`, `window.settingsAPI.onPage(cb)` / `data-active="videos"`.
- Produces: Self-contained `#tab-videos` DOM controller following `account-view.js` IIFE pattern with zero `innerHTML`.

- [ ] **Step 1: Write failing static & DOM contract tests in `tests/video-view.test.mjs`**

Test cases to assert:
- `video-view.js` contains zero occurrences of `.innerHTML` or `outerHTML` or `insertAdjacentHTML`.
- `settings.html` preserves exact CSP (`img-src 'self' data:`), includes nav button `data-tab="videos"` (`08` / `VIDEOS` / `视频下载`), includes `<section class="tab" id="tab-videos"`, and loads `video-view.js` & `video-view.css`.
- `settings.js` includes `'videos'` in `ROUTE_ORDER` at index 8 (so digit `8` jumps to `videos`) and `ROUTE_META.videos`.
- `assets/desktop/atlas.js` includes `{id:"videos",num:"08",name:"视频下载",en:"VIDEOS",...}` in `NAV_PAGES`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/video-view.test.mjs`
Expected: FAIL

- [ ] **Step 3: Implement `video-view.js`, `video-view.css`, and wire `settings.html` / `settings.js` / `shore-ui.css` / `assets/desktop/atlas.js`**

UI structure inside `#tab-videos` (matching `account-view.css` Qinglan / Paper tokens):
1. **顶栏 (`.vd-head`)**:
   - 左：`<h2>视频下载</h2>` + 简洁副标（B站 · 抖音）
   - 右：内核状态胶囊（就绪显示版本号；缺内核显示「准备内核」高亮按钮，下载内核时展示实时进度百分比与取消按钮）+ `B站登录` 按钮（带已登录绿点）+ `抖音登录/验证` 按钮（带访客态/登录态状态点）+ `设置` 按钮（打开 `<dialog id="vd-settings">`）。
2. **输入与解析栏 (`.vd-input-bar`)**:
   - `<textarea id="vd-url" rows="2" placeholder="粘贴 B站 / 抖音 视频链接，或整段分享口令（支持 b23.tv、BV号、v.douyin.com）…">`（按 `Enter` 直接解析，`Shift+Enter` 换行）
   - 「粘贴并解析」次按钮 + 「解析链接」主按钮 + 清空按钮。
3. **解析预览 / 报错提示区 (`#vd-preview`)**:
   - 加载中骨架/状态条；
   - 解析成功卡片：左侧 16:9 封面缩略图（`data:` URI 或内置 SVG 占位）+ 右侧站点徽标（B站粉蓝 / 抖音墨青）、标题、作者、时长；下方控件行：画质 `<select>`、若为 B站多 P 则显示分 P `<select>`、保存目录快捷显示（点击可切换）、主按钮「开始下载」。
   - 解析报错卡片：清晰中文原因 + 对应一键修复按钮（如「去登录 B站」「打开抖音窗口刷新验证」「一键准备内核」「更新 yt-dlp」）。
4. **下载队列与历史区 (`#vd-queue`)**:
   - 标题行：进行中数量 + 「打开下载目录」+ 「清空已完成」；
   - 每条任务行：站点徽标 + 标题 + 画质/分 P 标签 + 状态文案 + 进度条（百分比 / 速度 / 阶段）+ 右侧操作（进行中：`取消`；失败/已取消：`重试` / `移除`；已完成：`播放` / `打开目录` / `移除`）。
5. **设置弹窗 (`<dialog id="vd-settings">`)**:
   - 默认保存目录 + 「选择文件夹」；
   - 代理地址输入框（留空自动跟随系统代理）；
   - 内核管理区：展示 `yt-dlp` 与 `ffmpeg` 当前来源/路径/版本，支持「更新 yt-dlp」「手动指定路径」「重置为自动探测」；
   - 登录管理区：展示 B站 / 抖音当前状态，支持「重新登录/验证」与「清除该站 Cookie」。
6. **左侧栏高度适配 (`shore-ui.css`)**：
   - 将 `.app aside.rail nav#mainNav` 间距微调为 `gap: clamp(2px, .65vh, 7px) !important`（并在 `max-height: 700px` 下略微收紧 `.nav-item` 高度至 `35px`），确保 9 个导航项在 `900×650` 窗口下与底部主宠卡之间留白充裕、无溢出。

- [ ] **Step 4: Run all tests**

Run: `node --test tests/video-links.test.mjs tests/video-runtime.test.mjs tests/video-auth.test.mjs tests/video-downloader.test.mjs tests/video-ipc.test.mjs tests/video-view.test.mjs tests/desktop-app.test.mjs`
Expected: PASS (all unit + contract tests green)

---

### Task 7: 全量测试、真机 Electron 端到端验证与独立 3.9.7 整合版打包

**Files:**
- Modify: `apps/desktop/package.json` (version `3.9.6` -> `3.9.7`)
- Modify: `V3.9.6.md` -> Create `V3.9.7.md` & update `apps/desktop/scripts/build-win.mjs:57` to bundle `V3.9.7.md` as `使用与验证.md`
- Output: `D:\Codex\2026-12-27\d-desktop-3d-glb\outputs\黑海岸终端-3.9.7-视频下载版\`

**Interfaces:**
- Consumes: All modules from Tasks 1–6 and existing `pnpm --filter workbench build && pnpm --filter desktop build:exe` pipeline.
- Produces: Verified standalone Windows package at `D:\Codex\2026-12-27\d-desktop-3d-glb\outputs\黑海岸终端-3.9.7-视频下载版\黑海岸终端.exe` (leaving `outputs\黑海岸终端-3.9.6-整合版` completely untouched).

- [ ] **Step 1: Run full repository test suite**

Run: `pnpm test` (in `D:\Codex\2026-12-27\d-desktop-3d-glb\work\merge\project`)
Expected: All tests pass without regressions.

- [ ] **Step 2: Build standalone Windows package into `outputs\黑海岸终端-3.9.7-视频下载版`**

Run:
```powershell
$env:OMNI_WIN_OUTPUT = 'D:\Codex\2026-12-27\d-desktop-3d-glb\work\merge\release-397'
pnpm --filter workbench build
pnpm --filter desktop build:exe
```
Then move/copy `release-397\黑海岸终端-win32-x64` to `D:\Codex\2026-12-27\d-desktop-3d-glb\outputs\黑海岸终端-3.9.7-视频下载版` (verifying `outputs\黑海岸终端-3.9.6-整合版` untouched).

- [ ] **Step 3: Live Electron E2E & visual verification**

Using an isolated temporary userData/portable verification check against the newly built `黑海岸终端-3.9.7-视频下载版\黑海岸终端.exe`:
1. Verify Control Center opens cleanly on `08 视频下载` at `1120×760` and `900×650` (both `qinglan` and `paper` themes), checking zero console errors, zero horizontal overflow, and all 9 left-rail nav items visible without clipping bottom pet card.
2. Verify `Ctrl+K` finds and jumps to `08 视频下载`, and digit key `8` opens `08 视频下载`.
3. Verify kernel detection detects local `ffmpeg.exe` and one-click installs SHA-256 verified `yt-dlp.exe` into test storage root.
4. Verify parsing & downloading a real public Bilibili video (`b23.tv` / `BV...`) completes DASH muxing into a valid playable `.mp4` (verified via `ffprobe` / non-zero streams), and verify a real Douyin share text extracts/resolves cleanly (and if Douyin triggers visitor cookie check, surfaces the exact `login-douyin` CTA cleanly).
5. Clean up any temporary test profile/downloaded test files before finalizing delivery (no personal/test data left in the packaged folder!).
