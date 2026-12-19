# 跨游戏 2.5D 统一桌宠与多社区签到/便笺整合平台 (`omni-bot-pet`) 设计文档

> [!IMPORTANT]
> 本文档定义了基于现有 `bot-avatar-wuwa` 演进而来的全新跨游戏多层次架构工程 **`omni-bot-pet`**，双端同步覆盖 **Windows 桌面端**、**Android 手机端（主应用 + 系统悬浮窗）** 与 **Web 工坊/预览台**。审批通过后将提交至新仓库 `docs/superpowers/specs/2026-12-19-omni-bot-pet-design.md` 并进入分步实施计划制定阶段。

---

## 1. 背景、意图与核心价值 (Intent & Why)

多款二次元游戏玩家（同时游玩《鸣潮》《原神》《崩坏：星穹铁道》《明日方舟》《明日方舟：终末地》《白银之城》《异环》等）长期面临三大痛点：
1. **桌宠割裂与制包门槛高**：角色被写死在单游戏工程里，跨作品角色和番剧喜爱角色无法统一上桌；手工做 SVG 分层耗时且难以还原 `bot-avatar-wuwa` 6 层精修工作流的通透质感与零穿帮表现。
2. **多社区签到与论坛日常分散**：米游社（原神 + 崩铁 + 米游币）、库街区（鸣潮 + 库洛币）、森空岛（明日方舟 + 终末地）、塔吉多/异环社区及白银之城官网/TapTap 各自独立，每天多号来回切换极易漏签。
3. **跨游戏体力与日常进度难总览**：原离线版只能手动估算鸣潮波片；实际各官方社区接口均支持读取实时体力（结晶波片 / 原粹树脂 / 开拓力 / 理智 / 异环活力）、日常完成度与周本进度，却散落在不同 App 中。

本项目旨在打造一个 **「桌宠不分家、签到/论坛任务/实时便笺全整合、双端同步演进」** 的 4 层跨游戏伴随应用：
- 全部角色统一对齐原 `bot-avatar-wuwa` 的 **柔和无下巴描边 Grok-bot 2.5D 麻糬头风格**，由一套标准化无 SVG 制包流水线产出并汇聚于统一角色库，PC / Android / Web 全端自由挑选；
- 通过隔离的多账号社区服务层（`packages/community-core`），在应用内一键完成多游戏每日福利签到与社区论坛日常任务，并实时拉取各游戏体力、日常、周本进度，与桌宠的提醒气泡和庆祝动作自然联动。

---

## 2. 目标、非目标与反目标 (Goals, Non-Goals & Anti-Goals)

### 目标 (Goals)
- **G1. 4 层解耦跨游戏 Monorepo**：在 `C:\Users\Legion\.gemini\antigravity\scratch\omni-bot-pet` 建立清晰分层的新仓库（L1 核心渲染与统一角色库 / L2 多账号社区签到、论坛任务与实时便笺核心 / L3 平台安全桥接 / L4 Windows + Android + Web 展现壳），保持原 `bot-avatar-wuwa` 仓库完好不动。
- **G2. 统一画风的 6 层无 SVG 角色制包工作流 (`tools/character-pipeline`)**：完整复刻并通用化原工作流（6 层拓扑 + Gen-2 星芒宝石瞳 + 柔和无下巴硬描边瓷肌麻糬脸 + 喷枪蜜桃腮红 + 瓷肌高光点 + 天使环发丝高光 + EDT 3px 去杂边 + 9 宫格极限转角 QA），支持：
  - **模式 A（样图风格统一重制）**：以桌面 8 张样图为不可变原图，保留角色造型与配饰锚点，统一转换为柔和无下巴描边麻糬风并完成 6 层拆分与编译；
  - **模式 B（从零建角）**：通过多 Wiki 立绘检索 + AI 参考图生图生成标准 `flat.png`，汇入同一套 6 层拆分、精修与 9 宫格 QA 闭环。
- **G3. 23 位首发全统一角色阵容（横跨 7 款游戏 + 番剧，桌宠不分家）**：
  - 平滑迁入原仓 7 位《鸣潮》角色；
  - 彻底重制桌面现有 8 张样图（卡提希娅、尤诺、莫宁、西格莉卡、胡桃、祀、丰川祥子、若叶睦）；
  - 全新制作 8 位跨游戏热门女角色：崩铁（**银狼、绯英/绯樱**）、明日方舟（**黍、史尔特尔、莫菲丝**）、白银之城（**灰姑娘/厄什栗**）、异环（**曳尔沐、安魂曲**）。
- **G4. Windows + Android 双端同步统一桌宠**：共用同一套 `packages/roster` 角色清单与 `stage-pet.mjs` 分发流，支持全部 23 位角色平铺展示 + 作品标签筛选 + 自定义 `.json` 拖入/导入。
- **G5. 多账号全社区签到、论坛日常与实时便笺引擎（阶段二双端打通）**：以国服为主（预留国际服扩展位），支持**同社区多账号（含大小号与官服/B服）**、**游戏每日福利签到 + 社区论坛日常任务（浏览/点赞/分享/领积分）+ 实时便笺读取（体力/波片/树脂/开拓力/理智、日常完成度、周本与模拟宇宙/剿灭等进度）**，在应用打开或桌宠/悬浮窗运行期间一键触发与刷新，所有适配器自带网页/手动降级兜底。

### 非目标 (Non-Goals)
- **NG1. 不搭建云端凭证托管服务器**：全部 Cookie / `stoken` / App Token / `cred` 与便笺缓存仅加密存储于用户本机设备。
- **NG2. 不修改原 `bot-avatar-wuwa` 仓库**：旧仓保留为纯离线《鸣潮》独立版本（含其旧版鸣潮抽卡记录分析器）。
- **NG3. 不实现关闭手机 App / 重启设备后的重后台静默定时签到**：签到与便笺刷新仅在应用打开、Windows 桌宠常驻或 Android 悬浮窗运行期间触发（体力读数取到快照后由本机时间本地推演倒计时，零后台轮询耗电）。
- **NG4. 阶段一不搬运旧版鸣潮单游戏抽卡分析器，也不做跨设备云同步**：本地档案备份聚焦桌宠配置、自定义角色包、签到日志与便笺配置，架构上预留未来多游戏抽卡插件槽位（*【工程师默认决策】*）。

### 反目标 (Anti-Goals)
- **AG1. 严禁绕过、打码或自动化破解任何 CAPTCHA / 极验 / 滑动人机验证**：一旦任一账号或任务触发人机风控，立即暂停该账号当前自动步并标记「需人工验证」，由用户点击弹出该社区的官方可见 WebView 亲手完成验证后继续。
- **AG2. 严禁破坏桌宠渲染页的网络隔离与零空闲功耗**：桌宠 WebGL 渲染窗口永不直接连接公网；静止且无动画时 CPU/GPU 绘制开销保持归零。
- **AG3. 严禁出现画风割裂、转头破洞、灰/黑边杂点、后脑勺异色拉花或下巴“黑碗”**：全部 23 位角色必须画风统一、通过 9 宫格极限视角与动作帧视觉验收。
- **AG4. 严禁硬编码单一游戏或单账号假设**：新增第 8 款游戏、第 24 位角色或同一社区第 N 个账号不得修改核心渲染器或宿主主逻辑。

---

## 3. 约束条件 (Constraints)

- **本机工具链**（已核验就绪）：Windows 11、Node.js >= 20、`pnpm`、Python 3、JDK 21、Android SDK Platform 35 + Build Tools 35.0.0 + NDK、Chrome/Edge（CDP 无头渲染与测试）。
- **仓库与共存隔离**：
  - 新工程路径：`C:\Users\Legion\.gemini\antigravity\scratch\omni-bot-pet`；
  - Windows 应用标识与便携数据目录独立于 `WuWaBotPet`；
  - Android `applicationId` 为 `com.omnibotpet.app`，与 `com.botavatar.wuwa.*` 可同机共存；保持 Android 15/16 4 字节未压缩对齐与 V1+V2+V3 三重签名。
- **渲染兼容性**：`@omni-bot-pet/avatar-core` 向下兼容 `AvatarPack v1` / `v2`，单离屏 WebGL1 上下文，支持 14 种动作与 6 种常驻神态、Gen-2 星芒宝石瞳。
- **AI 生图与仓库 CLI 边界（*【工程师默认决策】*）**：延续 `bot-avatar-wuwa` 成熟分工——AI 生图（Mode B 的 `flat.png`）及 Mode A 中大面积遮挡区补全（如宽帽檐下刘海、厚刘海下额头）作为开发/制包会话内的 `image-generator` 步骤执行，不将第三方付费生图 API 密钥硬编码进仓库 CLI；仓内 `tools/character-pipeline` 专注多 Wiki 检索、提示词清单生成、确定性掩码/风格统一精修、编译与 9 宫格 QA。

---

## 4. 备选方案评估与选型 (Approaches)

| 方案 | 核心思路 | 权衡与取舍 | 选型状态 |
| --- | --- | --- | --- |
| **方案 A：新建跨游戏 4 层 Monorepo + 多账号签到/论坛任务/实时便笺引擎** | 保持原 `bot-avatar-wuwa` 不动；新建 `omni-bot-pet` 按 L1~L4 解耦，双端共享渲染引擎、统一角色库与 JS 社区核心（`packages/community-core`）；L3 通过官方扫码/隔离 WebView 本地换取多账号加密凭证，支持一键签到、论坛任务与实时体力/日常/周本便笺，遇风控或无 API 平台自动降级为应用内官方可见页 | 原离线鸣潮版零破坏；因采用应用内/运行时触发，Android 与 Windows 100% 共用同一份 `packages/community-core`；插件化易扩展；兼顾一键效率、实时便笺与风控合规 | **用户已选定** |
| **方案 B：在 `bot-avatar-wuwa` 仓库就地重构** | 直接把旧仓目录和客户端就地泛化为多游戏并加入联网签到 | 省初始化迁移、沿用旧签名；但打破旧仓纯离线断网回归测试与鸣潮品牌契约，历史耦合沉重 | 放弃 |
| **方案 C：新建 4 层 Monorepo + 纯官方网页聚合手签** | 架构同方案 A，但不做协议级一键签到、论坛任务与便笺抓取，仅内置多社区网页标签手动点签 | 零接口维护成本；但无法实现“一键完成全社区签到与论坛日常”及统一实时体力/周本便笺 | 放弃（其网页手签能力作为方案 A 的内置降级能力保留） |

---

## 5. 核心技术设计 (Technical Design)

### 5.1 4 层解耦架构 (Multi-Layer Architecture)

```mermaid
flowchart TB
    subgraph L4["L4 端展现层 (Platform Shells)"]
        WIN["apps/desktop<br/>Windows Electron 桌宠 + 全角色 / 实时便笺 / 多账号签到中心"]
        AND["apps/android<br/>Android 主应用 + 系统悬浮窗 + 离线语音"]
        WEB["apps/workbench<br/>Web 预览台 + UGC Maker 工坊"]
    end

    subgraph L3["L3 平台安全桥接层 (Platform Bridges)"]
        WIN_B["Electron Main Bridge<br/>safeStorage 多账号凭证库 · 域名白名单请求<br/>动态 partition:persist:community-aid-uid 登录/验证窗"]
        AND_B["Android Native Bridge<br/>Keystore 多账号凭证库 · 域名白名单请求<br/>隔离 CommunityAuthActivity（每账号登录独立清空提取）<br/>独立非桌宠 JS Engine WebView 运行 L2 核心"]
    end

    subgraph L2["L2 业务服务层 (packages/community-core — 双端 100% 共享 JS)"]
        ENG["CommunityOrchestrator<br/>多账号签到 · 论坛任务节流 · 实时便笺快照与本地倒计时推演 · 桌宠联动"]
        AD1["miyoushe<br/>原神 + 崩铁<br/>签到 · 米游币 · 树脂/开拓力便笺"]
        AD2["kurobbs<br/>鸣潮<br/>签到 · 库洛币 · 波片/周本便笺"]
        AD3["skland<br/>明日方舟 + 终末地<br/>签到 · 社区 · 理智/剿灭便笺"]
        AD4["nte (塔吉多/官方)<br/>异环<br/>签到 · 社区 · 活力便笺"]
        AD5["silver-palace<br/>白银之城<br/>WebView 打卡槽位 + 预留便笺"]
        ENG --> AD1 & AD2 & AD3 & AD4 & AD5
    end

    subgraph L1["L1 共享核心与资产层"]
        CORE["packages/avatar-core<br/>6层 WebGL 2.5D + Gen-2 星芒瞳 + 14动作"]
        ROSTER["packages/roster<br/>23位全游戏统一角色注册表 (Single Source of Truth)"]
        MAKER["packages/maker & tools/character-pipeline<br/>统一柔和麻糬风精修 · 6层编译 · 9宫格 QA"]
    end

    WIN --> WIN_B & CORE & ROSTER
    AND --> AND_B & CORE & ROSTER
    WEB --> CORE & ROSTER & MAKER
    WIN_B --> ENG
    AND_B --> ENG
```

#### 目录结构 (`C:\Users\Legion\.gemini\antigravity\scratch\omni-bot-pet`)
- `packages/avatar-core/`：6 层 2.5D WebGL 引擎（`@omni-bot-pet/avatar-core`），与原版 v1.4/v1.5 能力完全对齐。
- `packages/maker/`：6 层编译核心（`@omni-bot-pet/maker`），扩充 `hat-crown`、`twin-tails`、`beast-ears` 三种通用 Rig 预设。
- `packages/roster/`：跨游戏单一事实来源（`games.mjs` + `characters.mjs`），涵盖 7 款游戏（`wuwa`, `genshin`, `hsr`, `arknights`, `endfield`, `silver-palace`, `nte`）+ `anime`，三端与打包脚本统一读取，零重复硬编码。
- `packages/community-core/`：双端 100% 共用的多账号社区引擎（覆盖签到、论坛日常任务、实时便笺抓取与本地倒计时推演）。
- `avatars/<gameId>/<charId>.json`：全部 23 位经 9 宫格验收的原始不可变成品包。
- `tools/character-pipeline/` & `tools/lib/stage-pet.mjs`：通用化角色制作流水线与三端统一分发器。
- `apps/desktop/`、`apps/android/`、`apps/workbench/`：三端宿主应用。

---

### 5.2 统一画风的无 SVG 6 层制包工作流 (`tools/character-pipeline`)

全部 16 位新增/重制角色均严格对齐原 7 位鸣潮角色的 **柔和无下巴描边麻糬风**（确保 23 位角色同台视觉完全统一），无需手工绘制 SVG：

```mermaid
flowchart LR
    M1["模式 A：桌面 8 张样图<br/>规范化至 1024×1024 flat.png<br/>保留造型与配饰锚点"] --> S2
    M2["模式 B：8 位跨游戏新角<br/>多 Wiki 检索立绘与标准色板<br/>→ image-generator 生成柔和麻糬风 flat.png"] --> S2
    S2["Step 2：6 层像素对齐拆分<br/>确定性色域/连通域拆分 + 仅对大遮挡区<br/>(帽檐/厚刘海下) 做像素锚定 AI 补全<br/>输出 backExtra / back / face / hair / frontExtra"] --> S3
    S3["Step 3：统一麻糬风精修器 (refine-pack.mjs)<br/>1. buildSpotlessFace: 清除下巴硬描边，统一瓷肌 #FDF6F0 +<br/>   径向蜜桃腮红 + 倾斜高光点 + 下颌暖光 (保留额印)<br/>2. unifyHairFinish: 柔化重描边 + 智能叠加天使环高光<br/>   (对原图已有强高光区做平滑限幅防死白)<br/>3. cleanIslands + softMask + edtBleed 3px 去灰边"] --> S4
    S4["Step 4：v2 零扭曲编译<br/>buildFromSvgLayers + 自动 4×4 矢量眼提取<br/>套用 Gen-2 星芒宝石瞳与 Rig 预设"] --> S5
    S5["Step 5：9 宫格极限视角 & 动作帧 QA<br/>无头 Chrome 渲染 9 视角 + wink/starry/dizzy<br/>与原 7 位基准角色并排比对通过 → 写入 avatars/"]
```

#### 针对新拓扑的结构处理规则
- **下巴硬描边剥离与额印保留**：对桌面 8 张样图，`buildSpotlessFace` 先剥离下巴暗色硬描边重建柔和瓷肌边缘，同时对特殊额印（如卡提希娅额间黑银星印）通过局部掩码精准回贴。
- **高光智能融合（防双层过曝）**：`unifyHairFinish` 在施加程序化天使环光泽前检测局部亮度 `L`，在已有亮区降低附加权重，使最终质感与原 7 位角色齐平。
- **异色双发与多段渐变发保护**：安魂曲的**左白右黑阴阳发**、黍的三段渐变、曳尔沐的银蓝紫渐变均走 `multiToneGrow` 局部邻域 `ΔE` 生长，避免根部串色或断层。
- **精灵长尖耳与耳饰防断层**：卡提希娅、西格莉卡、祀、黍的长精灵耳及垂坠耳饰绑定在脸/后发刚体区（不进入 `locks` 摆动权重），转头 ±18° 严丝合缝。
- **新增 3 种通用 Rig 预设**：`hat-crown`（宽檐帽防裁切）、`twin-tails`（对称双马尾 + 下巴正下严格留空防“黑碗”）、`beast-ears`（顶部狐耳/犬耳/双角置 `frontExtra (crown)` 防被后脑勺球壳拉花）。

---

### 5.3 首发 23 位全量角色规范（桌宠不分家）

#### A. 原仓迁入基准（《鸣潮》7 位）
`wuwa/shorekeeper`（守岸人）、`wuwa/aemeath`（爱弥斯）、`wuwa/qingxiao`（清宵）、`wuwa/lily`（莉莉）、`wuwa/denia`（达妮娅）、`wuwa/rover-female`（女漂泊者）、`wuwa/rover-male`（男漂泊者）。

#### B. 桌面 8 张样图彻底重制（模式 A → 统一柔和麻糬风）

| # | ID | 角色 | 作品 | 源样图 | 6 层拆分映射与 Rig 预设 |
| --- | --- | --- | --- | --- | --- |
| 8 | `cartethyia` | **卡提希娅** | `wuwa` | `D:\Desktop\卡提希娅.jpg` | `frontExtra (crown)`: 银蓝荆棘冠；`face`: 无描边瓷肌 + 保留额间星印；`back`: 金色后发 + 精灵耳蓝泪滴耳坠；`hair`: 金发中分刘海与长鬓；`eyes`: 深蓝星芒瞳；`spiral-locks` |
| 9 | `iuno` | **尤诺** | `wuwa` | `D:\Desktop\尤诺.jpg` | `frontExtra (crown)`: 双侧金月桂羽翼 + 双金发夹；`backExtra`: 两侧黑丝带尾端；`hair`: 钴蓝刘海 + 亮青挑染 + 呆毛；`back`: 蓝→冰蓝渐变双马尾；`eyes`: 深蓝瞳；`twin-tails` |
| 10 | `mornye` | **莫宁** | `wuwa` | `D:\Desktop\莫宁.jpg` | `backExtra (unlit, lag:0.14)`: 悬浮菱晶光环；`frontExtra (crown)`: 双三角银发卡；`hair`: 浅紫银短波波刘海；`back`: 浅紫银后发 + 三角金耳饰紫粉飘带；`eyes`: 绯红瞳；`tall-ponytail` |
| 11 | `sigrika` | **西格莉卡** | `wuwa` | `D:\Desktop\西格莉卡.jpg` | `frontExtra (crown)`: 白色弧形头冠与白金星饰；`backExtra`: 后垂紫丝带；`hair`: 橙发呆毛 + 左侧麻花辫 + 右侧垂鬓；`back`: 橙色后发 + 精灵耳与三角耳环；`eyes`: 深青绿瞳；`spiral-locks` |
| 12 | `hutao` | **胡桃** | `genshin` | `D:\Desktop\胡桃.jpg` | `frontExtra (crown)`: 乾坤泰卦帽 + 金符徽 + 红梅枝与靛蓝流苏；`hair`: 深棕刘海与颊侧碎发；`back`: 棕→绯红渐变双马尾（下巴正下严格留空）；`eyes`: 红棕梅瞳；`hat-crown` |
| 13 | `si` | **祀** | `endfield` | `D:\Desktop\祀.jpg` | `frontExtra (crown)`: 墨绿金锯齿双角 + 金属额冠；`hair`: 浅绿白刘海（保留黑挑染）与垂鬓；`back`: 浅绿双低丸子 + 尖耳黑金符饰；`eyes`: 深蓝瞳；`beast-ears` |
| 14 | `sakiko` | **丰川祥子** | `anime` | `D:\Desktop\丰川祥子.jpg` | `frontExtra (crown)`: 双侧黑金条纹蝴蝶结；`hair`: 冰蓝灰刘海与颊侧大卷垂鬓；`back`: 编发双马尾卷发；`eyes`: 琥珀金瞳；`twin-tails` |
| 15 | `mutsumi` | **若叶睦** | `anime` | `D:\Desktop\若叶睦.jpg` | `frontExtra (crown)`: 右侧银色发卡；`hair`: 浅薄荷绿轻盈刘海与垂发；`back`: 浅薄荷绿中长后发；`eyes`: 琥珀金瞳；`spiral-locks` |

#### C. 跨游戏新一批热门女角色（模式 B → 统一柔和麻糬风从零建角，8 位）

| # | ID | 角色 | 作品 | 官方视觉锚点（已检索核实） | 6 层拆分映射与 Rig 预设 |
| --- | --- | --- | --- | --- | --- |
| 16 | `silver-wolf` | **银狼** | `hsr` | 银灰发 + 赛博亮蓝挑染、钻头马尾/双辫、额前赛博护目镜与发卡、银灰瞳 | `frontExtra (crown)`: 赛博护目镜与发卡；`hair`: 银蓝挑染刘海与侧发；`back`: 银发钻头马尾；`eyes`: 银灰星芒瞳；`tall-ponytail` |
| 17 | `feiying` | **绯英（绯樱）** | `hsr` | 粉发渐变 M 形进气口刘海与长鬓、毛茸茸粉毛狐耳、头花与蝴蝶结、紫/金复合瞳 | `frontExtra (crown)`: 粉毛狐耳 + 头花蝴蝶结；`hair`: 粉渐变进气口刘海与长鬓；`back`: 粉色后发；`eyes`: 紫金复合星芒瞳；`beast-ears` |
| 18 | `shu` | **黍** | `arknights` | 银灰→金黄→青蓝三段渐变发、尖耳、白黄蓝渐变龙角、中式发簪、青灰/绿瞳 | `frontExtra (crown)`: 白黄蓝渐变龙角；`backExtra`: 外伸中式发簪；`hair`: 三段渐变刘海（`multiToneGrow` 保护）；`back`: 渐变后发与尖耳；`eyes`: 青绿瞳；`beast-ears` |
| 19 | `surtr` | **史尔特尔** | `arknights` | 鲜艳绯红/橘红随性长发、黑红相间萨卡兹上翘双角、紫瞳 | `frontExtra (crown)`: 黑红萨卡兹双角；`hair`: 炽红蓬松刘海与颊侧长发；`back`: 绯红长后发（下巴正下留空防黑碗）；`eyes`: 绛紫瞳；`beast-ears` |
| 20 | `morpheus` | **莫菲丝** | `arknights` | 淡绿发、双螺旋丸子头与童话风蝴蝶结、佩洛（犬娘）毛茸茸犬耳、橙瞳 | `frontExtra (crown)`: 毛茸茸犬耳 + 蝴蝶结发饰；`hair`: 淡绿齐刘海与柔卷侧发；`back`: 双螺旋丸子头；`eyes`: 明亮橙瞳；`twin-tails` |
| 21 | `cinderella` | **灰姑娘（厄什栗）** | `silver-palace` | 蓝/浅灰发（“蓝毛灰姑娘”）、紫水晶瞳、哥特侦探/童话风发饰 | `frontExtra (crown)`: 哥特/童话发饰；`hair`: 蓝浅灰渐变刘海与侧发；`back`: 蓝浅灰后发；`eyes`: 紫水晶星芒瞳；`spiral-locks` |
| 22 | `elyms` | **曳尔沐** | `nte` | 银发/蓝紫渐变长发、标志性呆毛与进气口刘海、发夹与蝴蝶结、**粉-蓝双色渐变瞳** | `frontExtra (crown)`: 发夹与蝴蝶结饰品；`hair`: 银蓝紫渐变进气口刘海 + 呆毛 + 垂鬓；`back`: 渐变长后发（下巴下留空）；`eyes`: 粉蓝渐变星芒瞳；`spiral-locks` |
| 23 | `lacrimosa` | **安魂曲** | `nte` | **左白右黑“阴阳发”双马尾**、M 形刘海与呆毛、X 形发饰、深邃菱形**红瞳** | `frontExtra (crown)`: X 形发饰；`hair`: 左白右黑双色 M 形刘海与呆毛（`multiToneGrow` 保护不串色）；`back`: 左白右黑双马尾；`eyes`: 深红菱芒瞳；`twin-tails` |

---

### 5.4 L2 + L3 多账号社区签到、论坛任务与实时便笺架构 (`packages/community-core`)

#### (1) 多账号数据模型与去重键
每个社区支持挂载任意数量的账号（大小号、官服与 B 服并存）：
- `AccountProfile`: `{ accountId (UUID), adapterId, alias, channel: 'official' | 'bilibili' | 'global', enabledGames: string[], enableForumTasks: boolean, enableDailyNote: boolean, createdAt }`
- 凭证隔离键：`vault://<adapterId>/<accountId>`（仅存本机加密库，UI 与日志永不回显明文 Token）。
- 每日去重键：`(localDate, adapterId, accountId, scope: 'game:<gameId>:<uid>' | 'forum:<taskKey>')`。

#### (2) 统一实时便笺模型 (`GameDailyNote`)
复用同一份本地认证凭证，只读拉取各游戏官方便笺接口，并归一化为统一结构：
```ts
interface GameDailyNote {
  accountId: string;
  gameId: string;
  uid: string;
  nickname: string;
  stamina: {
    label: string;        // 结晶波片 / 原粹树脂 / 开拓力 / 理智 / 活力
    current: number;
    max: number;
    recoverySecPerPt: number;
    fullAtIso: string | null;
    reserve?: { label: string; current: number; max: number }; // 如后备开拓力 / 结晶单质
  };
  dailies: { label: string; current: number; max: number; claimed?: boolean };
  weeklyBosses?: { label: string; remaining: number; max: number };
  extras: Array<{ label: string; valueText: string; status?: 'ok' | 'warn' | 'done' }>; // 如周本/模拟宇宙/剿灭/电台/派遣
  fetchedAt: string;
  source: 'api' | 'manual-fallback';
}
```
- **零轮询本地推演**：接口仅在打开便笺面板、点「一键刷新」或触发签到时请求一次；平时按 `fetchedAt + recoverySecPerPt` 在本地实时推演当前体力与回满倒计时，不额外消耗电量与请求配额。
- **未登录/无接口平滑降级**：若某游戏暂未登录或官方尚未开放便笺 API，支持单卡片切换 `manual-fallback` 手动校准推演（兼容原有波片估算体验）。

#### (3) 插件式适配器契约 (`CommunityAdapter`)
每个适配器独立实现四项标准能力，互不阻断：
1. `inspectAccount(bridge, account)` → 校验会话活性并拉取绑定的游戏角色（区分官服/B服）；
2. `runGameCheckins(bridge, account)` → 逐游戏执行每日福利签到；
3. `runForumTasks(bridge, account)` → 按人类节奏（每步间随机停顿 1.2s~2.5s）执行当日论坛任务（社区签到、浏览帖子、点赞/取消、分享、领积分）；
4. `fetchDailyNotes(bridge, account)` → 拉取该账号下各已启用游戏的实时体力、日常与周本进度。
- **认证与降级（*【工程师默认决策】*）**：借鉴夏克里助手等开源社区助手方式，支持官方扫码 / 官方隔离 WebView 登录本地换取 App 级凭证（米游社 `stoken`、库街区 App Token、森空岛 `cred`、塔吉多 Token）；任一子任务若因官方接口变动暂不可用，自动单项降级为 `webview-only` 官方页手做，不拖垮其余账号与游戏。

#### (4) 五大社区首期适配清单
| 社区适配器 | 覆盖游戏 | 每日福利签到 | 论坛日常任务 | 实时便笺读取（体力/日常/周本） |
| --- | --- | --- | --- | --- |
| `miyoushe` | 原神 + 崩铁 | 支持（官服/B服） | 米游币（区签、看帖、点赞、分享） | 原神：原粹树脂/每日委托/周本减半/洞天宝钱/派遣；崩铁：开拓力+后备/每日实训/历战余响/模拟宇宙 |
| `kurobbs` | 鸣潮 | 支持 | 库街区签到、看帖、点赞、分享领库洛币 | 结晶波片+结晶单质 / 每日活跃度 / 战歌重奏（周本）/ 电台进度 |
| `skland` | 明日方舟 + 终末地 | 支持（双游统一签） | 森空岛社区签到及可用日常任务 | 明日方舟：理智/基建无人机与干员/剿灭作战/日常周常；终末地：对应实时便笺字段 |
| `nte` | 异环 | 支持（塔吉多/官方接口，带网页降级） | 官方社区签到与可用日常任务 | 异环活力/日常委托/周本进度（官方接口可用时直连，否则支持网页直达与手动校准） |
| `silver-palace` | 白银之城 | `webview-only` 官方页打卡（预留 API 升级槽） | 随官方社区形态后续插拔升级 | 暂走手动校准 + 官网/TapTap 快捷入口，预留接口升级槽 |

#### (5) 触发方式、隔离安全与风控合规
- **触发机制**：仅在应用打开、Windows 桌宠常驻或 Android 悬浮窗运行期间生效——每日首次启动或到达设定提醒时刻时，桌宠弹出轻量气泡提示未签账号数、未清日常或临近满溢的体力；支持一键「全部签到 + 论坛任务 + 刷新便笺」，并提供可选开关「启动时自动执行一次」。
- **双端多账号物理隔离**：
  - **桌宠页零联网**：桌宠 WebGL 页面与悬浮窗维持严格无公网访问；
  - **Windows L3**：Electron Main 进程按 `allowedHosts` 严格域名白名单转发请求，`safeStorage`（DPAPI）按 `accountId` 加密保存凭证；登录/扫码/人工滑块验证窗使用动态独立 `partition: 'persist:community-' + adapterId + '-' + accountId`，多号零串号；
  - **Android L3**：Android Keystore 加密保存多账号凭证；`CommunityAuthActivity` 在每次新增登录或人工验证前清空临时 Cookie 容器并在登录完成后立即把凭证抽离至对应 `accountId` 的加密库，后续 API 请求全由原生白名单 HTTP 桥按 `accountId` 注入凭证，彻底规避全局 `CookieManager` 单例串号问题；并通过独立非桌宠 WebView 运行与 Windows 同一份 `packages/community-core`。
- **绝对合规的人机验证移交**：任一账号遇到极验/滑块风控时，立即挂起该账号并标亮「点击手动验证」，弹起该账号专属的官方可见验证页由用户亲手滑过，完成后一键继续剩余任务；绝不接入打码或绕过验证。
- **桌宠情感联动**：全部已启用账号签到与任务完成后，当前桌面/手机角色自动播放 `cheer` / `starry` 动作并弹出奖励汇总气泡；任一游戏体力 ≥ 90% 或满溢时，桌宠温和提醒清体力。

---

### 5.5 统一 UI 与双端交付 (L4)

- **Windows 端 (`apps/desktop`)**：继承原 v1.4 全部桌面体验（四边探头、双宠、触摸/摸头/投喂手势、像素穿透、`Alt+滚轮` 缩放、热键、可选外接 AI 对话），控制中心重构为三大主面板：
  1. **全角色库（不分家）**：23 位内置角色 + 用户拖入自定义 `.json`，顶部提供「全部 / 鸣潮 / 原神 / 崩铁 / 明日方舟 / 终末地 / 白银之城 / 异环 / 番剧」筛选胶囊；
  2. **实时便笺与多社区签到中心**：上半区一屏总览所有已绑定账号/游戏的体力进度条、回满倒计时、日常与周本完成胶囊；下半区按社区展示动态多账号卡片，支持 `+ 添加账号`、独立勾选游戏签到/论坛任务/便笺监听、顶部一键「全部签到 & 刷新便笺」与风控单号弹窗；
  3. **外观与互动**（含可选番茄钟/自动穿透等日常小工具折叠栏）。
- **Android 端 (`apps/android`)**：继承原 `mobile-pet` v1.5.3 主舞台 + 系统悬浮窗（`SYSTEM_ALERT_WINDOW`）+ Vosk 离线语音唤醒，重构底部/抽屉为 **「全角色库」**、**「动作与外观」**、**「便笺与社区签到」** 三大核心标签；本地档案导出/备份仅覆盖桌宠配置、自定义 `.json` 角色包与签到/便笺记录（*【工程师默认决策】*）。
- **Web 工坊 (`apps/workbench`)**：支持全部 23 位角色在线预览、动作测试与 6 层 UGC `.json` 制作导出。

---

### 5.6 分阶段实施里程碑

- **阶段一（底座 + 23 位统一画风角色 + 双端桌宠交付）**：
  1. 搭建 `omni-bot-pet` 4 层 Monorepo 脚手架，迁入核心渲染器、`packages/roster` 与原 7 位鸣潮角色。
  2. 构建通用化 `tools/character-pipeline`，彻底重制桌面 8 位样图（统一为柔和麻糬风）并从零建角完成 8 位跨游戏新女角（银狼、绯英、黍、史尔特尔、莫菲丝、灰姑娘、曳尔沐、安魂曲），全部 23 位通过 9 宫格视觉 QA 与基准并排对比。
  3. 同步交付 **Windows 桌宠（热运行 + 便携 `.exe`）**、**Android 统一 App + 悬浮窗（签名 `.apk`）** 与 **Web 工坊**，内置 L2/L3 社区与便笺契约、多账号 UI 骨架与全量自动化测试。
- **阶段二（双端多账号签到、论坛任务与实时便笺上线）**：
  1. 实现 Windows Electron Bridge 与 Android Native Bridge（多账号加密凭证库、域名白名单 HTTP 桥、账号隔离登录/扫码/验证页、Android 独立 L2 JS 引擎桥）。
  2. 依次接入并验证 `miyoushe`、`kurobbs`、`skland`、`nte`、`silver-palace` 的多账号游戏签到、论坛日常任务与实时体力/日常/周本便笺接口，补齐 Mock 集成测试、风控人工接管流与桌宠提醒/庆祝联动。
  3. 打包交付双端新版 `.exe` 与 `.apk`。

---

## 6. 留给实施阶段的工程自由裁量项 (Left to the Builder)

- `packages/avatar-core`、`packages/roster`、`packages/community-core` 内部细粒度文件组织与 JSDoc / TypeScript 类型声明。
- `tools/character-pipeline` 中图像精修算子在 Headless Chrome Canvas 与 Python `Pillow/scipy/numpy` 之间的具体分工（以产出 1024×1024 零杂边 6 层 PNG 并通过 9 宫格视觉 QA 为准）。
- 阶段二各社区接口实时联调时的具体 Header 版本号、米游社 DS 算法版本、森空岛签名头、塔吉多/异环接口字段映射与论坛浏览/点赞请求间隔微调。
- 桌面端与手机端便笺卡片与签到中心的视觉配色细节、动效时长、体力提醒阈值（默认 90% 可调）、气泡文案与离线语音默认唤醒词映射表。
- 原鸣潮番茄钟/进程检测等小工具在通用控制中心「日常小工具」折叠栏中的收纳方式。
