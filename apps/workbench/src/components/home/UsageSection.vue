<script setup lang="ts">
import { ref } from 'vue';
import SectionHeading from '../ui/SectionHeading.vue';
import SegmentedControl from '../ui/SegmentedControl.vue';
import CodePill from '../ui/CodePill.vue';
import CodeBlock from '../ui/CodeBlock.vue';
import UiButton from '../ui/UiButton.vue';
import vue from '../../content/usage-vue.md';
import react from '../../content/usage-react.md';
import html from '../../content/usage-html.md';
import { t } from '../../i18n';

const SNIPPETS = { vue: vue.html, react: react.html, html: html.html };
const fw = ref<keyof typeof SNIPPETS>('vue');
const options = [
  { value: 'vue' as const, label: 'Vue 3' },
  { value: 'react' as const, label: 'React' },
  { value: 'html' as const, label: 'HTML' },
];
</script>

<template>
  <section class="section">
    <div class="container grid">
      <div class="text">
        <SectionHeading :title="t('home.usage.title')" :lead="t('home.usage.lead')" />
        <CodePill code='<bot-avatar pack="mika.json" track="page"></bot-avatar>' />
        <UiButton to="/docs/getting-started" icon="book" icon-right="arrow-right">{{ t('home.usage.more') }}</UiButton>
      </div>
      <div class="code">
        <SegmentedControl v-model="fw" :options="options" :label="t('home.usage.framework')" />
        <CodeBlock :key="fw" :html="SNIPPETS[fw]" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.section { padding: clamp(40px, 5vw, 72px) 0; border-block: 1px solid var(--border); background: var(--glass); }
.grid { display: grid; grid-template-columns: minmax(0, 0.92fr) minmax(0, 1fr); gap: 56px; align-items: center; }
.text { display: grid; min-width: 0; grid-template-columns: minmax(0, 1fr); gap: 24px; justify-items: start; }
.code { display: grid; min-width: 0; grid-template-columns: minmax(0, 1fr); gap: 12px; justify-items: start; }
.code :deep(.code-block) { box-shadow: var(--shadow); }
.code > :last-child { width: 100%; }
.code :deep(pre) { min-height: 230px; padding: 18px; font-size: 13px; }
@media (max-width: 900px) {
  .grid { grid-template-columns: minmax(0, 1fr); gap: 32px; }
  .code :deep(pre) { min-height: 0; }
}
</style>
