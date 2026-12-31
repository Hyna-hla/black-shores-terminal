<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{ id: string; label: string; min: number; max: number; step: number; display: string }>();
const model = defineModel<number>({ required: true });
const fill = computed(() => ((model.value - props.min) / (props.max - props.min)) * 100 + '%');
</script>

<template>
  <div class="range">
    <label :for="id">{{ label }}</label>
    <input :id="id" v-model.number="model" type="range" :min="min" :max="max" :step="step" :aria-valuetext="display" :style="{ '--fill': fill }" />
    <output :for="id">{{ display }}</output>
  </div>
</template>

<style scoped>
.range {
  display: grid; grid-template-columns: minmax(6.4em, auto) minmax(0, 1fr) 64px;
  gap: 4px 14px; align-items: center; min-width: 0;
}
.range:lang(en) { grid-template-columns: 9em minmax(0, 1fr) 64px; }
label { font-size: 13.5px; line-height: 1.4; color: var(--text-2); }
output {
  border: 1px solid var(--border); border-radius: 6px; text-align: center; color: var(--text);
  background: var(--bg-soft); font: 500 12.5px/26px var(--font-mono); font-variant-numeric: tabular-nums;
}
.range:focus-within output { color: var(--brand-text); border-color: var(--brand-line); background: var(--brand-soft); }
input {
  appearance: none; margin: 0; min-width: 0; height: 28px; background: transparent;
  --rail: linear-gradient(to right, var(--brand) var(--fill), var(--border) var(--fill));
  --knob: 0 1px 4px #0a253c40, 0 0 0 1px var(--brand);
}
input::-webkit-slider-runnable-track { height: 5px; background: var(--rail); border-radius: 10px; }
input::-moz-range-track { height: 5px; background: var(--rail); border-radius: 10px; }
input::-webkit-slider-thumb {
  appearance: none; width: 15px; height: 15px; border-radius: 50%; margin-top: -5px;
  border: 3px solid var(--surface); background: var(--brand); box-shadow: var(--knob);
}
input::-moz-range-thumb { width: 10px; height: 10px; border: 3px solid var(--surface); border-radius: 50%; background: var(--brand); box-shadow: var(--knob); }
input:active, input:hover { --knob: 0 0 0 1px var(--brand), 0 0 0 5px var(--brand-soft); }
@media (max-width: 560px) {
  .range, .range:lang(en) { grid-template-columns: minmax(0, 1fr) 64px; row-gap: 0; }
  input { grid-row: 2; grid-column: 1 / -1; }
}
@media (forced-colors: active) { input { appearance: auto; } }
</style>
