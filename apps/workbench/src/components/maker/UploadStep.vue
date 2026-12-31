<script setup lang="ts">
import MakerStep from './MakerStep.vue';
import DropZone from './DropZone.vue';
import UiButton from '../ui/UiButton.vue';
import { useMaker } from '../../composables/maker';
import { t } from '../../i18n';

const m = useMaker();
</script>

<template>
  <MakerStep id="upload" :n="2" :title="t('maker.step2.title')">
    <p class="hint">{{ t('maker.step2.paste') }}</p>
    <div class="drops">
      <DropZone
        data-slot="front" :file="m.files.front" :tag="t('maker.step2.frontTag')" :title="t('maker.step2.front')" :picking="m.picking.value"
        @file="m.setFile('front', $event)" @color="m.pickedSkin"
      />
      <DropZone data-slot="nofront" :file="m.files.nofront" :tag="t('maker.step2.nofrontTag')" :title="t('maker.step2.nofront')" @file="m.setFile('nofront', $event)" />
      <DropZone
        data-slot="recolor" :file="m.files.recolor" :tag="t('maker.step2.recolorTag')" :title="t('maker.step2.recolor')" clearable
        @file="m.setFile('recolor', $event)" @clear="m.setFile('recolor', null)"
      />
    </div>
    <div class="actions">
      <UiButton id="build" variant="primary" icon="sparkles" :disabled="!m.canBuild.value || m.building.value" @click="m.build()">{{ t('maker.step2.build') }}</UiButton>
      <span v-if="m.stale.value && !m.building.value" id="status" class="hint" role="status">{{ t(m.current.value ? 'maker.step2.changed' : 'maker.step2.ready') }}</span>
      <span v-else id="status" :class="{ error: m.status.value.error, busy: m.building.value }" role="status">{{ m.statusText.value }}</span>
    </div>
    <ul v-if="m.notesText.value.length" id="notes" class="notes">
      <li v-for="n in m.notesText.value" :key="n">{{ n }}</li>
    </ul>
  </MakerStep>
</template>

<style scoped>
.drops { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; }
@container (max-width: 520px) {
  .drops { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }
  .drops :deep(.drop:last-child:not(.filled)) { grid-column: 1 / -1; aspect-ratio: auto; min-height: 104px; }
}
</style>
