<script setup lang="ts">
defineProps<{ n?: number; title: string }>();
</script>

<template>
  <section class="step" :class="{ plain: !n }" tabindex="-1">
    <h2><span v-if="n" class="num" aria-hidden="true">{{ String(n).padStart(2, '0') }}</span>{{ title }}</h2>
    <div class="body"><slot /></div>
  </section>
</template>

<style scoped>
.step {
  min-width: 0; border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 22px 24px 24px;
  background: var(--surface); box-shadow: var(--shadow);
}
h2 { display: flex; align-items: center; gap: 11px; font-size: 18px; font-weight: 680; margin-bottom: 19px; }
.num {
  display: inline-grid; flex: none; place-items: center; width: 30px; height: 28px;
  font: 650 14px/1 var(--font-mono); color: var(--brand-text);
  border-radius: var(--radius-sm); background: var(--brand-soft);
}
.body { min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.body :deep(.hint) { color: var(--text-3); font-size: 13px; }
.body :deep(.substeps) { display: grid; grid-template-columns: minmax(0, 1fr); gap: 17px; }
.body :deep(.substep) { min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 7px; }
.body :deep(.substep + .substep) { padding-top: 16px; border-top: 1px solid var(--border); }
.body :deep(.substep h3) { font-size: 15px; font-weight: 650; }
.body :deep(.substep p) { font-size: 13.5px; color: var(--text-2); line-height: 1.7; }
.body :deep(.substep .prompt) { margin-top: 5px; }
.body :deep(.notes) {
  margin: 0; padding: 12px 16px 12px 30px; display: grid; gap: 4px; font-size: 13px;
  background: color-mix(in srgb, var(--accent) 8%, var(--surface)); border-radius: var(--radius-sm); color: var(--text-2);
}
.body :deep(.notes li::marker) { color: var(--accent); }
.body :deep(#status) { color: var(--success); font-size: 13px; overflow-wrap: anywhere; }
.body :deep(#status.busy), .body :deep(#status.hint) { color: var(--brand-text); }
.body :deep(#status.error) { color: var(--danger); }
@container (max-width: 530px) {
  .step { padding: 17px 16px; }
  h2 { font-size: 17px; margin-bottom: 16px; }
}
</style>
