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
  max-width: 100%; gap: 3px; padding: 3px; border: 1px solid var(--border); border-radius: 10px;
  background: var(--surface-2); box-shadow: inset 0 1px 2px #10284205;
}
button {
  flex: 1 0 auto; min-height: 30px; padding: 4px 12px; border: 0; border-radius: 6px;
  background: transparent; color: var(--text-2); font-size: 13px; font-weight: 550; line-height: 1.4;
  transition: color var(--press), background-color var(--press);
}
button:hover { color: var(--text); background: var(--glint); }
button.on {
  background: var(--surface); color: var(--brand-text);
  box-shadow: var(--shadow-sm), 0 0 0 1px var(--border); font-weight: 650;
}
:root[data-theme="dark"] .seg button.on { background: var(--surface-3); }
.sm button { min-height: 27px; padding: 4px 10px; font-size: 12.5px; }
@media (max-width: 520px) { button { padding-inline: 9px; } }
</style>
