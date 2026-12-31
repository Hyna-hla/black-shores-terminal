# Expressions and actions

A held expression sets the resting face. A one-shot action responds to a click, greets a visitor or signals a change.

## Held expressions

Choose `neutral`, `happy`, `wink`, `starry`, `sleepy` or `angry` on the stage and watch how the eyes change.

```html
<bot-avatar pack="mika.json" expression="happy"></bot-avatar>
```

## Play an action

Call `play()` to trigger an action. To greet and then nod, wait for the first action to finish.

```js
const avatar = document.querySelector('bot-avatar')
await avatar.play('greet')
await avatar.play('nod')
```

Other actions include `blink`, `shake`, `curious`, `shy` and `doze`. A new action replaces the current one. A blink can play on top.

## Stage gestures

Click the character to cycle through actions, double-click to wink or move the pointer rapidly from side to side to trigger dizziness. Use the buttons below the stage to repeat a specific action.
