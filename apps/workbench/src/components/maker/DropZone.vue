<script setup lang="ts">
import { ref, watch, onBeforeUnmount } from 'vue';
import Icon from '../ui/Icon.vue';
import { t } from '../../i18n';

/**
 * A picture slot: click to choose, drop a file in, or paste. Can also pick a color off the
 * picture. An optional slot (`clearable`) gets a button to take its picture out again.
 */
const props = defineProps<{ file: Blob | null; tag: string; title: string; picking?: boolean; clearable?: boolean }>();
const emit = defineEmits<{ file: [Blob]; color: [[number, number, number]]; clear: [] }>();

const over = ref(false);
const invalid = ref(false);
const url = ref('');
const img = ref<HTMLImageElement | null>(null);
const input = ref<HTMLInputElement | null>(null);

watch(
  () => props.file,
  (f) => {
    invalid.value = false;
    if (url.value) URL.revokeObjectURL(url.value);
    url.value = f ? URL.createObjectURL(f) : '';
  },
  { immediate: true },
);
onBeforeUnmount(() => url.value && URL.revokeObjectURL(url.value));

function accept(f?: File) {
  invalid.value = !f?.type.startsWith('image/');
  if (f && !invalid.value) emit('file', f);
}
function onChange() {
  const f = input.value?.files?.[0];
  if (f) accept(f);
  if (input.value) input.value.value = '';
}
function onDrop(e: DragEvent) {
  over.value = false;
  const f = [...(e.dataTransfer?.files ?? [])].find((f) => f.type.startsWith('image/'));
  accept(f);
}
function onKey(e: KeyboardEvent) {
  if (e.target !== e.currentTarget || props.picking) return;
  if (e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault();
  input.value?.click();
}

// Skin-color picking: average of a 5×5 patch under the click, in the picture's own pixels.
function onClick(e: MouseEvent) {
  if (!props.picking) return;
  e.preventDefault();
  const im = img.value;
  if (!im || !im.naturalWidth) return;
  const box = im.getBoundingClientRect();
  const s = Math.min(box.width / im.naturalWidth, box.height / im.naturalHeight);
  const x = (e.clientX - box.left - (box.width - im.naturalWidth * s) / 2) / s;
  const y = (e.clientY - box.top - (box.height - im.naturalHeight * s) / 2) / s;
  if (x < 0 || y < 0 || x >= im.naturalWidth || y >= im.naturalHeight) return;
  const c = document.createElement('canvas');
  c.width = c.height = 5;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(im, x - 2, y - 2, 5, 5, 0, 0, 5, 5);
  const d = ctx.getImageData(0, 0, 5, 5).data;
  const avg = [0, 1, 2].map((k) => Math.round([...Array(25)].reduce((a, _, i) => a + d[i * 4 + k], 0) / 25));
  emit('color', avg as [number, number, number]);
}
</script>

<template>
  <label
    class="drop" :class="{ over, filled: !!file, picking, invalid, checker: !!file }"
    tabindex="0" role="button" :aria-label="picking ? t('maker.step3.picking') : title"
    @dragover.prevent="over = true" @dragleave="over = false" @drop.prevent="onDrop" @keydown="onKey" @click="onClick"
  >
    <input ref="input" type="file" accept="image/*" hidden @change="onChange" />
    <img v-show="file" ref="img" :src="url || undefined" alt="" />
    <span class="tag"><Icon name="check" :size="13" />{{ tag }}</span>
    <span v-if="invalid" class="invalid-msg" role="alert">{{ t('maker.step2.invalid') }}</span>
    <button v-if="clearable && file" type="button" class="clear" :aria-label="t('maker.step2.remove')" :title="t('maker.step2.remove')" @click.prevent.stop="emit('clear')">
      <Icon name="x" :size="14" />
    </button>
    <span class="label">
      <span class="ic"><Icon name="upload" :size="18" /></span>
      <b>{{ title }}</b>
    </span>
  </label>
</template>

<style scoped>
.drop {
  position: relative; min-width: 0; width: 100%; aspect-ratio: 1; min-height: 140px;
  border: 1.5px dashed var(--brand-line); border-radius: var(--radius);
  display: grid; place-items: center; text-align: center; cursor: pointer; overflow: hidden;
  color: var(--text-3); font-size: 14px; background-color: var(--bg-soft);
  transition: border-color var(--press), background-color var(--press), box-shadow var(--press);
}
.drop > :not(.clear) { pointer-events: none; }
.drop.filled { border-style: solid; border-color: var(--border-strong); }
.drop:hover, .drop.over { border-color: var(--brand); background-color: var(--brand-soft); }
.drop.over { box-shadow: 0 0 0 3px var(--brand-soft); }
.drop img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
.drop.filled .label { display: none; }
.label { display: grid; justify-items: center; gap: 9px; padding: 9px; }
.ic {
  width: 40px; height: 40px; display: grid; place-items: center; border-radius: 11px;
  background: var(--surface); border: 1px solid var(--border); color: var(--brand-text); box-shadow: var(--shadow-sm);
}
.label b { color: var(--text-2); font-weight: 600; font-size: 13px; line-height: 1.45; }
.tag {
  position: absolute; left: 7px; bottom: 7px; font-size: 12px; background: var(--header-bg); color: var(--text);
  padding: 3px 7px; border-radius: 7px; display: none; gap: 4px; align-items: center;
  border: 1px solid var(--border); box-shadow: var(--shadow-sm);
}
.tag .icon { color: var(--success); }
.drop.filled .tag { display: inline-flex; }
.clear {
  position: absolute; right: 7px; top: 7px; width: 30px; height: 30px; display: grid; place-items: center; padding: 0;
  border: 1px solid var(--border); border-radius: 50%; background: var(--surface); color: var(--text); cursor: pointer;
}
.clear:hover { color: var(--danger); }
.drop.picking { cursor: crosshair; border-color: var(--accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 20%, transparent); }
.drop.picking .tag { display: none; }
.drop.invalid { border-color: var(--danger); }
.invalid-msg { position: absolute; bottom: 0; width: 100%; background: var(--surface); font-size: 12px; color: var(--danger); padding: 4px; }
</style>
