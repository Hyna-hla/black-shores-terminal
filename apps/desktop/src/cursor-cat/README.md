## 指针伙伴

[SpaceX-Vision/CatCursor](https://github.com/SpaceX-Vision/CatCursor/tree/73c68e087022b698586bca6d875f5799badefcf3) · MIT · Copyright (c) 2026 CatCursor contributors.

`cat.js`、`yarn.js` 分别来自该提交的 `Resources/cat.js` 与 `Resources/yarn.js`，保持原文。场景中推球、拖尾与松手速度的计算改编自 `Resources/desktop.js`。随应用分发的许可证见 [LICENSE](LICENSE)。

终端在隔离窗口中按时间步运行骨骼和足部求解，和主宠共用鼠标采样器。覆盖窗口始终穿透，保留系统指针。鼠标事件只驱动本地动画，按键统计独立启用。

`maodie.js` 通过 `CatRig.addAnimal` 注册耄耋。头骨、贴耳、虎斑、眼睛、鼻口与胡须使用骨骼坐标绘制。静止时回望，右键时落座、抬头并哈气。移动、拖动或滚轮动作可以打断哈气，其他花色保留右键拍爪。

### 睡衣娅娅

选择 `catCoat: 'yaya'` 后，预览和桌面窗口共用 `CursorCatScene`、输入路由和毛线球。造型由 WebGL 2 渲染。Windows 和 Android 从同一个轻量化 GLB 载入，几何、材质和动作权重随应用打包。

- `yaya-tracks.js` 记录两段表情包中的动作和原始娅娅动画中的呼吸、奶茶、睡眠及钓鱼曲线。两段舞长 7 秒和 9.8 秒。钓鱼使用 `fish_cast`、`fish_wait`、`fish_reel` 和对应的左手版本。
- `Footsteps` 根据跟随速度调整步频与步幅，用单独的着地、提膝与收步阶段驱动腿部。转向时保留迈步进度，膝盖顶起同侧衣摆。手臂与对侧腿同步前后摆动，肩、肘和手腕保持固定的横向间距。极快移动时限制步幅和步频以便跟随指针。
- `yaya.js` 对姿势按时间插值。肩、肘、腕和手掌采用不同的响应速度，前臂与上臂使用定长约束。头发和辫尾保留独立惯性。
- `yaya-cloth.js` 以 1/240 秒为固定步长模拟前衣片和两袖。布面有伸展、剪切和弯曲约束，袖根及袖口跟随关节。角色碰撞用贴身范围近似。
- `yaya-model.js` 根据 11 × 11 布面网格和两条 9 节袖线驱动睡衣网格。头发保留左右两组惯性，衣料阴影随折面变化。`yaya-art.js` 绘制奶茶、鱼竿和水面。

`yayaLoop` 默认开启。关闭后可点击播放单段，或闲置进入睡眠。播放时按显示器刷新节奏请求绘制，休眠时降低更新频率。

`yayaFish` 单独控制自动钓鱼。屏幕工作区来自 `host.cjs`，预览区使用画布自身的边界。手动钓鱼用 `yaya-fish`，不改变自动钓鱼设置。两肘向下，竿柄方向由双手握点决定。
