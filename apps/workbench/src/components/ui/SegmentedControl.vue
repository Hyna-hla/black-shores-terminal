<script setup lang="ts" generic="T extends string | number">
import { moveChoice } from '../../composables/choice';

defineProps<{ options: { value: T; label: string }[]; label?: string; size?: 'sm' | 'md' }>();
const model = defineModel<T>({ required: true });
</script>

<template>
  <div class="seg" :class="size ?? 'md'" role="radiogroup" :aria-label="label" @keydown="moveChoice">
    <button
      v-for="o in options" :key="o.value" type="button" role="radio" :aria-checked="model === o.value"
      :tabindex="model === o.value ? 0 : -1" :class="{ on: model === o.value }" @click="model = o.value"
    >{{ o.label }}</button>
  </div>
</template>

<style scoped>
.seg {
  display: inline-flex; flex-wrap: wrap; align-items: stretch; width: fit-content; min-width: 0;
  max-width: 100%; gap: 2px; padding: 3px; border-radius: 11px;
  background: var(--control-well); box-shadow: inset 0 0 0 1px var(--border);
}
button {
  position: relative; flex: 1 0 auto; min-height: 31px; padding: 4px 12px;
  border: 1px solid transparent; border-radius: 8px;
  background: transparent; color: var(--text-2); font-size: 13px; font-weight: 550; line-height: 1.4;
  transition: color var(--press), background-color var(--press);
}
button:hover { color: var(--text); background: color-mix(in srgb, var(--raised) 46%, transparent); }
button.on {
  background: var(--raised); color: var(--text); border-color: var(--border); font-weight: 600;
  box-shadow: var(--shadow-sm), 0 1px 4px rgb(22 23 27 / 7%);
}
button:focus-visible { z-index: 1; outline-offset: 1px; }
.sm button { min-height: 28px; padding: 4px 10px; font-size: 12.5px; }
@media (max-width: 520px) { button { padding-inline: 9px; } }
@media (forced-colors: active) { button.on { border-color: Highlight; } }
</style>
