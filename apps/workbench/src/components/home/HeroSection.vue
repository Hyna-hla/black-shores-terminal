<script setup lang="ts">
import { computed, ref } from 'vue';
import type { AvatarAction } from '@omni-bot-pet/avatar-core';
import { BotAvatar } from '@omni-bot-pet/vue';
import Icon from '../ui/Icon.vue';
import UiButton from '../ui/UiButton.vue';
import { demoAvatars } from '../../lib/avatars';
import { t } from '../../i18n';

const big = ref<InstanceType<typeof BotAvatar> | null>(null);
const samples = ['shorekeeper', 'aemeath', 'rin', 'lily', 'nadeshiko'];
const selected = ref(0);
const avatar = computed(() => demoAvatars.value.find(a => a.id === samples[selected.value]) ?? demoAvatars.value[0]);
const cycle: AvatarAction[] = ['nod', 'happy', 'shake', 'blink', 'angry'];
let next = 0;
function poke() { void big.value?.play(cycle[next++ % cycle.length]); }
function select(dir: number) {
  selected.value = (selected.value + dir + samples.length) % samples.length;
  next = 0;
}
</script>

<template>
  <section class="hero">
    <div class="container grid">
      <div class="copy">
        <div class="eyebrow"><span /> BLACK SHORES <i /> AVATAR STUDIO</div>
        <h1>{{ t('home.hero.title1') }}<br /><span>{{ t('home.hero.title2') }}</span></h1>
        <p class="lead">{{ t('home.hero.lead') }}</p>
        <div class="ctas">
          <UiButton to="/maker" variant="primary" size="lg" icon="wand">{{ t('home.hero.make') }}</UiButton>
          <UiButton :to="{ path: '/', hash: '#playground' }" size="lg" icon-right="arrow-down">{{ t('home.hero.try') }}</UiButton>
          <RouterLink class="guide" to="/docs/getting-started">{{ t('home.hero.start') }} <Icon name="arrow-right" :size="15" /></RouterLink>
        </div>
      </div>
      <div class="visual">
        <div class="halo" aria-hidden="true">
          <svg viewBox="0 0 360 360" fill="none">
            <circle cx="180" cy="180" r="165" stroke="currentColor" stroke-dasharray="1 7" stroke-width="3"/>
            <circle cx="180" cy="180" r="153" stroke="currentColor"/>
            <path d="M180 6v14M180 340v14M6 180h14m320 0h14" stroke="currentColor" stroke-width="2"/>
            <path d="m60 57 3 10 10 3-10 3-3 10-3-10-10-3 10-3zM310 225l4 13 13 4-13 4-4 13-4-13-13-4 13-4z" fill="white"/>
          </svg>
        </div>
        <button type="button" class="poke" :aria-label="avatar.name + ' · ' + t('common.actions')" @click="poke">
          <BotAvatar ref="big" :key="avatar.id" v-bind="avatar.bind" track="page" />
        </button>
        <div class="carousel">
          <button type="button" :aria-label="t('home.hero.prev')" @click="select(-1)"><Icon name="chevron-left" :size="18"/></button>
          <span aria-live="polite">{{ avatar.name }}</span>
          <button type="button" :aria-label="t('home.hero.next')" @click="select(1)"><Icon name="chevron-right" :size="18"/></button>
        </div>
        <p class="hint"><Icon name="pointer" :size="14" />{{ t('home.hero.hint') }}</p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.hero {
  --veil: #f5faff;
  --scene: url("../../../../desktop/src/landscapes/haven-day.png");
  position: relative; isolation: isolate; overflow: hidden; background: var(--veil);
}
:root[data-theme="dark"] .hero { --veil: #0d192d; --scene: url("../../../../desktop/src/landscapes/haven-night.png"); }
.hero::before, .hero::after { content: ""; position: absolute; inset: 0; z-index: -1; pointer-events: none; }
.hero::before {
  background: var(--scene) center 53% / cover no-repeat;
  mask-image: linear-gradient(100deg, #0000 1%, #0001 24%, #0006 49%, #000d 72%, #000 96%);
}
.hero::after {
  background: linear-gradient(0deg, var(--bg), transparent 24%),
    linear-gradient(100deg, var(--veil) 0%, color-mix(in srgb, var(--veil) 75%, transparent) 30%, transparent 66%);
}
.grid { display: grid; grid-template-columns: 1.02fr 1fr; align-items: center; gap: 24px; min-height: 490px; }
.copy { display: grid; justify-items: start; gap: 19px; min-width: 0; padding: 50px 0 64px; }
.eyebrow {
  font: 650 11.5px/1.4 var(--font-sans); letter-spacing: .17em; color: var(--brand-text);
  display: inline-flex; gap: 12px; align-items: center;
}
.eyebrow span { width: 23px; height: 2px; background: currentColor; }
.eyebrow i { width: 1px; height: 10px; transform: rotate(18deg); background: var(--brand-line); }
h1 { font-size: clamp(42px, 4.75vw, 62px); letter-spacing: -.045em; font-weight: 760; line-height: 1.12; }
h1:lang(zh-CN) { font-size: clamp(40px, 4.6vw, 60px); letter-spacing: -.025em; line-height: 1.22; }
h1 span {
  background: linear-gradient(106deg, var(--brand-text) 18%, var(--sea) 104%);
  color: transparent; background-clip: text;
}
.lead { font-size: clamp(15px, 1.32vw, 17px); color: var(--text-2); max-width: 28em; line-height: 1.85; }
.ctas { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; margin-top: 8px; }
.guide, .hint { display: inline-flex; align-items: center; gap: 6px; }
.guide { margin-left: 8px; color: var(--text-2); font-size: 14px; font-weight: 600; }
.guide:hover { color: var(--brand-text); }
.visual {
  --diameter: clamp(272px, 28vw, 352px);
  position: relative; isolation: isolate; display: grid; grid-template-rows: var(--diameter) auto auto;
  justify-items: center; align-items: center; padding: 12px 0 30px;
}
.halo {
  grid-area: 1 / 1; position: relative; width: var(--diameter); aspect-ratio: 1; color: #fff9;
  border-radius: 50%; pointer-events: none; z-index: -1;
}
.halo::before {
  content: ""; position: absolute; inset: 7.8%; border-radius: inherit; backdrop-filter: blur(9px);
  background: radial-gradient(ellipse at 46% 35%, #cbefffaa, #c3ddff44 68%, #a5d6ff6b);
  box-shadow: 0 0 44px #cbeaff66, inset 0 0 36px #effaff80, inset 0 0 0 1px #fffd;
}
:root[data-theme="dark"] .halo::before { background: radial-gradient(ellipse at 50% 46%, #4271a98c, #3869a34d); box-shadow: 0 0 44px #8ebaff40, inset 0 0 38px #7fb6ff66, inset 0 0 0 1px #fffa; }
.halo svg { position: relative; width: 100%; }
.poke {
  grid-area: 1 / 1; display: grid; place-items: center; background: none; border: 0; padding: 0;
  border-radius: 50%; transition: transform var(--press); filter: drop-shadow(0 14px 12px #09264d30);
}
.poke :deep(bot-avatar) { width: calc(var(--diameter) * .71); }
.carousel {
  display: flex; align-items: center; gap: 6px; padding: 3px; border-radius: 24px;
  border: 1px solid var(--glint); background: var(--header-bg); box-shadow: var(--shadow);
  backdrop-filter: blur(14px); margin-top: -8px; font-weight: 650;
}
.carousel button { display: grid; place-items: center; width: 32px; height: 32px; border: 0; background: none; color: var(--text-2); border-radius: 50%; }
.carousel button:hover { background: var(--surface-2); color: var(--brand-text); }
.carousel span { text-align: center; min-width: 6em; font-size: 14px; }
.hint {
  margin-top: 8px; color: var(--text); font-size: 12.5px; font-weight: 550;
  text-shadow: 0 0 2px var(--bg), 0 0 4px var(--bg), 0 0 10px var(--bg);
}
@media (prefers-reduced-motion: no-preference) { .poke:active { transform: scale(.97); } }
@media (max-width: 960px) {
  .grid { min-height: 400px; gap: 12px; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); }
  .copy { gap: 16px; padding: 34px 0 44px; }
  .ctas { gap: 10px; margin-top: 0; }
  .ctas :deep(.btn) { padding: 8px 13px; font-size: 14px; --h: 40px; }
  .guide { display: none; }
  .lead { line-height: 1.7; }
  .hero::after { background: linear-gradient(0deg, var(--bg), transparent 25%), linear-gradient(100deg, var(--veil) 15%, transparent 86%); }
}
@media (max-width: 680px) {
  .grid { grid-template-columns: minmax(0, 1fr); gap: 4px; }
  .hero::before { background-position: 65% center; mask-image: linear-gradient(0deg, #000 10%, #0009 50%, #0000 86%); }
  .hero::after { background: linear-gradient(0deg, var(--bg), transparent 18%, transparent 50%, var(--veil) 87%); }
  .copy { padding: 32px 0 0; text-align: center; justify-items: center; gap: 14px; }
  .lead { font-size: 14px; }
  .ctas { justify-content: center; }
  .visual { --diameter: min(62vw, 270px); padding: 0 0 24px; }
  .eyebrow { font-size: 10px; gap: 8px; }
  .eyebrow span { display: none; }
  h1, h1:lang(zh-CN) { font-size: clamp(33px, 8.5vw, 42px); }
}
@media (forced-colors: active) { h1 span { color: CanvasText; } }
</style>
