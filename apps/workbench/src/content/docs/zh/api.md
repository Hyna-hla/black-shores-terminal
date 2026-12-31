# 组件接口

`<bot-avatar>` 用 `pack` 指定角色包，以 CSS 宽度控制显示尺寸。Vue 和 React 封装也接受角色包对象。

## 常用属性

| 属性 | 用法 |
| --- | --- |
| `pack` | 角色包的 JSON 地址 |
| `track` | `hover` 在悬停范围内跟随，`page` 在整页跟随 |
| `pose` | 用两个角度固定朝向，如 `"0 0"` |
| `idle` | 光标离开后恢复的朝向 |
| `expression` | 保持指定表情，默认 `neutral` |
| `blink` | 设为 `off` 停止自动眨眼 |
| `eye-style` | `wuwa` 灵动瞳或 `solid` 纯色瞳 |

## 跟随范围

默认情况下，角色在最近的 `data-bot-zone` 容器内跟随光标。没有这个容器时，角色自身就是感应区域。

```html
<div data-bot-zone>
  <bot-avatar pack="mika.json" style="width: 48px"></bot-avatar>
  <span>Mika</span>
</div>
```

## 加载与动作

资源加载完成后会触发 `load` 事件。调用 `play()` 得到的 Promise 会在动作完成或被替换时结束。

```js
const avatar = document.querySelector('bot-avatar')
avatar.addEventListener('load', () => avatar.play('greet'))
```

查看[表情与动作](expressions.md)了解如何组合这些设置。
