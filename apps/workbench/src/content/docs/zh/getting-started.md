# 快速上手

在[角色预览台](#/)选择一个角色，试试眨眼、点头或切换常驻表情。使用「导出角色包」下载 `.json`，或在[角色工坊](#/maker)里制作自己的角色。

## 用 HTML 显示角色

把角色包和仓库内的 `packages/avatar-core/src/bot-avatar.js` 放进同一静态目录。把下面的 `mika.json` 换成角色包的文件名。

```html
<script src="./bot-avatar.js"></script>
<bot-avatar pack="./mika.json" track="page"
            style="width: 200px"></bot-avatar>
```

通过本地 HTTP 服务打开页面。移动光标，确认角色的眼睛和头部跟随光标转动。

## 在 Vue 中使用

在已配置工作区依赖的项目里，可以直接导入角色包。将对象传给 `pack`，就无需另行请求文件。

```vue
<script setup>
import { BotAvatar } from '@omni-bot-pet/vue'
import mika from './mika.json'
</script>

<template>
  <BotAvatar :pack="mika" track="page" />
</template>
```

## 用于对话列表

给每行加上 `data-bot-zone`，让角色只在光标进入该行时看向它。下一页介绍[组件接口](api.md)与可选属性。
