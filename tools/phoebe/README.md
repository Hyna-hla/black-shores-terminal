# 菲比指针伙伴 · Windows 3.15.2

运行版位于 apps/desktop/src/cursor-cat，和娅娅、露希尔共用场景、鼠标输入、固定位置与控制中心。首次选中菲比时才载入专用渲染器和本地模型。

## 编辑动作与画面

- phoebe.glb 内含角色网格、蒙皮、23 个关节、Blink 与 JawOpen 两个形态和 10 段动画。重建会保留第一个网格及其权重。下颌已在随包模型里细分，重建时无需再次细分。
- skin.cjs 定义关节及绑定姿态，motion.cjs 定义动作，props.cjs 生成椅子、彩虹和表情道具。Shoo 由左手捂住口鼻，右手向外扇动。
- ink.mjs 负责分色、眼神、腮红、描边和面部开口。OpenMouth 包含唇缘、口腔内壁和舌头。Spectrum 是一张两端封闭的连续网格，沿弧线展开，与嘴唇共享深度测试。player.mjs 在终端使用逐片元开口，独立 GLB 查看器使用 JawOpen 形态和基础材质。
- Wish 为 3 秒、47 条轨道的捧星动作。player.mjs 在切换时混合骨骼姿势，按实时输入调整单手与双手、头发、视线和眼睑，再把双手和发夹投影给 phoebe-light.js。
- phoebe.js 控制指针、手势和固定动作。phoebe-games.js 按同一时间轴计算泡泡轨迹、绘本左右探头、指针命中和结果。Bubble 与 Peek 走完整段会进入错过分支，命中分别转到 BubblePop 和 PeekFound。两种游戏只手动触发。
- 原来的睁眼、眨眼和眉形随动作轨道切换。仅 Rainbow 片段可以启用 Squint。切换动作时即使骨骼尚在混合，挤眼也会立即解除。吹泡泡只使用小幅张嘴。
- 备用图集由同一套材质和骨骼动画渲染。phoebe-fallback.webp 保存 260 帧常规动作，phoebe-games.webp 保存 136 帧游戏动作，每格 270 × 180。phoebe-anchors.js 存储 396 帧的双手、发夹、嘴和双眼投影，道具跟随当前帧。

## 重新生成

运行版已带模型、渲染器和图集。修改源码后，在根目录安装工作区依赖，并在 games/overdrive 安装其锁文件指定的 three。下面的 PowerShell 命令会按顺序更新模型、渲染器、图集与锚点。

    pnpm install --frozen-lockfile
    npm ci --prefix games/overdrive
    node tools/phoebe/rebuild.cjs
    node tools/phoebe/bundle.cjs
    $p = Start-Process -FilePath ./apps/desktop/node_modules/electron/dist/electron.exe -ArgumentList ./tools/phoebe/atlas.cjs -WindowStyle Hidden -Wait -PassThru
    if ($p.ExitCode -ne 0) { throw 'Atlas generation failed' }
    node --test tests/phoebe-motion.test.mjs

更新控制中心和指针窗口时应同时保留两处加载入口。打包脚本会带上整个 src 目录。

## 离线试玩页

执行 `node tools/phoebe/playground.cjs 菲比-离线试玩.html`。脚本把桌面端的场景、互动控制器、WebGL 渲染器、模型、备用图集和两张随包背景装入单个 HTML 文件。用 Edge 或 Chrome 打开即可。试玩区采用预览手势，右键和滚轮可以直接播放动作。此页面不访问系统鼠标、桌面配置或账号。
