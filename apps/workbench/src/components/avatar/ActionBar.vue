<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import type { AvatarAction } from '@omni-bot-pet/avatar-core';
import { ACTIONS } from '../../lib/avatars';
import { t } from '../../i18n';

const props = defineProps<{ target: { play(a: AvatarAction): unknown } | null; center?: boolean }>();

// One stroke style keeps small expressions legible across platforms and both backdrops.
const marks: Partial<Record<AvatarAction, string>> = {
  wink: 'M4 10h3m5 0 1.5-1.5L15 10M7 14q2 2 5 0',
  starry: 'm10 2 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z',
  happy: 'M4 9q2-4 4 0m4 0q2-4 4 0M6 13q4 5 8 0',
  cheer: 'M8 14V5l9-2v9M8 14a3 2.5 0 1 1-6 0 3 2.5 0 0 1 6 0Zm9-2a3 2.5 0 1 1-6 0 3 2.5 0 1 1 6 0Z',
  greet: 'm5 11-1-5a1 1 0 0 1 2-.5L8 10 7 3a1 1 0 0 1 2 0l1.5 6 .5-6a1 1 0 0 1 2 .3v6l1-4a1 1 0 0 1 2 .6l-1 7a5.5 5.5 0 0 1-10 2l-3-4a1.2 1.2 0 0 1 1.5-1.6L6 12',
  curious: 'M6 6a4 4 0 1 1 6 3.5Q10 10.5 10 13m0 3v.5',
  shy: 'M5 6v2m10-2v2M4 12l-1 3m4-3-1 3m8-3-1 3m4-3-1 3',
  surprised: 'M10 3v9m0 4v.5M4 5l1 3m11-3-1 3',
  dizzy: 'm4 6 4 4-4 4m12-8-4 4 4 4',
  doze: 'M3 10h6l-6 6h6m2-12h6l-6 6h6',
  nod: 'M10 3v13m-5-5 5 5 5-5',
  shake: 'M2 10h16M6 6l-4 4 4 4m8-8 4 4-4 4',
  angry: 'm3 6 5 3m9-3-5 3M5 10v1m10-1v1m-8 5q3-3 6 0',
  blink: 'M3 8q7 8 14 0M6 11l-2 3m6-2v4m4-5 2 3',
};
// One tab stop for the action palette. Moving focus must not play an action.
const tabStop = ref(0);
function navigate(e: KeyboardEvent) {
  if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
  const bar = e.currentTarget as HTMLElement;
  const buttons = [...bar.querySelectorAll('button')];
  const index = buttons.indexOf(e.target as HTMLButtonElement);
  if (index < 0) return;
  const columns = Number(getComputedStyle(bar).getPropertyValue('--columns'));
  const last = buttons.length - 1;
  let next: number;
  switch (e.key) {
    case 'ArrowLeft': next = index === 0 ? last : index - 1; break;
    case 'ArrowRight': next = index === last ? 0 : index + 1; break;
    case 'ArrowUp': next = index - columns; break;
    case 'ArrowDown': next = index + columns; break;
    case 'Home': next = 0; break;
    case 'End': next = last; break;
    default: return;
  }
  e.preventDefault();
  buttons[next]?.focus();
}
const active = ref<AvatarAction | null>(null);
let sequence = 0;
let timer = 0;
function reset() {
  sequence++;
  clearTimeout(timer);
  active.value = null;
}
watch(() => props.target, reset);
onBeforeUnmount(reset);

function trigger(a: AvatarAction) {
  if (!props.target) return;
  reset();
  const id = sequence;
  active.value = a;
  const finish = () => { if (id === sequence) active.value = null; };
  const play = props.target.play(a);
  if (play instanceof Promise) play.then(finish, finish);
  else timer = window.setTimeout(finish, 1200);
}
defineExpose({ trigger });
</script>

<template>
  <div class="acts" :class="{ center }" role="toolbar" :aria-label="t('common.actions')" @keydown="navigate">
    <button v-for="(a, i) in ACTIONS" :key="a" type="button" class="act-chip"
      :tabindex="i === tabStop ? 0 : -1" @focus="tabStop = i"
      :class="{ playing: active === a }" :aria-pressed="active === a" @click="trigger(a)">
      <svg class="glyph" width="16" height="16" viewBox="0 0 20 20" aria-hidden="true" fill="none"
        stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path :d="marks[a]" /></svg>
      <span>{{ t(`common.action.${a}`) }}</span>
    </button>
  </div>
</template>

<style scoped>
.acts {
  --columns: 7;
  display: grid; grid-template-columns: repeat(var(--columns), minmax(0, 1fr)); gap: 6px;
  min-width: 0; width: 100%; max-width: 590px;
}
.center { justify-content: center; }
.act-chip {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
  min-height: 52px; padding: 6px 1px; border-radius: var(--radius-sm); border: 1px solid transparent;
  background: var(--stage-chip); color: var(--stage-ink); font-size: 12px; font-weight: 500; line-height: 1.35;
  transition: transform var(--press), border-color var(--press), background-color var(--press);
}
.glyph { color: var(--stage-accent); flex: none; width: 18px; height: 18px; }
.act-chip:focus-visible { outline-color: var(--stage-focus); }
@media (hover: hover) and (pointer: fine) {
  .act-chip:hover { background: var(--stage-active); border-color: var(--stage-stroke); }
}
.act-chip.playing, .act-chip:active { background: var(--stage-accent); color: var(--stage-bg); }
.act-chip.playing .glyph, .act-chip:active .glyph { color: inherit; }
@container (max-width: 370px) {
  .acts { gap: 5px 4px; }
  .act-chip { padding-inline: 0; min-height: 49px; border-radius: 7px; }
}
@container (max-width: 310px) { .acts:lang(en) { column-gap: 3px; } }
@container (max-width: 288px) { .acts:lang(en) { --columns: 4; } }
@container (max-width: 240px) { .acts { --columns: 4; } }
@media (prefers-reduced-motion: no-preference) { .act-chip:active { transform: scale(.97); } }
</style>
