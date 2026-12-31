<script setup lang="ts">
import { computed, ref } from 'vue';
import type { SvgLayerRole } from '@omni-bot-pet/maker';
import MakerStep from './MakerStep.vue';
import Icon from '../ui/Icon.vue';
import { useMaker } from '../../composables/maker';
import { t } from '../../i18n';

const m = useMaker();
const over = ref(false);
const input = ref<HTMLInputElement | null>(null);

const ROLES: { key: SvgLayerRole; label: 'backExtra' | 'back' | 'face' | 'eyes' | 'hair' | 'frontExtra' | 'ignore' }[] = [
  { key: 'backExtra', label: 'backExtra' },
  { key: 'back', label: 'back' },
  { key: 'face', label: 'face' },
  { key: 'eyes', label: 'eyes' },
  { key: 'hair', label: 'hair' },
  { key: 'frontExtra', label: 'frontExtra' },
  { key: 'ignore', label: 'ignore' },
];

// Display top-to-bottom (designer layer panel order: top layer first, bottom layer last)
const displayLayers = computed(() => [...m.svgLayers.value].reverse());

function accept(file?: File) {
  if (m.svgParsing.value) return;
  if (file && (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name))) void m.setSvg(file);
  else m.status.value = { key: 'newMaker.step2.invalid', error: true };
}
function onChange() {
  const f = input.value?.files?.[0];
  if (f) accept(f);
  if (input.value) input.value.value = '';
}
function onDrop(e: DragEvent) {
  over.value = false;
  const f = [...(e.dataTransfer?.files ?? [])].find((x) => x.type === 'image/svg+xml' || x.name.toLowerCase().endsWith('.svg'));
  accept(f);
}
function onKey(e: KeyboardEvent) {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault();
  input.value?.click();
}
</script>

<template>
  <MakerStep id="upload" :n="2" :title="t('newMaker.step2.title')">
    <label
      class="svg-drop" role="button" :aria-busy="m.svgParsing.value" :aria-disabled="m.svgParsing.value" :class="{ over, filled: !!m.svgFile.value }" tabindex="0"
      @dragover.prevent="over = true" @dragleave="over = false" @drop.prevent="onDrop" @keydown="onKey"
    >
      <input ref="input" id="svgInput" type="file" :disabled="m.svgParsing.value" accept=".svg,image/svg+xml" hidden @change="onChange" />
      <span class="ic"><Icon :name="m.svgFile.value ? 'layers' : 'upload'" :size="20" /></span>
      <span class="copy">
        <b v-if="m.svgFile.value">{{ m.svgFileName.value }}</b>
        <b v-else>{{ t('newMaker.step2.dropTitle') }}</b>
        <small v-if="m.svgFile.value">{{ t('newMaker.step2.loaded', { n: m.svgLayers.value.length }) }}</small>
        <small v-else>{{ t('newMaker.step2.dropSub') }}</small>
      </span>
      <span v-if="m.svgFile.value" class="replace">{{ t('newMaker.step2.replace') }}</span>
    </label>

    <div v-if="displayLayers.length" class="layer-list">
      <div class="list-head">
        <span>{{ t('newMaker.step2.layersTitle') }}</span>
        <small>{{ t('newMaker.step2.layersHint') }}</small>
      </div>
      <div v-for="l in displayLayers" :key="l.id" class="layer-row" :class="{ ignored: l.role === 'ignore' }" :data-layer-id="l.id">
        <div class="thumb checker"><img :src="l.src" :alt="l.name" /></div>
        <div class="info">
          <span class="name">{{ l.name }}</span>
          <span v-if="l.name.toLowerCase() !== l.id.toLowerCase()" class="lid">{{ l.id }}</span>
        </div>
        <div class="roles" role="group" :aria-label="l.name">
          <button
            v-for="r in ROLES" :key="r.key" type="button"
            class="role" :class="{ on: l.role === r.key, dim: r.key === 'ignore' }"
            :aria-pressed="l.role === r.key"
            @click="m.setSvgRole(l.id, r.key)"
          >
            {{ t(`newMaker.role.${r.label}`) }}
          </button>
        </div>
      </div>
    </div>

    <p v-if="m.statusText.value" id="status" :class="{ error: m.status.value.error, busy: m.building.value || m.svgParsing.value }" role="status">
      {{ m.statusText.value }}
    </p>

    <ul v-if="m.notesText.value.length" id="notes" class="notes">
      <li v-for="n in m.notesText.value" :key="n">{{ n }}</li>
    </ul>
  </MakerStep>
</template>

<style scoped>
.svg-drop {
  display: flex; align-items: center; justify-content: center; gap: 16px; padding: 28px 20px;
  border: 1.5px dashed var(--brand-line); border-radius: var(--radius);
  background: linear-gradient(110deg, color-mix(in srgb, var(--brand-soft) 55%, var(--surface)), var(--bg-soft));
  cursor: pointer; transition: border-color var(--press), box-shadow var(--press);
}
.svg-drop > * { pointer-events: none; }
.svg-drop.filled { border-style: solid; border-color: var(--border); background: var(--bg-soft); padding: 14px; }
.svg-drop:hover, .svg-drop.over { border-color: var(--brand); background: var(--brand-soft); }
.svg-drop.over { box-shadow: 0 0 0 3px var(--brand-soft); }
.svg-drop[aria-busy="true"] { cursor: progress; }
.ic {
  width: 44px; height: 44px; flex: none; display: grid; place-items: center; border-radius: 12px;
  background: var(--surface); border: 1px solid var(--border); color: var(--brand-text); box-shadow: var(--shadow-sm);
}
.svg-drop.filled .ic { color: var(--success); }
.copy { display: grid; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
.filled .copy { flex: 1; }
.copy b { font-size: 14.5px; font-weight: 620; }
.copy small, .list-head small { font-size: 12.5px; color: var(--text-3); }
.replace { flex: none; font-size: 13px; font-weight: 600; color: var(--brand-text); }
.layer-list { display: grid; grid-template-columns: minmax(0, 1fr); }
.list-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 12px; padding: 3px 0 8px; }
.list-head span { font-size: 14px; font-weight: 650; }
.layer-row {
  display: grid; grid-template-columns: 50px minmax(86px, 1fr) minmax(0, 2.75fr); align-items: center;
  gap: 8px 12px; padding: 12px 0; border-top: 1px solid var(--border);
}
.layer-row.ignored .thumb { opacity: .5; }
.layer-row.ignored .name { color: var(--text-3); text-decoration: line-through; }
.thumb { border-radius: var(--radius-sm); overflow: hidden; border: 1px solid var(--border); aspect-ratio: 1; --tile: 11px; }
.thumb img { width: 100%; height: 100%; object-fit: contain; }
.info { display: grid; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
.name { font-size: 13.5px; font-weight: 600; color: var(--text); }
.lid { font: 12px/1.45 var(--font-mono); color: var(--text-3); }
.roles { display: flex; flex-wrap: wrap; gap: 4px; }
.role {
  padding: 4px 8px; min-height: 29px; border-radius: 6px; border: 1px solid var(--border);
  background: var(--surface); color: var(--text-2); font-size: 12px; font-weight: 550;
}
.role:hover { border-color: var(--brand-line); color: var(--brand-text); }
.role.on { background: var(--brand); border-color: var(--brand); color: var(--on-brand); }
.role.on.dim { background: var(--surface-3); border-color: var(--border-strong); color: var(--text); }
@container (max-width: 586px) {
  .layer-row { position: relative; grid-template-columns: 46px minmax(0, 1fr); gap: 10px; }
  .info { padding-right: 52px; }
  .roles { grid-column: 1 / -1; }
  .role { flex: 1 0 auto; padding-inline: 6px; }
  .role.dim { position: absolute; top: 20px; right: 0; }
  .svg-drop { padding: 17px 12px; gap: 10px; }
  .svg-drop.filled { flex-wrap: wrap; }
  .ic { width: 36px; height: 36px; }
}
@container (max-width: 398px) {
  .roles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .role { padding-inline: 3px; }
  .role.dim { padding-inline: 8px; }
}
</style>
