# Quick start

Choose a character on the [preview stage](#/), try a nod or a blink and select **Export pack**. You can also [make your own](#/maker).

## Display a character in HTML

Place your pack and the repository's `packages/avatar-core/src/bot-avatar.js` in a static folder. Replace `mika.json` below with your filename.

```html
<script src="./bot-avatar.js"></script>
<bot-avatar pack="./mika.json" track="page"
            style="width: 200px"></bot-avatar>
```

Open the page through a local HTTP server. Move your pointer to see the eyes and head follow it.

## Use Vue

In a project with the workspace packages available, pass an imported pack object to skip the separate file request.

```vue
<script setup>
import { BotAvatar } from '@omni-bot-pet/vue'
import mika from './mika.json'
</script>

<template>
  <BotAvatar :pack="mika" track="page" />
</template>
```

## Use a conversation list

Add `data-bot-zone` to each row to scope tracking to that row. See the [component API](api.md) for the available settings.
