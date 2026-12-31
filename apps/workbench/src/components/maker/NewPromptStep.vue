<script setup lang="ts">
import { computed, ref } from 'vue';
import { prompts } from '@omni-bot-pet/maker';
import type { AvatarPresetId } from '@omni-bot-pet/roster';
import { moveChoice } from '../../composables/choice';
import MakerStep from './MakerStep.vue';
import PromptBox from './PromptBox.vue';
import { lang, t } from '../../i18n';

const PRESET_OPTIONS: { id: AvatarPresetId; zh: string; en: string; noteZh: string; noteEn: string }[] = [
  { id: 'veil-drape', zh: '头纱披垂', en: 'Veil Drape', noteZh: '薄纱半透头饰置于 frontExtra，veil 模式柔和随摆。', noteEn: 'Translucent veil on frontExtra using soft veil sway mode.' },
  { id: 'short-no-locks', zh: '利落短发', en: 'Short (No Locks)', noteZh: '短发角色禁用垂落侧发摆动，耳侧发丝保留在 back 层。', noteEn: 'Short-haired preset keeping ear-side hair on back with zero lock swing.' },
  { id: 'spiral-locks', zh: '双侧螺旋发', en: 'Spiral Locks', noteZh: '经典双侧贴颊螺旋发束，hair 层独立随物理晃动。', noteEn: 'Classic cheek-framing side locks swinging smoothly on hair layer.' },
  { id: 'tall-ponytail', zh: '高马尾 / 光环', en: 'Tall Ponytail / Halo', noteZh: '脑后高马尾与悬浮光环独立放在 backExtra（unlit）。', noteEn: 'High ponytail and floating halo isolated on unlit backExtra.' },
  { id: 'tall-bun', zh: '高髻 / 长簪', en: 'Tall Bun / Hairpin', noteZh: '盘发高髻与长发簪/飘带分层，防止转身穿透。', noteEn: 'Top bun and protruding hairpin separated on backExtra.' },
  { id: 'hat-crown', zh: '礼帽 / 帽冠', en: 'Hat / Crown', noteZh: '帽檐与帽饰整体置于 frontExtra（crown 锚定模式）。', noteEn: 'Full hat brim & ornaments anchored on frontExtra crown mode.' },
  { id: 'twin-tails', zh: '双马尾', en: 'Twin Tails', noteZh: '双马尾主轮廓保留在 back，飘带或发结分到 extra 层。', noteEn: 'Twin-tail silhouettes on back with ribbons/bows on extra layers.' },
  { id: 'beast-ears', zh: '兽耳 / 龙角', en: 'Beast Ears / Horns', noteZh: '头顶兽耳与角饰置于 frontExtra，确保正侧视角遮挡自然。', noteEn: 'Animal ears and horns isolated on frontExtra for natural occlusion.' },
];

// Silhouettes show which part of the head the prompt is designed for.
const marks: Record<AvatarPresetId, string> = {
  'veil-drape': 'M4 23c3-7 0-18 10-18s7 11 10 18l-4-1m-12 0-4 1M9 11q5-5 10 0',
  'short-no-locks': 'M6 19v-6a8 8 0 1 1 16 0v6l-3-2M7 13q5 0 7-5 2 5 7 5',
  'spiral-locks': 'M8 12a6 6 0 1 1 12 0M8 11q-7 5-1 7t-1 5m14-12q7 5 1 7t1 5M9 12l5-4 5 4',
  'tall-ponytail': 'M7 14q0-8 7-8t7 8M10 8q-5-6-7 0c-2 5 3 8 0 12 5-1 5-7 4-9M11 3h8',
  'tall-bun': 'M7 14q0-6 7-6t7 6M10 8a4 4 0 1 1 8 0M5 6l18-3M20 4v5',
  'hat-crown': 'M3 12q11-3 22 0M8 10l1-6q5 2 10 0l1 6m-11-2h10M19 8l4-5',
  'twin-tails': 'M8 12a6 6 0 0 1 12 0M7 10C1 4 1 13 3 21q4-2 3-8m15-3c6-6 6 3 4 11q-4-2-3-8',
  'beast-ears': 'M7 14 6 4l6 4q2-1 4 0l6-4-1 10M9 13l5-3 5 3',
};

const selectedPreset = ref<AvatarPresetId>('spiral-locks');
const activePreset = computed(() => PRESET_OPTIONS.find((p) => p.id === selectedPreset.value) ?? PRESET_OPTIONS[0]);

const frontPrompt = computed(() => {
  const base = prompts.svg.front;
  const note = lang.value === 'zh' ? activePreset.value.noteZh : activePreset.value.noteEn;
  return `${base}\n\n[Rig Preset: ${activePreset.value.id}] ${note}`;
});
</script>

<template>
  <MakerStep :n="1" :title="t('newMaker.step1.title')">
    <div class="substeps">
      <div class="substep">
        <h3>{{ t('newMaker.step1.presets') }}</h3>
        <div class="preset-pills" role="radiogroup" :aria-label="t('newMaker.step1.presets')" @keydown="moveChoice">
          <button
            v-for="p in PRESET_OPTIONS"
            :key="p.id"
            type="button"
            role="radio"
            class="preset-pill"
            :class="{ on: selectedPreset === p.id }"
            :data-preset-id="p.id"
            :aria-checked="selectedPreset === p.id" :tabindex="selectedPreset === p.id ? 0 : -1"
            @click="selectedPreset = p.id"
          >
            <svg aria-hidden="true" width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6">
              <path d="M8 13v3a6 6 0 0 0 12 0v-3" opacity=".65" />
              <path d="M12 15v1m4-1v1" stroke-width="2" />
              <path :d="marks[p.id]" />
            </svg>
            <span>{{ lang === 'zh' ? p.zh : p.en }}</span>
          </button>
        </div>
        <p class="preset-note" aria-live="polite">{{ lang === 'zh' ? activePreset.noteZh : activePreset.noteEn }}</p>
      </div>

      <div class="substep">
        <h3>{{ t('newMaker.step1.sub1Title') }}</h3>
        <p v-html="t('newMaker.step1.sub1Desc')" />
        <PromptBox :text="frontPrompt" :label="t('newMaker.step1.copy1')" size="sm" spread />
      </div>

      <div class="substep">
        <h3>{{ t('newMaker.step1.sub2Title') }}</h3>
        <p v-html="t('newMaker.step1.sub2Desc')" />
        <PromptBox :text="prompts.svg.split" :label="t('newMaker.step1.copy2')" size="sm" spread />
      </div>
    </div>
  </MakerStep>
</template>

<style scoped>
.preset-pills { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-top: 5px; }
.preset-pill {
  min-height: 60px; padding: 9px 10px; display: flex; align-items: center; gap: 8px; text-align: left;
  border: 1px solid var(--border); border-radius: 10px; background: var(--bg-soft);
  color: var(--text-2); font-size: 13px; line-height: 1.45; font-weight: 550;
  transition: border-color var(--press), background-color var(--press);
}
.preset-pill svg { flex: none; color: var(--text-3); }
.preset-pill:hover { border-color: var(--brand-line); color: var(--text); }
.preset-pill.on {
  border-color: var(--brand); background: var(--brand-soft); color: var(--text);
  box-shadow: inset 0 0 0 .5px var(--brand);
}
.preset-pill.on svg { color: inherit; }
.substep .preset-note { font-size: 13px; margin-top: 4px; color: var(--text-3); }
@container (max-width: 620px) { .preset-pills { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@container (min-width: 415px) and (max-width: 620px) {
  .preset-pills { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .preset-pill { flex-direction: column; justify-content: center; gap: 5px; padding: 8px 4px; text-align: center; font-size: 12.5px; }
}
@container (max-width: 360px) { .preset-pill { padding: 6px; gap: 4px; font-size: 12px; } }
</style>
