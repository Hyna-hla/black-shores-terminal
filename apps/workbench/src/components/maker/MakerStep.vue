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
  min-width: 0; border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 24px 26px 26px;
  background: var(--surface); box-shadow: var(--shadow);
}
h2 { display: flex; align-items: center; gap: 12px; font-size: 19px; font-weight: 650; margin-bottom: 22px; }
.num {
  display: inline-grid; flex: none; place-items: center; width: 32px; height: 28px;
  font: 600 13px/1 var(--font-mono); font-variant-numeric: tabular-nums; color: var(--on-brand);
  border-radius: 8px; background: var(--brand);
}
.body { min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.body :deep(.hint) { color: var(--text-3); font-size: 13px; }
.body :deep(.substeps) { display: grid; grid-template-columns: minmax(0, 1fr); gap: 20px; }
.body :deep(.substep) { min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 7px; }
.body :deep(.substep + .substep) { padding-top: 20px; border-top: 1px solid var(--border); }
.body :deep(.substep h3) { font-size: 15px; font-weight: 650; }
.body :deep(.substep p) { font-size: 14px; color: var(--text-2); line-height: 1.75; }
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
  .step { padding: 19px 17px; }
  h2 { font-size: 17px; margin-bottom: 16px; }
}
</style>
