<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { DocHeading } from '../../lib/docs';
import { t } from '../../i18n';

/** "On this page": the page's sections, with the one being read highlighted. */
const props = defineProps<{ page: string; headings: DocHeading[] }>();
const active = ref('');

// the last heading above the top quarter of the window is the one being read
function update() {
  const line = Math.max(innerHeight * .25, 128);
  let cur = props.headings[0]?.id ?? '';
  for (const h of props.headings) {
    const el = document.getElementById(h.id);
    if (el && el.getBoundingClientRect().top < line) cur = h.id;
  }
  if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4 && props.headings.length) cur = props.headings[props.headings.length - 1].id;
  active.value = cur;
}
let raf = 0;
const onScroll = () => {
  if (raf) return;
  raf = requestAnimationFrame(() => { raf = 0; update(); });
};
onMounted(() => {
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  update();
});
onBeforeUnmount(() => {
  cancelAnimationFrame(raf);
  removeEventListener('scroll', onScroll);
  removeEventListener('resize', onScroll);
});
watch(() => props.headings, onScroll, { flush: 'post' });
</script>

<template>
  <nav v-if="headings.length" class="toc" :aria-label="t('docs.onThisPage')">
    <h4>{{ t('docs.onThisPage') }}</h4>
    <RouterLink
      v-for="h in headings" :key="h.id" :to="{ path: `/docs/${page}`, hash: `#${h.id}` }"
      v-slot="{ href, navigate }" custom
    >
      <a :href="href" :class="['d' + h.depth, { on: h.id === active }]"
        :aria-current="h.id === active ? 'location' : undefined" @click="navigate">{{ h.text }}</a>
    </RouterLink>
  </nav>
</template>

<style scoped>
.toc { display: grid; grid-template-columns: minmax(0, 1fr); overflow-wrap: anywhere; }
h4 { font-size: 13px; font-weight: 650; color: var(--text); margin: 0 0 14px; }
a {
  position: relative; display: block; padding: 6px 0 6px 14px; border-left: 1px solid var(--border);
  font-size: 13px; line-height: 1.55; color: var(--text-3); transition: color var(--press);
}
a.d3 { padding-left: 28px; }
a:hover { color: var(--text); }
a.on { font-weight: 600; color: var(--brand-text); }
a.on::before { content: ""; position: absolute; left: -1px; top: 4px; bottom: 4px; width: 2px; border-radius: 2px; background: var(--brand); }
</style>
