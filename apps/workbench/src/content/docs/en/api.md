# Component API

Set `pack` on `<bot-avatar>` to load a character. Size it with CSS. The Vue and React wrappers also accept a pack object.

## Common attributes

| Attribute | Usage |
| --- | --- |
| `pack` | URL of the JSON pack |
| `track` | `hover` in a zone or `page` across the page |
| `pose` | Two angles for a fixed view, e.g. `"0 0"` |
| `idle` | Pose to return to when the pointer leaves |
| `expression` | Held expression, initially `neutral` |
| `blink` | Set to `off` to disable automatic blinking |
| `eye-style` | `wuwa` for dynamic eyes or `solid` for flat color |

## Tracking zones

By default an avatar follows the pointer inside its closest `data-bot-zone` ancestor. Without a zone, the avatar itself is the target.

```html
<div data-bot-zone>
  <bot-avatar pack="mika.json" style="width: 48px"></bot-avatar>
  <span>Mika</span>
</div>
```

## Loading and playback

The element fires `load` once its resources are ready. The Promise from `play()` resolves when the action ends or is replaced.

```js
const avatar = document.querySelector('bot-avatar')
avatar.addEventListener('load', () => avatar.play('greet'))
```

Read [Expressions and actions](expressions.md) for ways to combine these controls.
