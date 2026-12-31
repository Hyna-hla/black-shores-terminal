# 猪群友与猫咪爱弥斯的指针伙伴模型

运行时文件在 `apps/desktop/src/cursor-cat`。桌面窗口与设置预览共用 `pals.js` 控制器、`pals-rig.js` 骨骼曲线、`pals-render.js` WebGL 2 蒙皮和 `pals-props.js` 道具。正常运行不需要原始模型或制作工具。

| 角色 | catCoat | 原始三角面 | 成品三角面 | 关节 | 颜色贴图 |
| --- | --- | ---: | ---: | ---: | --- |
| 猪群友 | pig | 1,993,330 | 30,793 | 12 | 1024 × 1024 |
| 猫咪爱弥斯 | aemeath | 1,997,750 | 63,064 | 16 | 1600 × 1536 |

原 GLB 是单体静态网格。减面保留 UV 边界和法线，蒙皮权重按焊接后的邻接关系平滑。猫咪原网格的手臂和脚掌与身体连成一体，`paws.cjs` 将原有凸起收回，补入可独立旋转的前臂、腕部和脚掌。两套 GLB 都包含骨骼、逆绑定矩阵以及待机、行走、单次表演的动画轨道。实时面部表情、跟随、转向、风扇等道具由应用绘制。

## 八位伙伴的头像与待机图

在仓库根目录执行 `node apps/desktop/scripts/stage-assets.mjs`，再运行 `apps/desktop/node_modules/electron/dist/electron.exe tools/cursor-pals/roster.cjs`。脚本用桌面端的渲染器取样，在 `proof/cursor-roster` 输出两张透明 WebP 图集。加 `--write` 可直接更新指针组件里的两张图。图集重新生成时会禁用旧的待机图，避免把加载占位画面当作成品。

## 露希尔与娅娅的备用动作

准备好桌面资源后运行 `apps/desktop/node_modules/electron/dist/electron.exe tools/cursor-pals/motion-sheets.cjs`。默认写入 `proof/cursor-motion-sheets`，加 `--write` 更新组件内五张 WebP。生成器要求真实 WebGL 2，从骨骼渲染画布读取角色，跳过水面和前景道具，并检查每帧是否空白或裁边。帧表与播放器共用 `motion-sheets.js`。

## 重建

仅调整动作曲线时，直接运行 `node tools/cursor-pals/build.cjs --repose`。脚本会校验关节顺序，沿用仓库中两份 GLB 的网格、贴图和蒙皮，更新供外部查看器使用的动作轨道。之后运行下方的 Electron 图集命令。更改骨骼结构或蒙皮时需要从原件重建。

保留用户提供的两份 GLB，在仓库根目录执行。准备工作区依赖与 `games/overdrive` 的锁定依赖。离线制作另需 Node 可解析的 `sharp`（本次使用 0.35.6），可以从单独的工具目录通过 NODE_PATH 提供。原始 GLB 不进入仓库。若只调整蒙皮或曲线，并且 `proof/*.mesh` 仍在，可跳过减面。

```powershell
node tools/cursor-pals/reduce.cjs 'D:\Desktop\猪群友.glb' 'D:\Desktop\猫咪爱弥斯.glb'
node tools/cursor-pals/build.cjs
$electron = (Resolve-Path apps/desktop/node_modules/electron/dist/electron.exe).Path
foreach ($mode in @('--proof', '')) {
  $p = Start-Process -FilePath $electron -ArgumentList "tools/cursor-pals/atlas.cjs $mode" -WindowStyle Hidden -Wait -PassThru
  if ($p.ExitCode -ne 0) { throw 'Cursor atlas generation failed' }
}
node --test --test-concurrency=1 tests/cursor-pals.test.mjs tests/cursor-cat.test.mjs tests/companion-motion.test.mjs tests/phoebe-motion.test.mjs
```

带 `--proof` 时，检查 `proof/*-poses.png` 中的正面、侧面、背面和关键姿势。不带参数时绘制 WebP 备用图集，每格 192 × 192，按 12 列排布。`PalRig.sheet` 定义基础页和表演页的帧序与时长。`PalRig.atlasPose` 同时供生成器和运行时使用，失去 WebGL 上下文后按同一帧的关节投影重新绘制道具。
