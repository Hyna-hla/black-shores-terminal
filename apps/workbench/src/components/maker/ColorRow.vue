<script setup lang="ts">
/**
 * One row of the Maker's color card, the same for every color: a label, a swatch, what the
 * color is (detected or picked by hand), then the buttons (default slot). Optional hint below.
 * Two colors (eyes of two colors: left, right) split the swatch down the middle.
 */
import { computed } from 'vue';

const props = defineProps<{ label: string; color: string | [string, string]; status: string; swatchId?: string; statusId?: string }>();
const bg = computed(() => (typeof props.color === 'string' ? props.color : `linear-gradient(90deg, ${props.color[0]} 50%, ${props.color[1]} 50%)`));
const named = computed(() => (typeof props.color === 'string' ? props.color : props.color.join(' / ')));
</script>

<template>
  <div class="row" :class="{ 'has-hint': $slots.hint }">
    <span class="label">{{ label }}<code v-if="named.startsWith('#')">{{ named }}</code></span>
    <span :id="swatchId" class="swatch" :style="{ background: bg }" role="img" :aria-label="`${label}: ${named}`" />
    <span :id="statusId" class="status" aria-live="polite">{{ status }}</span>
    <span class="actions"><slot /></span>
    <p v-if="$slots.hint" class="hint"><slot name="hint" /></p>
  </div>
</template>

<style scoped>
.row {
  display: grid; align-items: center; gap: 4px 12px;
  grid-template-columns: 34px minmax(0, 1fr) auto;
  grid-template-areas: 'swatch label actions' 'swatch status actions';
}
.row.has-hint { grid-template-areas: 'swatch label actions' 'swatch status actions' '. hint hint'; }
.label { grid-area: label; color: var(--text); font-weight: 600; font-size: 14px; }
.label code { margin-left: 8px; font: 450 12.5px/1.4 var(--font-mono); font-variant-numeric: tabular-nums; color: var(--text-2); background: none; border: 0; padding: 0; text-transform: uppercase; }
.swatch {
  grid-area: swatch; width: 32px; height: 32px; border-radius: 10px;
  border: 2px solid var(--surface); box-shadow: 0 0 0 1px var(--border-strong), var(--shadow-sm);
}
.status { grid-area: status; font-size: 12.5px; color: var(--text-3); }
.actions { grid-area: actions; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; max-width: 300px; }
.hint { grid-area: hint; margin: 2px 0 0; }
@container (max-width: 570px) {
  .row { grid-template-columns: 34px minmax(0, 1fr); grid-template-areas: 'swatch label' 'swatch status' '. actions'; }
  .row.has-hint { grid-template-areas: 'swatch label' 'swatch status' '. actions' '. hint'; }
  .actions { justify-content: flex-start; margin-top: 5px; }
}
</style>
