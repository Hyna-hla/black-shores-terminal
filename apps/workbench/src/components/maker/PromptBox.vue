<script setup lang="ts">
import { ref, useId } from 'vue';
import CopyButton from '../ui/CopyButton.vue';
import Icon from '../ui/Icon.vue';
import { t } from '../../i18n';

withDefaults(
  defineProps<{ text: string; label: string; size?: 'sm' | 'md'; variant?: 'primary' | 'secondary' | 'soft'; spread?: boolean }>(),
  { size: 'md', variant: 'secondary', spread: false },
);
const open = ref(false);
const id = useId();
</script>

<template>
  <div class="prompt">
    <div class="bar" :class="{ spread }">
      <button type="button" class="toggle" :aria-expanded="open" :aria-controls="id" @click="open = !open">
        <Icon name="chevron-right" :size="15" class="chev" :class="{ open }" />
        <span>{{ t(open ? 'maker.step1.hide' : 'maker.step1.view') }}</span>
      </button>
      <CopyButton :text="text" :label="label" :variant="variant" :size="size" />
    </div>
    <div v-show="open" :id="id" class="drawer" :class="{ open }" :aria-hidden="!open">
      <pre tabindex="0">{{ text }}</pre>
    </div>
  </div>
</template>

<style scoped>
.prompt { min-width: 0; border: 1px solid var(--border); border-radius: 10px; background: var(--bg-soft); }
.bar { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 8px; padding: 6px 8px 6px 10px; }
.bar.spread { justify-content: space-between; }
.toggle {
  display: inline-flex; align-items: center; gap: 6px; padding: 5px 2px;
  border: 0; background: transparent; color: var(--text-2); font-size: 13px; font-weight: 550;
}
.toggle:hover, .toggle[aria-expanded="true"] { color: var(--brand-text); }
.chev { transition: transform 160ms var(--ease); }
.chev.open { transform: rotate(90deg); }
.bar :deep(.btn) { color: var(--brand-text); border-color: var(--border); }
.bar :deep(.btn.copied) { color: var(--success); }
.drawer { padding: 10px 0; background: var(--code-bg); border-top: 1px solid var(--border); border-radius: 0 0 10px 10px; }
pre {
  margin: 0; padding: 0 16px; max-height: min(14lh, 46dvh); overflow: auto; white-space: pre-wrap;
  overflow-wrap: anywhere; color: var(--code-text);
  font-size: 12.5px; line-height: 1.7; outline-offset: -3px;
}
</style>
