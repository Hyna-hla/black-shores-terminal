<script setup lang="ts">
import { ref } from 'vue';
import Icon from '../ui/Icon.vue';
import UiButton from '../ui/UiButton.vue';
import UiCard from '../ui/UiCard.vue';
import { saved } from '../../lib/saved';
import { useMaker } from '../../composables/maker';
import { lang, t } from '../../i18n';

/** The avatars saved in this browser: open one to edit it, delete it, or import a .json. */
const m = useMaker();
const file = ref<HTMLInputElement>();
function onImport(e: Event) {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  if (f) m.importFile(f);
  input.value = '';
}
</script>

<template>
  <UiCard id="library" tag="section" class="saved" tabindex="-1">
    <header>
      <h2><Icon name="folder" :size="19" />{{ t('maker.saved.title') }} <small>{{ saved.length }}</small></h2>
      <UiButton size="sm" icon="upload" @click="file?.click()">
        {{ t('maker.saved.import') }}
      </UiButton>
      <input id="importJson" ref="file" type="file" accept=".json,application/json" hidden @change="onImport" />
    </header>
    <ul id="savedList">
      <li v-if="!saved.length" class="empty"><Icon name="boxes" :size="28" />{{ t('maker.saved.empty') }}</li>
      <li v-for="rec in saved" :key="rec.id" data-bot-zone>
        <BotAvatar :pack="rec.pack" />
        <span class="nm">{{ rec.name }}<small>{{ new Date(rec.created).toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en') }}</small></span>
        <UiButton size="sm" variant="soft" icon="pencil" :aria-label="t('maker.saved.edit') + ' ' + rec.name" @click="m.openRecord(rec)">{{ t('maker.saved.edit') }}</UiButton>
        <UiButton size="sm" variant="danger" icon="trash" :aria-label="t('maker.saved.remove') + ' ' + rec.name" @click="m.remove(rec)">{{ t('maker.saved.remove') }}</UiButton>
      </li>
    </ul>
  </UiCard>
</template>

<style scoped>
header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
h2 { display: flex; gap: 9px; align-items: center; font-size: 17px; font-weight: 650; }
h2 small { font: 13px var(--font-mono); font-variant-numeric: tabular-nums; color: var(--text-3); }
h2 .icon, .empty .icon { color: var(--brand-text); }
ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; grid-template-columns: minmax(0, 1fr); }
li { display: grid; grid-template-columns: 46px minmax(0, 1fr) auto auto; align-items: center; gap: 10px; padding: 10px; border-radius: var(--radius); }
li:not(.empty) { border: 1px solid var(--border); background: var(--surface); }
li:not(.empty):hover { background: var(--bg-soft); }
li :deep(bot-avatar) { width: 44px; }
.nm { display: grid; min-width: 0; font-weight: 600; overflow-wrap: anywhere; }
.nm small { color: var(--text-3); font-size: 12px; font-weight: 400; }
.empty { display: flex; gap: 14px; color: var(--text-3); padding: 20px; font-size: 13.5px; border: 1px dashed var(--border-strong); background: var(--bg-soft); }
@container (max-width: 440px) {
  li:not(.empty) { display: flex; flex-wrap: wrap; }
  .nm { flex: 1 1 calc(100% - 60px); }
  .empty { padding: 14px; }
}
</style>
