<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { AvatarAction, AvatarExpression, AvatarEyeStyle, AvatarPack, AvatarTrack } from '@omni-bot-pet/avatar-core';
import { AvatarStore } from '@omni-bot-pet/maker';
import { BotAvatar } from '@omni-bot-pet/vue';
import SectionHeading from '../ui/SectionHeading.vue';
import SegmentedControl from '../ui/SegmentedControl.vue';
import UiSwitch from '../ui/UiSwitch.vue';
import RangeField from '../ui/RangeField.vue';
import CodeBlock from '../ui/CodeBlock.vue';
import UiCard from '../ui/UiCard.vue';
import UiButton from '../ui/UiButton.vue';
import Icon from '../ui/Icon.vue';
import { theme } from '../../composables/theme';
import AvatarStage, { type StageBackdrop } from '../avatar/AvatarStage.vue';
import ActionBar from '../avatar/ActionBar.vue';
import AvatarPicker from './AvatarPicker.vue';
import { ACTIONS, demoAvatars, EXPRESSIONS } from '../../lib/avatars';
import { newId, refreshSaved } from '../../lib/saved';
import { avatarSnippet, type Framework } from '../../lib/snippet';
import { t } from '../../i18n';

const avatarId = ref('shorekeeper');
const expression = ref<AvatarExpression>('neutral');
const eyeStyle = ref<AvatarEyeStyle>('wuwa');
const backdrop = ref<Exclude<StageBackdrop, 'default'>>(theme.value);
const backdropChosen = ref(false);
watch(theme, value => { if (!backdropChosen.value) backdrop.value = value; });
const track = ref<AvatarTrack>('page');
const blink = ref(true);
const size = ref(240);
const fw = ref<Framework>('vue');

const SIZE_PRESETS = [
  { px: 180, key: 'p180' as const },
  { px: 240, key: 'p240' as const },
  { px: 320, key: 'p320' as const },
  { px: 48, key: 'p48' as const },
];

const avatar = computed(() => demoAvatars.value.find((a) => a.id === avatarId.value) ?? demoAvatars.value[0]);
watch(demoAvatars, (list) => {
  if (!list.some((a) => a.id === avatarId.value)) avatarId.value = list[0]?.id ?? 'rin';
});

const el = ref<InstanceType<typeof BotAvatar> | null>(null);
const actions = ref<InstanceType<typeof ActionBar>>();
const packError = ref<'import' | 'export' | null>(null);
const importInput = ref<HTMLInputElement | null>(null);
let clickIdx = 0;

function onAvatarClick() {
  const order: AvatarAction[] = ['wink', 'starry', 'happy', 'cheer', 'greet', 'curious', 'shy', 'surprised', 'doze', 'nod', 'shake', 'angry'];
  const act = order[clickIdx % order.length] ?? ACTIONS[0];
  clickIdx++;
  actions.value?.trigger(act);
}

function onAvatarDblClick() {
  actions.value?.trigger('wink');
}

// Rapid horizontal shake over the pet triggers `dizzy` (>_<)
let lastShakeX: number | null = null;
let lastShakeDir = 0;
let shakeFlips = 0;
let lastShakeAt = 0;
let dizzyCooldownUntil = 0;

function onStagePointerMove(e: PointerEvent) {
  const now = performance.now();
  if (now < dizzyCooldownUntil) return;
  if (now - lastShakeAt > 420) {
    shakeFlips = 0;
    lastShakeDir = 0;
    lastShakeX = e.clientX;
  }
  lastShakeAt = now;
  if (lastShakeX !== null) {
    const dx = e.clientX - lastShakeX;
    if (Math.abs(dx) > 42) {
      const dir = Math.sign(dx);
      if (lastShakeDir && dir !== lastShakeDir) {
        shakeFlips++;
        if (shakeFlips >= 5) {
          shakeFlips = 0;
          dizzyCooldownUntil = now + 2400;
          actions.value?.trigger('dizzy');
        }
      }
      lastShakeDir = dir;
      lastShakeX = e.clientX;
    }
  } else {
    lastShakeX = e.clientX;
  }
}

async function exportCurrentPack() {
  packError.value = null;
  try {
    await downloadCurrentPack();
  } catch {
    packError.value = 'export';
  }
}
async function downloadCurrentPack() {
  const cur = avatar.value;
  if (!cur) return;
  let packObj: unknown = null;
  const rawPack = cur.bind.pack;
  if (typeof rawPack === 'string') {
    const res = await fetch(rawPack);
    packObj = await res.json();
  } else if (rawPack && typeof rawPack === 'object') {
    packObj = rawPack;
  } else if (cur.bind.src) {
    packObj = {
      format: 'bot-avatar-pack',
      version: 1,
      name: cur.name,
      rig: (window as unknown as { BotAvatar?: { rigs?: Record<string, unknown> } }).BotAvatar?.rigs?.rin ?? {},
      layers: {
        face: cur.bind.src,
        eyes: cur.bind.eyes,
        hair: cur.bind.hair,
        back: cur.bind.back,
      },
    };
  }
  if (!packObj) return;
  const blob = new Blob([JSON.stringify(packObj, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${cur.id}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function onImportFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    packError.value = null;
    const text = await file.text();
    const pack = JSON.parse(text) as AvatarPack;
    if (!pack || !pack.rig || !pack.layers?.face) throw new Error('Invalid pack');
    const id = newId();
    const name = pack.name || file.name.replace(/\.json$/i, '') || 'Custom';
    await AvatarStore.put({
      id,
      name,
      created: new Date().toISOString(),
      pack,
    });
    await refreshSaved();
    avatarId.value = id;
  } catch {
    packError.value = 'import';
  }
}

const expressionOptions = computed(() => EXPRESSIONS.map((e) => ({ value: e, label: t(`common.expression.${e}`) })));
const eyeStyleOptions = computed(() => [
  { value: 'wuwa' as const, label: t('home.play.eyeStyles.wuwa') },
  { value: 'solid' as const, label: t('home.play.eyeStyles.solid') },
]);
const backdropOptions = computed(() => [
  { value: 'checker' as const, label: t('home.play.backdrops.checker') },
  { value: 'dark' as const, label: t('home.play.backdrops.dark') },
  { value: 'light' as const, label: t('home.play.backdrops.light') },
]);
const trackOptions = computed(() => [
  { value: 'page' as const, label: t('home.play.trackPage') },
  { value: 'hover' as const, label: t('home.play.trackHover') },
]);
const fwOptions: { value: Framework; label: string }[] = [
  { value: 'vue', label: 'Vue' },
  { value: 'react', label: 'React' },
  { value: 'html', label: 'HTML' },
];
const code = computed(() =>
  avatarSnippet(fw.value, {
    track: track.value,
    expression: expression.value,
    eyeStyle: eyeStyle.value,
    blink: blink.value,
    size: size.value,
  }),
);
</script>

<template>
  <section id="playground" class="section">
    <div class="container">
      <header class="section-top">
        <SectionHeading :title="t('home.play.title')" :lead="t('home.play.lead')" />
        <div class="pack-io">
          <UiButton size="sm" class="io-btn" icon="upload" @click="importInput?.click()">{{ t('home.play.importPack') }}</UiButton>
          <UiButton size="sm" class="io-btn" icon="download" @click="exportCurrentPack">{{ t('home.play.exportPack') }}</UiButton>
          <input ref="importInput" type="file" accept=".json,application/json" hidden @change="onImportFile" />
        </div>
      </header>
      <p v-if="packError" class="error" role="alert">{{ t(packError === 'import' ? 'home.play.importError' : 'home.play.exportError') }}</p>
      <div class="grid">
        <div
          class="stage-wrap"
          :data-bot-zone="track === 'hover' ? '' : undefined"
          :class="{ zone: track === 'hover' }"
          @pointermove="onStagePointerMove"
        >
          <AvatarStage tall :backdrop="backdrop">
            <template #header>
              <span class="current" aria-live="polite"><b>{{ avatar.name }}</b><small>{{ avatar.gameLabel }}</small></span>
              <span class="live"><i />{{ t('home.play.stage') }}</span>
            </template>
            <div
              class="pet-click"
              role="button"
              tabindex="0"
              :aria-label="t('home.play.clickHint')"
              @click="onAvatarClick"
              @dblclick.stop.prevent="onAvatarDblClick"
              @keydown.enter.prevent="onAvatarClick"
              @keydown.space.prevent="onAvatarClick"
            >
              <BotAvatar
                :key="avatar.id"
                ref="el"
                v-bind="avatar.bind"
                :track="track"
                :expression="expression"
                :eye-style="eyeStyle"
                :blink="blink ? undefined : 'off'"
                :style="{ width: size + 'px' }"
              />
            </div>
            <template #footer>
              <ActionBar ref="actions" :target="el" center />
              <p class="hint">{{ track === 'hover' ? t('home.play.hoverHint') : t('home.play.clickHint') }}</p>
            </template>
          </AvatarStage>
        </div>

        <UiCard class="controls" pad="none">
          <div class="bento-group">
            <h3 class="group-title"><Icon name="grid" :size="17" />{{ t('home.play.groupRoster') }}</h3>
            <AvatarPicker v-model="avatarId" :avatars="demoAvatars" :label="t('home.play.avatar')" />
            <span class="pack-hint">{{ t('home.play.packHint') }}</span>
          </div>

          <div class="bento-group">
            <h3 class="group-title"><Icon name="smile" :size="18" />{{ t('home.play.groupMood') }}</h3>
            <div class="field expressions">
              <span class="label">{{ t('home.play.expression') }}</span>
              <SegmentedControl v-model="expression" :options="expressionOptions" :label="t('home.play.expression')" />
            </div>
            <div class="row-split">
              <div class="field">
                <span class="label">{{ t('home.play.eyeStyle') }}</span>
                <SegmentedControl v-model="eyeStyle" :options="eyeStyleOptions" :label="t('home.play.eyeStyle')" />
              </div>
              <div class="field switch-col">
                <UiSwitch v-model="blink" :label="t('home.play.blink')" />
              </div>
            </div>
          </div>

          <div class="bento-group">
            <h3 class="group-title"><Icon name="sliders" :size="17" />{{ t('home.play.groupStage') }}</h3>
            <div class="row-split">
              <div class="field">
                <span class="label">{{ t('home.play.backdrop') }}</span>
                <SegmentedControl v-model="backdrop" :options="backdropOptions" @update:model-value="backdropChosen = true" :label="t('home.play.backdrop')" />
              </div>
              <div class="field">
                <span class="label">{{ t('home.play.track') }}</span>
                <SegmentedControl v-model="track" :options="trackOptions" :label="t('home.play.track')" />
              </div>
            </div>
            <div class="size-block">
              <div class="size-presets" role="group" :aria-label="t('home.play.size')">
                <button
                  v-for="p in SIZE_PRESETS"
                  :key="p.px"
                  type="button"
                  class="preset-pill"
                  :class="{ on: size === p.px }"
                  :data-size-preset="p.px"
                  :aria-pressed="size === p.px"
                  @click="size = p.px"
                >
                  {{ t(`home.play.sizePresets.${p.key}`) }}
                </button>
              </div>
              <RangeField id="pg-size" v-model="size" :label="t('home.play.size')" :min="48" :max="360" :step="4" :display="size + 'px'" />
            </div>
          </div>

          <div class="bento-group code">
            <div class="row-split">
              <h3 class="group-title"><Icon name="code" :size="18" />{{ t('home.play.groupCode') }}</h3>
              <SegmentedControl v-model="fw" :options="fwOptions" size="sm" :label="t('home.usage.framework')" />
            </div>
            <CodeBlock :code="code" :lang="fw === 'react' ? 'jsx' : fw" />
            <p class="note" v-html="t('home.play.note')" />
          </div>
        </UiCard>
      </div>
    </div>
  </section>
</template>

<style scoped>
.section { padding: 38px 0 64px; }
.section-top, .row-split, .pack-io { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
.section-top { gap: 16px; }
.pack-io { gap: 8px; justify-content: flex-start; }
.pack-io :deep(.btn) { min-height: 37px; }
.error { color: var(--danger); margin-top: 12px; }
.grid {
  display: grid; grid-template-columns: minmax(0, .94fr) minmax(0, 1.06fr);
  gap: 24px; margin-top: 24px; align-items: start;
}
.stage-wrap {
  display: grid; grid-template-columns: minmax(0, 1fr); position: sticky;
  top: calc(var(--header-h) + 16px); min-width: 0; border-radius: var(--radius-xl);
}
@media (min-width: 1170px) {
  .stage-wrap :deep(.acts) { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); }
  .stage-wrap :deep(.act-chip) { padding-inline: 3px; gap: 4px; }
  .stage-wrap :deep(.act-chip:lang(en)) { gap: 3px; padding-inline: 1px; font-size: 12px; }
}
.stage-wrap.zone { box-shadow: 0 0 0 2px var(--brand-line); }
.stage-wrap :deep(bot-avatar) { max-width: 100%; }
.pet-click {
  display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; max-width: 90%; min-width: 0;
  cursor: pointer; border-radius: 50%; transition: transform var(--press);
}
.pet-click:focus-visible { outline-color: var(--stage-accent); }
@media (prefers-reduced-motion: no-preference) { .pet-click:active { transform: scale(.97); } }
.current { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; min-width: 0; overflow-wrap: anywhere; }
.current b { font-size: 16px; }
.current small, .hint, .live { color: var(--stage-secondary); font-size: 12.5px; text-align: center; }
.live { display: inline-flex; align-items: center; gap: 8px; flex: none; font-weight: 550; }
.live i { width: 7px; height: 7px; border-radius: 50%; background: #13bd91; box-shadow: 0 0 0 4px #13bd9124; }
.controls { display: grid; grid-template-columns: minmax(0, 1fr); background: var(--surface); border-radius: var(--radius-xl); }
.bento-group { min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; padding: 20px 22px; }
.bento-group + .bento-group { border-top: 1px solid var(--border); }
.group-title { display: flex; gap: 9px; align-items: center; font-size: 16px; font-weight: 660; }
.group-title .icon { color: var(--brand-text); }
.expressions { container-type: inline-size; }
@container (max-width: 405px) {
  .expressions :deep(.seg:lang(en)) { width: 100%; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@container (max-width: 324px) {
  .expressions :deep(.seg) { width: 100%; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
.field, .size-block { display: grid; gap: 7px; justify-items: start; min-width: 0; }
.label { color: var(--text-2); font-size: 13px; font-weight: 550; }
.row-split { align-items: flex-end; }
.switch-col { padding-bottom: 7px; }
.pack-hint, .note { color: var(--text-3); font-size: 12.5px; }
.size-block { justify-items: stretch; gap: 12px; }
.size-presets { display: flex; flex-wrap: wrap; gap: 6px; }
.preset-pill {
  padding: 5px 11px; border-radius: var(--radius-sm); border: 1px solid var(--border);
  background: var(--surface); color: var(--text-2); font-size: 12.5px; font-weight: 550;
}
.preset-pill:hover { color: var(--text); border-color: var(--border-strong); }
.preset-pill.on { border-color: var(--brand-line); background: var(--brand-soft); color: var(--brand-text); }
.code .row-split { align-items: center; }
@media (max-width: 1040px) {
  .grid { grid-template-columns: minmax(0, .9fr) minmax(0, 1.1fr); gap: 16px; }
  .bento-group { padding: 17px; }
  .stage-wrap :deep(.act-chip) { padding-inline: 7px; }
}
@media (max-height: 720px) { .stage-wrap :deep(.content) { min-height: 260px; } }
@media (max-width: 720px) {
  .grid { grid-template-columns: minmax(0, 1fr); }
  .stage-wrap { position: static; }
  .section { padding: 26px 0 40px; }
  .stage-wrap :deep(.content) { min-height: 246px; }
  .stage-wrap :deep(.act-chip) { min-height: 35px; }
}
@media (max-width: 410px) { .bento-group { padding: 15px 12px; } }
</style>
