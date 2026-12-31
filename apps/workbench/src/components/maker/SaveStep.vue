<script setup lang="ts">
import MakerStep from './MakerStep.vue';
import UiButton from '../ui/UiButton.vue';
import CodeBlock from '../ui/CodeBlock.vue';
import { useMaker } from '../../composables/maker';
import { t } from '../../i18n';

const m = useMaker();
</script>

<template>
  <MakerStep id="saveCard" :n="4" :title="t('maker.step4.title')">
    <label for="name" class="name-label">{{ t('maker.step4.name') }}</label>
    <div class="actions">
      <input id="name" v-model="m.name.value" type="text" :placeholder="t('maker.preview.newName')" maxlength="40" />
      <UiButton id="save" variant="primary" icon="check" @click="m.save">{{ t('maker.step4.save') }}</UiButton>
      <UiButton id="download" icon="download" :disabled="m.qaRunning.value" @click="m.download">{{ t('maker.step4.download') }}</UiButton>
    </div>
    <div class="extras">
      <UiButton id="qaRun" icon="grid" variant="soft" :disabled="!m.draft.value || m.qaRunning.value" @click="m.runQa">
        {{ t(m.qaRunning.value ? 'maker.step4.qaRunning' : 'maker.step4.qa') }}
      </UiButton>
      <UiButton id="pushDesktop" icon="monitor" variant="soft" :disabled="!m.draft.value || m.pushingDesktop.value" @click="m.pushToDesktop">
        {{ t(m.pushingDesktop.value ? 'maker.step4.pushing' : 'maker.step4.push') }}
      </UiButton>
    </div>
    <p v-if="m.saveStatusText.value" id="saveStatus" class="status" :class="{ error: m.saveStatus.value.error }" role="status">{{ m.saveStatusText.value }}</p>
    <p v-if="m.pushStatusText.value" id="pushStatus" class="status push-status" :class="{ error: m.pushStatus.value.error }" role="status">{{ m.pushStatusText.value }}</p>
    <div v-if="m.qaReport.value" class="qa-panel">
      <p class="qa-summary" :class="{ bad: !m.qaReport.value.ok }" role="status">
        <strong>{{ t(m.qaReport.value.ok ? 'maker.step4.qaOk' : 'maker.step4.qaBad') }}</strong>
        {{ t('maker.step4.qaMetrics', { clip: m.qaReport.value.borderClipPx, ratio: m.qaReport.value.chinDarkBowlRatio }) }}
        <span v-if="!m.qaReport.value.ok">{{ t('maker.step4.qaAdvice') }}</span>
      </p>
      <div class="qa-grid">
        <figure v-for="c in m.qaReport.value.cells" :key="`${c.yaw},${c.pitch}`" :class="{ bad: c.clipPx > 0 }">
          <img class="checker" :src="c.previewUrl" :alt="t('maker.step4.qaView', { yaw: c.yaw, pitch: c.pitch })" loading="lazy" />
          <figcaption>{{ c.yaw }}° / {{ c.pitch }}°<template v-if="c.clipPx"> · {{ c.clipPx }}px</template></figcaption>
        </figure>
      </div>
    </div>
    <details class="embed">
      <summary>{{ t('maker.step4.embed') }}</summary>
      <p class="hint" v-html="t('maker.step4.embedHint')" />
      <CodeBlock id="embedCode" :code="m.embedCode.value" lang="html" />
    </details>
  </MakerStep>
</template>

<style scoped>
.name-label { color: var(--text-2); font-size: 13px; font-weight: 600; margin-bottom: -9px; }
.actions, .extras { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
#name { flex: 1 1 150px; height: 38px; }
.extras { border-top: 1px solid var(--border); padding-top: 16px; }
.status { font-size: 13.5px; color: var(--success); overflow-wrap: anywhere; }
.status.error { color: var(--danger); }
.embed { min-width: 0; }
.embed summary { color: var(--brand-text); font-size: 14px; font-weight: 550; cursor: pointer; width: fit-content; }
.embed summary:hover { text-decoration: underline; text-underline-offset: 4px; }
.embed .hint { margin: 10px 0; }
.qa-panel { display: grid; gap: 10px; }
.qa-summary { font-size: 13px; color: var(--text-2); }
.qa-summary strong { color: var(--success); margin-right: 6px; }
.qa-summary.bad strong { color: var(--danger); }
.qa-summary span { display: block; }
.qa-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.qa-grid figure { margin: 0; display: grid; gap: 4px; border: 1px solid var(--border); border-radius: 10px; padding: 5px; background: var(--surface); }
.qa-grid figure.bad { border-color: var(--danger); }
.qa-grid img { width: 100%; aspect-ratio: 1; object-fit: contain; border-radius: 5px; }
.qa-grid figcaption { font: 12px/1.4 var(--font-mono); font-variant-numeric: tabular-nums; color: var(--text-2); text-align: center; }
@container (max-width: 540px) {
  #name { flex-basis: 100%; }
  .actions, .extras { gap: 7px; }
  .actions :deep(.btn), .extras :deep(.btn) { flex: 1; padding-inline: 6px; font-size: 13px; }
}
</style>
