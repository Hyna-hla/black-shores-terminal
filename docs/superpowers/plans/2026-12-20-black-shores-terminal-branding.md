# 「黑海岸终端」命名与莉莉团子多端图标实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 `omni-bot-pet` 全端对外品牌统一为 **「黑海岸终端」**，以引擎正面渲染的 1024px **莉莉团子 (`wuwa/lily`)** 作为母版生成并入仓多端图标资产，自动嵌入 Windows `.exe` 多尺寸 `.ico` 图标，并完成 Windows、Android、Web 三端重打包与测试验签。

**Architecture:** 新增一个确定性品牌图标生成工具 `tools/lib/build-brand-icons.mjs`（借助现有 `tools/lib/chrome-cdp.mjs` 与 `@omni-bot-pet/avatar-core` 渲染带 Gen-2 星芒紫瞳的 1024px 莉莉团子，再经原生 Canvas/PNG+ICO 编码产出透明无框桌面图标与黑海岸深海渐变圆角 Android/工坊图标），将成品静态资产入仓至 `assets/brand/`；桌面端 `stage-assets.mjs` 和 Android `build-apk.mjs` 改为复制入仓资产而非算法画占位星芒；`build-win.mjs` 新增零外部依赖 Win32 `kernel32.dll` PE 图标资源写入步骤（`apps/desktop/scripts/embed-win-icon.ps1`）自动写入 `黑海岸终端.exe`。

**Tech Stack:** Node.js >= 20 (ESM), Headless Chrome CDP (`tools/lib/chrome-cdp.mjs`), `@omni-bot-pet/avatar-core`, PowerShell 5.1 + Win32 `kernel32.dll` (`BeginUpdateResourceW`/`UpdateResourceW`/`EndUpdateResourceW`), Electron 35, Android SDK 35 / AAPT2 / `apksigner`.

**Spec:** [2026-12-20-black-shores-terminal-branding-design.md](../specs/2026-12-20-black-shores-terminal-branding-design.md)

## Global Constraints
- 对外中文主品牌名统一为 `黑海岸终端`。
- 内部包名与兼容路径严禁破坏：保持 `com.omnibotpet.app`、`runtimePkg.name = 'omni-bot-pet'`、`omni-pet-settings.json`、便携 `./data/`、monorepo 包名 `@omni-bot-pet/*` 与 `127.0.0.1:18765` 桥接协议兼容。
- 图标母版必须来自仓库内 `avatars/wuwa/lily.json` 经 `@omni-bot-pet/avatar-core` 渲染的真实莉莉团子（不走 AI 重绘）。
- Windows `.exe` 图标写入必须固化进 `apps/desktop/scripts/build-win.mjs`，确保后续每次 `pnpm pet:exe` 自动生效。
- 桌宠渲染窗口网络隔离与 Android APK 4 字节未压缩对齐 + V1/V2/V3 签名规则不可破坏。

## Review Focus
- **Windows 任务栏/桌面缩略可读性**：莉莉团子白百合花冠在浅色主题下、黑蕾丝头纱在深色主题下都不能糊边；需要紧致裁切（占画布 ~93%）+ 轻柔双层轮廓处理，并在 `.ico` 中提供 16/24/32/48/64/128/256 全尺寸帧。
- **PE 图标替换完整性**：`electron.exe` 原有 `RT_ICON` (#1~#4) 与 `RT_GROUP_ICON` (#1) 必须全部先清后写，避免旧 Electron 图标残留；完成后需用 Windows `Icon.ExtractAssociatedIcon` 实抽验图。
- **Electron `userData` 路径兼容性**：重命名 `.exe` 为 `黑海岸终端.exe` 且 `productName` 改为 `黑海岸终端` 时，必须确保 `runtimePkg.name` 维持 `omni-bot-pet`，避免老用户配置目录漂移。
- **Android 启动器裁切与白底吞边**：Android 桌面图标由系统裁为圆角/圆形，必须为莉莉团子配足安全内边距的黑海岸深海黑曜渐变圆角背景，保证 `mipmap-hdpi/xhdpi/xxhdpi/xxxhdpi` 全部 4 字节未压缩对齐。
- **Windows 路径中文编码安全**：PowerShell / Node 调用传参涉及 `黑海岸终端.exe` 时需使用 UTF-8 / 环境变量或安全参数传递，防止 GBK 代码页乱码导致文件找不到。

---

### Task 1: 构建莉莉团子多端品牌图标资产 (`assets/brand/`)

**Files:**
- Create: `tools/lib/build-brand-icons.mjs`
- Create: `assets/brand/lily-transparent-1024.png`
- Create: `assets/brand/app-icon.png` (256×256 透明紧致莉莉团子)
- Create: `assets/brand/tray-icon.png` (64×64 透明紧致莉莉团子)
- Create: `assets/brand/app-icon.ico` (16/24/32/48/64/128/256 多帧 Windows ICO)
- Create: `assets/brand/android-badge-512.png` (512×512 黑海岸深海黑曜渐变底 + 莉莉团子)
- Create: `assets/brand/android-hdpi.png` (72×72), `android-xhdpi.png` (96×96), `android-xxhdpi.png` (144×144), `android-xxxhdpi.png` (192×192)
- Create: `assets/brand/favicon.png` (64×64)
- Test: `tests/brand-icons.test.mjs`

**Interfaces:**
- Consumes: `avatars/wuwa/lily.json`, `packages/avatar-core/src/bot-avatar.js`, `tools/lib/chrome-cdp.mjs` (`withHeadlessPage`)
- Produces: `encodeIco(pngFrames)` exported from `tools/lib/build-brand-icons.mjs`, plus checked-in binary icon assets under `assets/brand/`.

- [ ] **Step 1: 编写失败测试 `tests/brand-icons.test.mjs`**
  校验 `assets/brand/` 下所有必需 PNG 存在且尺寸/PNG 魔数正确、`app-icon.ico` 解析出 `16, 24, 32, 48, 64, 128, 256` 全部 7 个有效帧且每帧都是合法 PNG/BMP 负载、透明桌面图标四角 alpha 为 0、Android 徽章图标具有非透明黑海岸深色底。
- [ ] **Step 2: 运行 `node --test tests/brand-icons.test.mjs` 确认失败**
- [ ] **Step 3: 实现 `tools/lib/build-brand-icons.mjs` 并运行生成全套图标**
  - 用 `withHeadlessPage` 加载临时渲染页，调用 `BotAvatar.define('lily', pack)` 在 1024×1024 离屏透明画布上渲染 0° 正面带 Gen-2 星芒瞳的莉莉团子；
  - 扫描非透明像素边界框，按 93% 占空比紧致居中裁切至透明正方形，加极轻柔外轮廓投影保障明暗背景辨识度；
  - 用高质量多级下采样生成 256/128/64/48/32/24/16 透明帧并封装为标准 Windows `.ico`（PNG-in-ICO 格式，Windows Vista~11 原生支持全 Alpha 抗锯齿）；
  - 用黑海岸深海黑曜渐变 + 淡紫青星辉底板合成 Android 512/192/144/96/72 图标与 Web `favicon.png`。
- [ ] **Step 4: 用 `read_file` 肉眼视觉检查 `app-icon.png`、`tray-icon.png`、`android-badge-512.png`，如有构图/对比度瑕疵立即精调**
- [ ] **Step 5: 运行 `node --test tests/brand-icons.test.mjs` 验证全部通过**

---

### Task 2: Windows 桌面端改名、接入莉莉图标与 `.exe` PE 图标自动写入

**Files:**
- Create: `apps/desktop/scripts/embed-win-icon.ps1`
- Modify: `apps/desktop/scripts/stage-assets.mjs`
- Modify: `apps/desktop/scripts/build-win.mjs`
- Modify: `apps/desktop/src/main.cjs`
- Modify: `apps/desktop/src/community-bridge.cjs`
- Modify: `apps/desktop/src/settings.html`
- Modify: `apps/desktop/src/index.html`
- Modify: `apps/desktop/src/renderer.js`
- Modify: `apps/desktop/package.json`
- Test: `tests/desktop-app.test.mjs`

**Interfaces:**
- Consumes: `assets/brand/app-icon.png`, `assets/brand/tray-icon.png`, `assets/brand/app-icon.ico`
- Produces: `apps/desktop/vendor/{app-icon.png,tray-icon.png,app-icon.ico}`, `apps/desktop/release/黑海岸终端-win32-x64/黑海岸终端.exe`（内嵌多尺寸莉莉 `.ico`）。

- [ ] **Step 1: 在 `tests/desktop-app.test.mjs` 中补充/更新「黑海岸终端」品牌名、莉莉图标分发及 `embed-win-icon.ps1` 断言**
- [ ] **Step 2: 运行 `node --test tests/desktop-app.test.mjs` 确认新增断言失败**
- [ ] **Step 3: 编写 `apps/desktop/scripts/embed-win-icon.ps1`**
  通过环境变量 `EMBED_EXE_PATH`、`EMBED_ICO_PATH`（彻底规避 PowerShell CLI 中文路径编码问题）接收路径，使用 `kernel32.dll` 枚举并清除旧 `RT_ICON`/`RT_GROUP_ICON`，将 `.ico` 全部帧写入 `RT_ICON` `#1..#N` 与 `RT_GROUP_ICON` `#1` (Lang `1033`)。
- [ ] **Step 4: 更新 `stage-assets.mjs` 与 `build-win.mjs`**
  - `stage-assets.mjs` 改为从 `assets/brand/` 复制 `app-icon.png`、`tray-icon.png`、`app-icon.ico` 到 `vendor/`；
  - `build-win.mjs` 将输出目录改为 `release/黑海岸终端-win32-x64`，可执行文件改为 `黑海岸终端.exe`，`runtimePkg.name` 保持 `'omni-bot-pet'`、`productName` 改为 `'黑海岸终端'`，并在重命名后调用 `embed-win-icon.ps1` 嵌入图标。
- [ ] **Step 5: 更新桌面端全部展示标题与侧边栏品牌图标**
  - `main.cjs`、`community-bridge.cjs`、`settings.html`（`.brand-star` 换为 `<img src="../vendor/app-icon.png">` + `<h1>黑海岸终端</h1>`）、`index.html`、`renderer.js`、`package.json`。
- [ ] **Step 6: 运行 `node --test tests/desktop-app.test.mjs` 验证通过**

---

### Task 3: Android 端与 Web 工坊同步「黑海岸终端」品牌与莉莉图标

**Files:**
- Modify: `apps/android/AndroidManifest.xml`
- Modify: `apps/android/java/com/omnibotpet/app/FloatingPetService.java`
- Modify: `apps/android/assets/index.html`
- Modify: `apps/android/assets/overlay.html`
- Modify: `apps/android/scripts/build-apk.mjs`
- Modify: `apps/android/package.json`
- Create: `apps/workbench/public/favicon.png`
- Modify: `apps/workbench/index.html`
- Modify: `apps/workbench/src/i18n/zh.ts`
- Modify: `apps/workbench/src/i18n/en.ts`
- Modify: `apps/workbench/src/composables/maker.ts`
- Modify: `apps/workbench/package.json`
- Test: `tests/android-build.test.mjs`

**Interfaces:**
- Consumes: `assets/brand/android-{hdpi,xhdpi,xxhdpi,xxxhdpi}.png`, `assets/brand/favicon.png`
- Produces: `apps/android/release/黑海岸终端-v1.0.0.apk`, `apps/workbench/dist/`.

- [ ] **Step 1: 更新 `tests/android-build.test.mjs` 中的 `android:label="黑海岸终端"` 与 `黑海岸终端-v1.0.0.apk` 断言**
- [ ] **Step 2: 运行 `node --test tests/android-build.test.mjs` 确认失败**
- [ ] **Step 3: 更新 Android 源码、清单与 `build-apk.mjs`**
  - 改用 `assets/brand/android-*.png` 写入 `res/mipmap-{hdpi,xhdpi,xxhdpi,xxxhdpi}/ic_launcher.png`；
  - 更新 `AndroidManifest.xml`、`FloatingPetService.java`、`assets/index.html`、`assets/overlay.html`、输出文件名 `黑海岸终端-v${version}.apk`（保持 `package="com.omnibotpet.app"` 不变）。
- [ ] **Step 4: 更新 Web 工坊标题、`favicon.png`、`i18n` 与推送提示文案**

---

### Task 4: 全端重打包、图标提取视觉验片与全量回归验证

**Files:**
- Build outputs:
  - `apps/workbench/dist/`
  - `apps/desktop/release/黑海岸终端-win32-x64/黑海岸终端.exe`
  - `apps/android/release/黑海岸终端-v1.0.0.apk`

- [ ] **Step 1: 执行 `pnpm run pet:exe`（自动先构建 Web 工坊再打包 Windows 桌面端并嵌入莉莉 `.ico`）**
- [ ] **Step 2: 执行 `pnpm run pet:apk`（重打四字节对齐并 V1+V2+V3 验签的 Android APK）**
- [ ] **Step 3: 实抽验证 `.exe` 内嵌图标**
  用 PowerShell `Icon.ExtractAssociatedIcon` 从新生成的 `黑海岸终端.exe` 提取图标保存为临时 PNG 并用 `read_file` 肉眼确认不是 Electron 图标而是清晰的莉莉团子，同时确认旧无数据空壳 `OmniBotPet-win32-x64` / `OmniBotPet-v1.0.0.apk` 的清理，避免用户找错包。
- [ ] **Step 4: 运行全仓 `pnpm test` + `pnpm typecheck`，确认零失败**
- [ ] **Step 5: 提交清晰 git commit（若用户仓库为本地 git 仓库）并汇报产物路径与验证结果**
