<script setup lang="ts">
import { DOC_GROUPS, docMeta } from '../../lib/docs';
import { lang, t } from '../../i18n';

defineProps<{ page: string }>();
defineEmits<{ navigate: [] }>();
const title = (p: string) => docMeta(lang.value, p)?.title ?? p;
</script>

<template>
  <nav class="side" :aria-label="t('docs.menu')">
    <div v-for="g in DOC_GROUPS" :key="g.title" class="group">
      <h4>{{ t(g.title) }}</h4>
      <RouterLink
        v-for="p in g.pages" :key="p" :to="`/docs/${p}`" :class="{ on: p === page }" :aria-current="p === page ? 'page' : undefined"
        @click="$emit('navigate')"
      >{{ title(p) }}</RouterLink>
    </div>
  </nav>
</template>

<style scoped>
.side { display: grid; gap: 28px; }
.group { display: grid; gap: 3px; }
h4 { font-size: 12.5px; font-weight: 650; letter-spacing: .07em; text-transform: uppercase; color: var(--text-3); margin: 0 0 7px 13px; }
a {
  display: block; position: relative; padding: 8px 13px; border-radius: var(--radius-sm); font-size: 14px;
  line-height: 1.55; color: var(--text-2); transition: color var(--press), background-color var(--press);
}
a:hover { color: var(--text); background: var(--surface-2); }
a.on { color: var(--brand-text); background: var(--brand-soft); font-weight: 650; }
a.on::before { content: ""; position: absolute; inset: 10px auto 10px 0; width: 3px; border-radius: 2px; background: var(--brand); }
</style>
