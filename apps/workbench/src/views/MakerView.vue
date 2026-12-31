<script setup lang="ts">
import { computed } from 'vue';
import NewPromptStep from '../components/maker/NewPromptStep.vue';
import NewUploadStep from '../components/maker/NewUploadStep.vue';
import PromptStep from '../components/maker/PromptStep.vue';
import UploadStep from '../components/maker/UploadStep.vue';
import TuneStep from '../components/maker/TuneStep.vue';
import SaveStep from '../components/maker/SaveStep.vue';
import SavedAvatars from '../components/maker/SavedAvatars.vue';
import MakerPreview from '../components/maker/MakerPreview.vue';
import SegmentedControl from '../components/ui/SegmentedControl.vue';
import UiButton from '../components/ui/UiButton.vue';
import Icon from '../components/ui/Icon.vue';
import { createMaker, provideMaker, type MakerMode } from '../composables/maker';
import { t } from '../i18n';

const maker = createMaker('svg');
provideMaker(maker);
const modeOptions = computed<{ value: MakerMode; label: string }[]>(() => [
  { value: 'svg', label: t('maker.modeSvg') },
  { value: 'classic', label: t('maker.modeClassic') },
]);
function jump(id: string) {
  const target = document.getElementById(id);
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
</script>

<template>
  <div class="container page">
    <header class="mast">
      <div>
        <h1>{{ t('maker.title') }}</h1>
        <p class="privacy"><Icon name="lock" :size="14" />{{ t('maker.privacy') }}</p>
      </div>
      <div class="links">
        <UiButton size="sm" icon="folder" @click="jump('library')">{{ t('maker.saved.title') }}</UiButton>
        <UiButton to="/docs/maker" size="sm" icon="book" icon-right="arrow-right">{{ t('maker.docs') }}</UiButton>
      </div>
    </header>

    <div class="layout">
      <div class="steps">
        <div class="mode-panel">
          <div class="meta">
            <SegmentedControl v-model="maker.mode.value" :options="modeOptions" :label="t('maker.modeLabel')" />
            <button type="button" class="jump" @click="jump('upload')">{{ t('maker.skip') }} <Icon name="arrow-down" :size="15" /></button>
          </div>
          <p class="lead">{{ t(maker.mode.value === 'svg' ? 'newMaker.lead' : 'maker.lead') }}</p>
        </div>
        <template v-if="maker.mode.value === 'svg'">
          <NewPromptStep />
          <NewUploadStep />
        </template>
        <template v-else>
          <PromptStep />
          <UploadStep />
        </template>
        <template v-if="maker.current.value">
          <TuneStep />
          <SaveStep />
        </template>
        <SavedAvatars />
      </div>
      <MakerPreview @jump="jump" />
    </div>
  </div>
</template>

<style scoped>
.page { padding-top: 40px; padding-bottom: 72px; }
.mast, .links, .meta, .privacy, .jump { display: flex; align-items: center; flex-wrap: wrap; }
.mast, .meta { justify-content: space-between; gap: 12px; }
.mast { margin-bottom: 30px; }
h1 { font-size: clamp(28px, 2.8vw, 36px); font-weight: 680; }
.privacy { margin-top: 7px; gap: 6px; color: var(--text-3); font-size: 13px; }
.links { gap: 10px; }
.links :deep(.btn) { min-height: 37px; }
.layout { display: grid; grid-template-columns: minmax(0, 1.58fr) minmax(370px, 1fr); gap: 28px; align-items: start; }
.steps { min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; container-type: inline-size; }
.steps :deep(section[tabindex="-1"]:focus-visible) { outline-offset: 4px; }
.mode-panel { display: grid; gap: 12px; padding-bottom: 2px; }
.meta :deep(.seg button) { min-height: 34px; padding-inline: 20px; font-size: 14px; }
.lead { color: var(--text-2); font-size: 14px; }
.jump { gap: 6px; background: none; border: 0; color: var(--brand-text); font-size: 13.5px; font-weight: 550; padding: 7px 4px; border-radius: 6px; }
.jump:hover { text-decoration: underline; text-underline-offset: 4px; }
@media (max-width: 1040px) {
  .layout { grid-template-columns: minmax(0, 1.45fr) minmax(290px, 1fr); gap: 16px; }
  .page { padding-top: 26px; }
  .meta { gap: 6px; }
  .meta :deep(.seg button) { padding-inline: 13px; }
  .mast { margin-bottom: 23px; }
}
@media (max-width: 740px) {
  .layout { grid-template-columns: minmax(0, 1fr); gap: 18px; }
  .layout > :deep(.preview) { order: -1; }
  .mast { gap: 16px; margin-bottom: 18px; }
  .links { gap: 8px; }
  .steps { gap: 14px; }
  .page { padding-block: 22px 40px; }
}
</style>
