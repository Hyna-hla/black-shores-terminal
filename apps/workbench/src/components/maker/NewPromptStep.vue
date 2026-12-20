<script setup lang="ts">
import { computed, ref } from 'vue';
import { prompts } from '@omni-bot-pet/maker';
import type { AvatarPresetId } from '@omni-bot-pet/roster';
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
        <h3>{{ lang === 'zh' ? '选择 6 层绑定预设（全部 8 套）' : 'Choose 6-layer Rig Preset (all 8 presets)' }}</h3>
        <div class="preset-pills" role="radiogroup" aria-label="Rig preset">
          <button
            v-for="p in PRESET_OPTIONS"
            :key="p.id"
            type="button"
            role="radio"
            class="preset-pill"
            :class="{ on: selectedPreset === p.id }"
            :data-preset-id="p.id"
            :aria-checked="selectedPreset === p.id"
            @click="selectedPreset = p.id"
          >
            {{ lang === 'zh' ? p.zh : p.en }}
          </button>
        </div>
        <p class="preset-note">{{ lang === 'zh' ? activePreset.noteZh : activePreset.noteEn }}</p>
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
.substeps { display: grid; gap: 12px; }
.substep {
  display: grid; gap: 10px; padding: 16px 18px;
  border: 1px solid var(--border); border-radius: var(--radius-lg); background: var(--surface);
}
h3 { font-size: 15px; font-weight: 650; color: var(--text); letter-spacing: -0.01em; }
.substep p { font-size: 13.5px; line-height: 1.6; color: var(--text-2); margin: 0; }
.preset-pills { display: flex; flex-wrap: wrap; gap: 6px; }
.preset-pill {
  padding: 5px 11px; border-radius: 999px;
  border: 1px solid var(--border); background: var(--surface-2);
  color: var(--text-2); font: inherit; font-size: 12px; font-weight: 560;
  cursor: pointer; transition: border-color 0.15s, background-color 0.15s, color 0.15s;
}
.preset-pill:hover { border-color: var(--border-strong); color: var(--text); }
.preset-pill.on { border-color: var(--brand); background: var(--brand-soft); color: var(--text); }
.preset-note { font-size: 12px; color: var(--text-3); }

@media (max-width: 480px) {
  .substep { padding: 14px; }
}
</style>
