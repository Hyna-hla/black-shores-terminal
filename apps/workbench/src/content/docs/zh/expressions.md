# 表情与动作

常驻表情决定角色平时的神态。一次性动作用于回应点击、欢迎用户或提示状态变化。

## 常驻表情

在预览台切换平静、开心、俏皮、星芒、困倦和生气，查看眼睛的变化。对应值依次是 `neutral`、`happy`、`wink`、`starry`、`sleepy` 和 `angry`。

```html
<bot-avatar pack="mika.json" expression="happy"></bot-avatar>
```

## 播放动作

`play()` 播放一个动作。要依次问好和点头，可以等待前一个动作结束。

```js
const avatar = document.querySelector('bot-avatar')
await avatar.play('greet')
await avatar.play('nod')
```

其他常用动作包括 `blink`、`shake`、`curious`、`shy` 和 `doze`。连续触发时，新的主体动作会替换前一个。眨眼可以叠加在动作上。

## 预览台手势

单击角色轮播动作，双击眨眼。在角色舞台上快速左右移动光标可触发眩晕。需要重复检查同一动作时，直接使用舞台下方的对应按钮。
