<script setup lang="ts">
import { prompts } from '@omni-bot-pet/maker';
import MakerStep from './MakerStep.vue';
import PromptBox from './PromptBox.vue';
import { t } from '../../i18n';
</script>

<template>
  <MakerStep :n="1" :title="t('maker.step1.title')">
    <div class="substeps">
      <div class="substep">
        <h3>{{ t('maker.step1.sub1Title') }}</h3>
        <p v-html="t('maker.step1.intro')" />
        <PromptBox :text="prompts.front" :label="t('maker.step1.copy1')" size="sm" spread />
      </div>

      <div class="substep">
        <h3>{{ t('maker.step1.sub2Title') }}</h3>
        <p v-html="t('maker.step1.then')" />
        <PromptBox :text="prompts.noFrontHair" :label="t('maker.step1.copy2')" size="sm" spread />
      </div>

      <div class="substep optional">
        <h3>{{ t('maker.step1.sub3Title') }}</h3>
        <p v-html="t('maker.step1.optional')" />
        <PromptBox :text="prompts.recolor" :label="t('maker.step1.copy3')" size="sm" variant="secondary" spread />
      </div>
    </div>

    <details>
      <summary>{{ t('maker.step1.tips') }}</summary>
      <ul class="tips">
        <li v-html="t('maker.step1.tip1')" />
        <li v-html="t('maker.step1.tip2')" />
        <li v-html="t('maker.step1.tip3')" />
      </ul>
    </details>
  </MakerStep>
</template>

<style scoped>
details { padding-top: 12px; border-top: 1px solid var(--border); color: var(--text-2); font-size: 13px; }
summary { cursor: pointer; font-weight: 600; color: var(--brand-text); }
.tips { margin: 10px 0 0; padding-left: 20px; display: grid; gap: 8px; line-height: 1.8; }
.tips li::marker { color: var(--brand-text); }
</style>
