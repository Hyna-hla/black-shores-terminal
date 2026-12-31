<script setup lang="ts">
import { computed } from 'vue';
import Icon from './Icon.vue';
import { useCopy } from '../../composables/copy';
import { highlightMarkup } from '../../lib/highlight';
import { t } from '../../i18n';

/** A one-line code snippet with a copy button. */
const props = defineProps<{ code: string }>();
const html = computed(() => highlightMarkup(props.code));
const { copied, failed, copy } = useCopy();
</script>

<template>
  <div class="pill">
    <code v-html="html" />
    <button type="button" :aria-label="failed ? t('common.copyFailed') : copied ? t('common.copied') : t('common.copy')" :title="t('common.copy')" @click="copy(props.code)">
      <Icon :name="failed ? 'x' : copied ? 'check' : 'copy'" :size="15" :class="{ ok: copied, failed }" />
    </button>
  </div>
</template>

<style scoped>
.pill {
  display: flex; align-items: center; gap: 8px; min-width: 0; max-width: 100%; min-height: 44px; padding: 0 6px 0 16px;
  border: 1px solid var(--border); border-radius: var(--radius); background: var(--code-bg);
}
code { flex: 1; min-width: 0; overflow-wrap: anywhere; font-size: 12.5px; line-height: 1.7; padding-block: 8px; color: var(--code-text); scrollbar-width: none; }
button {
  flex: none; width: 32px; height: 32px; display: grid; place-items: center; border: 0; border-radius: var(--radius-sm);
  background: transparent; color: var(--text-3); cursor: pointer; transition: background-color 0.15s, color 0.15s;
}
button:hover { background: var(--surface-2); color: var(--text); }
.failed { color: var(--danger); }
.ok { color: var(--success); }
</style>
