## 指针猫咪

[SpaceX-Vision/CatCursor](https://github.com/SpaceX-Vision/CatCursor/tree/73c68e087022b698586bca6d875f5799badefcf3) · MIT · Copyright (c) 2026 CatCursor contributors.

`cat.js`、`yarn.js` 分别来自该提交的 `Resources/cat.js` 与 `Resources/yarn.js`，保持原文。场景中推球、拖尾与松手速度的计算改编自 `Resources/desktop.js`。随应用分发的许可证见 [LICENSE](LICENSE)。

终端在隔离窗口中按时间步运行骨骼和足部求解，和主宠共用鼠标采样器。覆盖窗口始终穿透，保留系统指针。鼠标事件只驱动本地动画，按键统计独立启用。

`maodie.js` 通过 `CatRig.addAnimal` 注册耄耋。头骨、贴耳、虎斑、眼睛、鼻口与胡须使用骨骼坐标绘制。静止时回望，右键时落座、抬头并哈气。移动、拖动或滚轮动作可以打断哈气，其他花色保留右键拍爪。
