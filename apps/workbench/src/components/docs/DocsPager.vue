<script setup lang="ts">
import { computed } from 'vue';
import Icon from '../ui/Icon.vue';
import { DOC_PAGES, docMeta } from '../../lib/docs';
import { lang, t } from '../../i18n';

/** Previous / next page, in sidebar order. */
const props = defineProps<{ page: string }>();
const i = computed(() => DOC_PAGES.indexOf(props.page));
const link = (p: string | undefined) => (p ? { page: p, title: docMeta(lang.value, p)?.title ?? p } : null);
const prev = computed(() => link(DOC_PAGES[i.value - 1]));
const next = computed(() => link(DOC_PAGES[i.value + 1]));
</script>

<template>
  <nav class="pager" :aria-label="t('docs.pager')">
    <RouterLink v-if="prev" :to="`/docs/${prev.page}`" class="prev">
      <small><Icon name="chevron-left" :size="13" />{{ t('docs.prev') }}</small>
      <span>{{ prev.title }}</span>
    </RouterLink>
    <span v-else class="gap" />
    <RouterLink v-if="next" :to="`/docs/${next.page}`" class="next">
      <small>{{ t('docs.next') }}<Icon name="chevron-right" :size="13" /></small>
      <span>{{ next.title }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.pager { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 42px; padding-top: 26px; border-top: 1px solid var(--border); }
a {
  display: grid; align-content: start; gap: 6px; padding: 15px 18px; border: 1px solid var(--border); border-radius: var(--radius);
  background: var(--surface); box-shadow: var(--shadow-sm); transition: border-color var(--press), background-color var(--press);
}
a:hover { border-color: var(--brand-line); background: var(--brand-soft); }
.next { text-align: right; justify-items: end; }
small { display: inline-flex; align-items: center; gap: 5px; font-size: 12.5px; color: var(--text-3); }
span { font-size: 15px; font-weight: 650; color: var(--brand-text); }
@media (max-width: 520px) { .pager { grid-template-columns: 1fr; gap: 10px; } .gap { display: none; } }
</style>
