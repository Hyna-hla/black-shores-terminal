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
            <circle cx="180" cy="180" r="164" stroke="currentColor" />
            <circle cx="180" cy="180" r="155" pathLength="120" stroke="currentColor" stroke-width="4" stroke-dasharray=".12 .88" />
            <path d="M180 9v19m0 304v19M9 180h19m304 0h19" stroke="var(--brand-line)" />
          </svg>
        </div>
        <button type="button" class="poke" :aria-label="avatar.name + ' · ' + t('common.actions')" @click="poke">
          <BotAvatar ref="big" :key="avatar.id" v-bind="avatar.bind" track="page" />
        </button>
        <div class="carousel" @keydown.left.prevent="select(-1)" @keydown.right.prevent="select(1)">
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
.hero { background: var(--surface); border-bottom: 1px solid var(--border); }
.grid {
  display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
  align-items: center; gap: 36px; min-height: clamp(435px, 34vw, 500px);
}
.copy { display: grid; justify-items: start; gap: 21px; min-width: 0; padding: 52px 0 59px; }
.eyebrow {
  display: inline-flex; gap: 12px; align-items: center;
  font: 600 11.5px/1.4 var(--font-sans); letter-spacing: .16em; color: var(--text-3);
}
.eyebrow span { width: 24px; height: 1px; background: currentColor; }
.eyebrow i { width: 1px; height: 11px; transform: rotate(18deg); background: var(--brand-line); }
h1 { font-size: clamp(43px, 4.9vw, 68px); letter-spacing: -.05em; font-weight: 680; line-height: 1.07; }
h1:lang(zh-CN) { font-size: clamp(40px, 4.55vw, 62px); letter-spacing: -.025em; line-height: 1.19; }
h1 span { color: var(--text-2); }
.lead { font-size: clamp(15px, 1.28vw, 17px); color: var(--text-2); max-width: 28em; line-height: 1.8; }
.ctas { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; margin-top: 7px; }
.guide, .hint { display: inline-flex; align-items: center; gap: 6px; }
.guide { padding: 7px 4px; margin-left: 5px; color: var(--text-2); font-size: 14px; font-weight: 550; border-radius: 5px; }
.guide:hover { color: var(--text); text-decoration: underline; text-underline-offset: 4px; }
.visual {
  --diameter: clamp(275px, 26vw, 350px);
  isolation: isolate; display: grid; grid-template-rows: var(--diameter) auto auto;
  justify-items: center; align-items: center; padding: 22px 0 30px;
}
.halo {
  grid-area: 1 / 1; position: relative; width: var(--diameter); aspect-ratio: 1;
  color: var(--border-strong); pointer-events: none; z-index: -1;
}
.halo::before {
  content: ""; position: absolute; inset: 9.5%; border-radius: 50%;
  background: var(--bg); box-shadow: inset 0 0 0 1px var(--border), inset 0 10px 48px rgb(40 44 54 / 4%);
}
.halo svg { position: relative; width: 100%; }
.poke {
  grid-area: 1 / 1; display: grid; place-items: center; background: none; border: 0; padding: 0;
  border-radius: 50%; transition: transform var(--press); filter: drop-shadow(0 12px 10px rgb(25 29 40 / 13%));
}
.poke :deep(bot-avatar) { width: calc(var(--diameter) * .74); }
.carousel {
  display: flex; align-items: center; gap: 6px; padding: 3px; border-radius: 24px;
  border: 1px solid var(--border); background: var(--surface); box-shadow: var(--shadow-sm); font-weight: 600;
}
.carousel button { display: grid; place-items: center; width: 32px; height: 32px; border: 0; background: none; color: var(--text-2); border-radius: 50%; }
.carousel button:hover { background: var(--surface-2); color: var(--text); }
.carousel span { text-align: center; min-width: 6em; font-size: 14px; }
.hint { margin-top: 10px; color: var(--text-3); font-size: 13px; }
@media (prefers-reduced-motion: no-preference) { .poke:active { transform: scale(.98); } }
@media (max-width: 1080px) {
  .grid { gap: 20px; grid-template-columns: minmax(0, 1.22fr) minmax(0, 1fr); }
  .copy { gap: 17px; padding: 38px 0 44px; }
  .ctas { gap: 10px; margin-top: 3px; }
  .ctas :deep(.btn) { padding: 8px 14px; font-size: 14px; --h: 42px; }
  .guide { margin-left: 0; font-size: 13px; }
  .lead { line-height: 1.7; }
}
@media (max-width: 960px) {
  .grid { min-height: 390px; }
  .visual { padding: 14px 0 22px; }
}
@media (max-width: 810px) { .guide { display: none; } }
@media (max-width: 680px) {
  .grid { grid-template-columns: minmax(0, 1fr); gap: 4px; }
  .copy { padding: 34px 0 0; text-align: center; justify-items: center; gap: 15px; }
  .lead { font-size: 14px; }
  .ctas { justify-content: center; }
  .visual { --diameter: min(65vw, 270px); padding: 12px 0 24px; }
  .eyebrow { font-size: 10px; gap: 8px; }
  .eyebrow span { display: none; }
  h1, h1:lang(zh-CN) { font-size: clamp(33px, 8.5vw, 42px); }
}
</style>
