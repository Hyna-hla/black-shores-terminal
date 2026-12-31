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
  position: sticky; top: calc(var(--header-h) + 14px); min-width: 0; display: grid;
  grid-template-columns: minmax(0, 1fr); gap: 12px; max-height: calc(100dvh - var(--header-h) - 26px);
  overflow-y: auto; padding: 3px; margin: -3px;
}
.preview :deep(.stage-head) { padding: 10px 16px; }
.preview :deep(.content) { min-height: 0; padding: 20px 10px; }
.preview :deep(.footer) { padding: 12px 14px 14px; gap: 10px; }
.preview :deep(.acts:lang(zh-CN)) { max-width: 366px; }
.preview :deep(.act-chip) { padding: 4px 7px; min-height: 31px; }
h2, h3, .backdrops, .jumps, .jumps button { display: flex; align-items: center; gap: 8px; }
h2 { font-size: 15px; }
h2 i { width: 7px; height: 7px; border-radius: 50%; background: #13bd91; box-shadow: 0 0 0 4px #13bd9124; margin: 0 2px; }
.backdrops { gap: 4px; }
.backdrops button { width: 28px; height: 28px; background: transparent; padding: 4px; border: 1px solid transparent; border-radius: 7px; }
.backdrops button:hover { background: var(--stage-chip); }
.backdrops button[aria-pressed="true"] { border-color: var(--stage-accent); }
.backdrops button:focus-visible, .poke:focus-visible { outline-color: var(--stage-accent); }
.backdrops span { display: block; width: 100%; height: 100%; border-radius: 4px; box-shadow: inset 0 0 0 1px #7390ac91; }
.backdrops .light > span { background: #f5faff; }
.backdrops .dark > span { background: #172d4e; }
.backdrops .checker > span { background: repeating-conic-gradient(#a4b6ca 0 25%, #f5f8ff 0 50%) 0 0 / 9px 9px; }
.poke { padding: 0; border: 0; border-radius: 50%; background: none; display: grid; }
.preview :deep(#big) { width: clamp(146px, 25vh, 222px); }
.caption {
  display: flex; align-items: center; flex-wrap: wrap; justify-content: center; gap: 6px 10px;
  text-align: center; font-size: 13px; font-weight: 600; color: var(--stage-ink); overflow-wrap: anywhere;
}
.caption :deep(.warn) { background: var(--stage-chip); border-color: var(--stage-stroke); color: var(--stage-secondary); }
.row-card, .layers-card { border: 1px solid var(--border); border-radius: var(--radius-lg); background: var(--surface); padding: 4px; }
.layers-card { padding: 12px 14px; display: grid; gap: 10px; }
h3 { font-size: 13px; font-weight: 650; }
h3 .icon { color: var(--brand-text); }
h3 small { margin-left: auto; color: var(--text-3); font: 12px var(--font-mono); }
.jumps { justify-content: center; gap: 12px; }
.jumps button { padding: 5px; background: none; border: 0; color: var(--brand-text); font-size: 13px; font-weight: 600; }
.jumps button:hover { text-decoration: underline; text-underline-offset: 3px; }
@media (min-width: 741px) and (max-height: 860px) {
  .preview:has(.layers-card) { gap: 9px; }
  .preview:has(.layers-card) :deep(.content) { padding-block: 14px; }
  .preview:has(.layers-card) :deep(#big) { width: clamp(146px, 22vh, 185px); }
  .preview:has(.layers-card) :deep(.footer) { padding-block: 10px; gap: 7px; }
}
@media (min-width: 741px) and (max-width: 960px) {
  .preview :deep(#big) { width: clamp(146px, 21vw, 192px); }
  .preview :deep(.act-chip) { padding-inline: 5px; gap: 3px; }
}
@media (max-width: 740px) {
  .preview { position: static; max-height: none; overflow: visible; }
  .preview :deep(#big) { width: min(43vw, 182px); }
}
</style>
