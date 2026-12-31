<script setup lang="ts">
import { ref } from 'vue';
import type { AvatarAction } from '@omni-bot-pet/avatar-core';
import { BotAvatar } from '@omni-bot-pet/vue';
import AvatarStage, { type StageBackdrop } from '../avatar/AvatarStage.vue';
import ActionBar from '../avatar/ActionBar.vue';
import ChatRow from '../avatar/ChatRow.vue';
import UiBadge from '../ui/UiBadge.vue';
import Icon from '../ui/Icon.vue';
import LayerGrid from './LayerGrid.vue';
import { rinProps } from '../../lib/rin';
import { useMaker } from '../../composables/maker';
import { t } from '../../i18n';

defineEmits<{ jump: [id: string] }>();
const m = useMaker();
const big = ref<InstanceType<typeof BotAvatar> | null>(null);
const bar = ref<InstanceType<typeof ActionBar>>();
const backdrops = ['checker', 'light', 'dark'] as const;
const backdrop = ref<StageBackdrop>('default');
const cycle: AvatarAction[] = ['wink', 'happy', 'nod', 'starry', 'curious'];
let index = 0;
function play() { bar.value?.trigger(cycle[index++ % cycle.length]); }
</script>

<template>
  <aside class="preview" :aria-label="t('maker.preview.label')">
    <AvatarStage :backdrop="backdrop">
      <template #header>
        <h2><i />{{ t('maker.preview.label') }}</h2>
        <div class="backdrops" role="group" :aria-label="t('home.play.backdrop')">
          <button v-for="bg in backdrops" :key="bg" type="button" :class="bg"
            :aria-label="t(`home.play.backdrops.${bg}`)" :title="t(`home.play.backdrops.${bg}`)"
            :aria-pressed="backdrop === bg" @click="backdrop = backdrop === bg ? 'default' : bg"><span /></button>
        </div>
      </template>
      <button type="button" class="poke" :aria-label="m.displayName.value + ' · ' + t('common.actions')" @click="play">
        <BotAvatar v-if="m.draft.value" id="big" ref="big" :pack="m.draft.value" track="page" />
        <BotAvatar v-else id="big" ref="big" v-bind="rinProps" track="page" />
      </button>
      <template #footer>
        <p id="stageText" class="caption">
          <template v-if="!m.current.value">{{ t('maker.preview.sample') }}</template>
          <template v-else>
            <span>{{ m.displayName.value }}</span>
            <UiBadge v-if="!m.isSaved.value" tone="warn">{{ t('maker.preview.unsaved') }}</UiBadge>
          </template>
        </p>
        <ActionBar ref="bar" :target="big" center />
      </template>
    </AvatarStage>
    <div v-if="m.layers.value.length" class="layers-card">
      <h3><Icon name="layers" :size="15" />{{ t('maker.preview.layers') }} <small>{{ m.layers.value.length }} / 6</small></h3>
      <LayerGrid :layers="m.layers.value" />
    </div>
    <div class="row-card">
      <ChatRow :name="m.displayName.value" :text="t('maker.preview.rowSub')" size="sm">
        <template #avatar>
          <BotAvatar v-if="m.draft.value" id="small" :pack="m.draft.value" />
          <BotAvatar v-else id="small" v-bind="rinProps" />
        </template>
      </ChatRow>
    </div>
    <nav v-if="m.current.value" class="jumps" :aria-label="t('maker.title')">
      <button type="button" @click="$emit('jump', 'tune')"><Icon name="sliders" :size="14" />{{ t('maker.jumpTune') }}</button>
      <button type="button" @click="$emit('jump', 'saveCard')"><Icon name="download" :size="14" />{{ t('maker.jumpSave') }}</button>
    </nav>
  </aside>
</template>

<style scoped>
.preview {
  position: sticky; top: calc(var(--header-h) + 16px); min-width: 0; display: grid; align-content: start;
  grid-template-columns: minmax(0, 1fr); gap: 14px; max-height: calc(100dvh - var(--header-h) - 26px);
  overflow-y: auto; padding: 5px; margin: -5px; scroll-padding-block: 6px;
}
.preview:has(.layers-card) { gap: 12px; }
.preview :deep(.stage-head) { padding: 11px 17px; }
.preview :deep(.content) { min-height: 0; padding: 24px 10px; }
.preview :deep(.footer) { padding: 13px 15px 16px; gap: 12px; }
h2, h3, .backdrops, .jumps, .jumps button { display: flex; align-items: center; gap: 8px; }
h2 { font-size: 15px; font-weight: 620; }
h2 i { width: 7px; height: 7px; border-radius: 50%; background: var(--stage-live); margin-right: 1px; }
.backdrops { gap: 4px; }
.backdrops button {
  width: 30px; height: 30px; background: transparent; padding: 5px;
  border: 1px solid transparent; border-radius: 8px;
}
.backdrops button:hover { background: var(--stage-active); }
.backdrops button[aria-pressed="true"] { border-color: var(--stage-accent); }
.backdrops button:focus-visible, .poke:focus-visible { outline-color: var(--stage-focus); }
.backdrops span { display: block; width: 100%; height: 100%; border-radius: 5px; box-shadow: inset 0 0 0 1px rgb(125 128 136 / 52%); }
.backdrops .light > span { background: #eff0f2; }
.backdrops .dark > span { background: #1d1e21; }
.backdrops .checker > span { background: repeating-conic-gradient(#a8abb1 0 25%, #eeeff1 0 50%) 0 0 / 9px 9px; }
.poke { padding: 0; border: 0; border-radius: 50%; background: none; display: grid; }
.preview :deep(#big) { width: clamp(146px, 25vh, 222px); }
.caption {
  display: flex; align-items: center; flex-wrap: wrap; justify-content: center; gap: 6px 10px;
  text-align: center; font-size: 13px; font-weight: 550; color: var(--stage-ink); overflow-wrap: anywhere;
}
.caption :deep(.warn) { background: var(--stage-chip); border-color: var(--stage-stroke); color: var(--stage-secondary); }
.row-card, .layers-card {
  border: 1px solid var(--border); border-radius: var(--radius-lg); background: var(--surface);
  padding: 4px; box-shadow: var(--shadow-sm);
}
.layers-card { padding: 14px 16px 16px; display: grid; gap: 12px; grid-template-columns: minmax(0, 1fr); container-type: inline-size; }
h3 { font-size: 14px; font-weight: 600; }
h3 .icon { color: var(--text-2); }
h3 small { margin-left: auto; color: var(--text-3); font: 12.5px var(--font-mono); font-variant-numeric: tabular-nums; }
.jumps { justify-content: center; flex-wrap: wrap; gap: 6px 12px; }
.jumps button {
  min-height: 34px; padding: 5px 9px; border-radius: var(--radius-sm); background: none;
  border: 0; color: var(--brand-text); font-size: 13px; font-weight: 550;
}
.jumps button:hover { background: var(--surface-2); }
@media (min-width: 741px) and (max-width: 960px) {
  .preview :deep(#big) { width: clamp(146px, 21vw, 192px); }
  .preview :deep(.stage-head) { padding: 9px 13px; }
  .preview :deep(.footer) { padding: 11px; gap: 9px; }
  .jumps { gap: 5px; }
  .jumps button { padding-inline: 5px; }
}
@media (min-width: 741px) and (max-height: 860px) {
  .preview { gap: 10px; }
  .preview:has(.layers-card) {
    top: calc(var(--header-h) + 10px); max-height: calc(100dvh - var(--header-h) - 16px); gap: 8px;
  }
  .preview:has(.layers-card) .row-card { padding: 2px; }
  .preview:has(.layers-card) :deep(.row) { padding-block: 6px; }
  .preview :deep(.content) { padding-block: 16px; }
  .preview:has(.layers-card) :deep(.content) { padding-block: 12px; }
  .preview:has(.layers-card) :deep(#big) { width: clamp(138px, 21vh, 180px); }
  .preview:has(.layers-card) :deep(.footer) { padding-block: 10px; gap: 7px; }
  .layers-card { gap: 9px; padding: 10px 12px; }
}
@media (min-width: 741px) and (max-height: 740px) {
  .preview:has(.layers-card) { gap: 7px; }
  .preview:has(.layers-card) :deep(#big) { width: 138px; }
  .preview:has(.layers-card) :deep(.act-chip) { min-height: 44px; padding-block: 3px; gap: 2px; }
}
@media (max-width: 740px) {
  .preview { position: static; max-height: none; overflow: visible; }
  .preview :deep(#big) { width: min(43vw, 182px); }
}
</style>
