<script setup lang="ts">
import { computed } from 'vue';
import { defaultTweaks } from '../../lib/tweaks';
import UiButton from '../ui/UiButton.vue';
import MakerStep from './MakerStep.vue';
import FaceColorField from './FaceColorField.vue';
import EyeColorField from './EyeColorField.vue';
import SkinColorField from './SkinColorField.vue';
import RangeField from '../ui/RangeField.vue';
import SegmentedControl from '../ui/SegmentedControl.vue';
import { useMaker } from '../../composables/maker';
import { t } from '../../i18n';

const m = useMaker();

function resetSliders() {
  if (m.current.value) Object.assign(m.tweaks, defaultTweaks(m.current.value.base));
}

const eyeStyleOptions = computed(() => [
  { value: 'wuwa' as const, label: t('maker.step3.eyeStyleWuwa') },
  { value: 'solid' as const, label: t('maker.step3.eyeStyleSolid') },
]);
const frontModeOptions = computed(() => [
  { value: 'veil' as const, label: t('maker.step3.frontModeVeil') },
  { value: 'crown' as const, label: t('maker.step3.frontModeCrown') },
]);
</script>

<template>
  <MakerStep id="tune" :n="3" :title="t('maker.step3.title')">
    <div v-if="m.hasEyes.value || m.hasFrontExtra.value" class="modes">
      <div v-if="m.hasEyes.value" class="mode-field">
        <span class="mode-label">{{ t('maker.step3.eyeStyle') }}</span>
        <SegmentedControl v-model="m.eyeStyle.value" :options="eyeStyleOptions" size="sm" :label="t('maker.step3.eyeStyle')" />
      </div>
      <div v-if="m.hasFrontExtra.value" class="mode-field">
        <span class="mode-label">{{ t('maker.step3.frontMode') }}</span>
        <SegmentedControl v-model="m.frontExtraMode.value" :options="frontModeOptions" size="sm" :label="t('maker.step3.frontMode')" />
      </div>
    </div>
    <div v-if="m.canFaceTint.value || m.canTint.value || (m.mode.value === 'classic' && m.files.front && m.files.nofront)" class="colors">
      <FaceColorField v-if="m.canFaceTint.value" />
      <EyeColorField v-if="m.canTint.value" />
      <SkinColorField v-if="(m.mode.value === 'classic' && m.files.front && m.files.nofront)" />
    </div>
    <div class="sliders">
      <div class="heading">
        <h3>{{ t('maker.step3.geometry') }}</h3>
        <UiButton size="sm" variant="ghost" icon="undo" @click="resetSliders">{{ t('maker.step3.resetSliders') }}</UiButton>
      </div>
      <RangeField
        v-for="tw in m.visibleTweaks.value" :id="'tw-' + tw.key" :key="tw.key" v-model="m.tweaks[tw.key]"
        :label="t(`tweak.${tw.key}`)" :min="tw.min" :max="tw.max" :step="tw.step" :display="tw.fmt(m.tweaks[tw.key])"
      />
    </div>
  </MakerStep>
</template>

<style scoped>
.modes { display: flex; flex-wrap: wrap; gap: 14px 26px; }
.mode-field { display: grid; gap: 7px; justify-items: start; min-width: 0; }
.mode-label { font-size: 13px; font-weight: 600; color: var(--text-2); }
.colors { display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr); padding-block: 17px; border-block: 1px solid var(--border); }
.sliders { display: grid; gap: 8px 22px; grid-template-columns: minmax(0, 1fr); }
.heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; grid-column: 1 / -1; }
.heading h3 { font-size: 15px; }
.heading :deep(.btn) { color: var(--brand-text); }
@container (min-width: 614px) {
  .sliders { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 32px; }
  .sliders :deep(.range) { grid-template-columns: minmax(0, 1fr) 62px; row-gap: 1px; }
  .sliders :deep(.range input) { grid-row: 2; grid-column: 1 / -1; }
}
@container (max-width: 480px) {
  .sliders :deep(.range) { grid-template-columns: minmax(0, 1fr) 64px; row-gap: 1px; }
  .sliders :deep(.range input) { grid-row: 2; grid-column: 1 / -1; }
}
</style>
