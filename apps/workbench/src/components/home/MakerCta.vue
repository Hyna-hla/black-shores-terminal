<script setup lang="ts">
import UiButton from '../ui/UiButton.vue';
import Icon from '../ui/Icon.vue';
import { nadeshiko } from '../../lib/avatars';
import back from '../../assets/nadeshiko_back.webp';
import face from '../../assets/nadeshiko_face.webp';
import eyes from '../../assets/nadeshiko_eyes.webp';
import hair from '../../assets/nadeshiko_hair.webp';
import { t } from '../../i18n';

const LAYERS = [
  { key: 'back', src: back },
  { key: 'face', src: face },
  { key: 'eyes', src: eyes },
  { key: 'hair', src: hair },
] as const;
</script>

<template>
  <section class="section">
    <div class="container">
      <div class="band" data-bot-zone>
        <div class="text">
          <h2>{{ t('home.cta.title') }}</h2>
          <p class="lead">{{ t('home.cta.lead') }}</p>
          <ol class="steps">
            <li><span>1</span>{{ t('home.cta.s1') }}</li>
            <li><span>2</span>{{ t('home.cta.s2') }}</li>
            <li><span>3</span>{{ t('home.cta.s3') }}</li>
          </ol>
          <UiButton to="/maker" variant="primary" size="lg" icon="wand" icon-right="arrow-right">{{ t('home.cta.button') }}</UiButton>
        </div>
        <div class="flow" aria-hidden="true">
          <div class="svg-card">
            <div class="svg-head">
              <Icon name="layers" :size="13" />
              <span>nadeshiko.svg</span>
            </div>
            <div class="svg-grid">
              <figure v-for="l in LAYERS" :key="l.key">
                <img class="checker" :src="l.src" alt="" width="72" height="72" />
              </figure>
            </div>
          </div>
          <Icon name="arrow-right" :size="22" class="arrow" />
          <div class="out"><BotAvatar v-bind="nadeshiko" /></div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.section { padding: 0 0 clamp(40px, 6vw, 84px); }
.band {
  position: relative; overflow: hidden; isolation: isolate; display: grid; grid-template-columns: minmax(0, 1fr) auto;
  gap: 40px; align-items: center; padding: clamp(28px, 4vw, 54px); border-radius: var(--radius-xl); border: 1px solid var(--border); box-shadow: var(--shadow);
  background: radial-gradient(ellipse at 96% 100%, var(--glow-2), transparent 50%), linear-gradient(115deg, var(--surface), var(--brand-soft));
}
.band::after {
  content: ""; position: absolute; right: -10%; top: -40%; width: 60%; aspect-ratio: 1; z-index: -1;
  background: radial-gradient(circle, var(--glow), transparent 65%);
}
.text { display: grid; gap: 16px; justify-items: start; }
h2 { font-size: clamp(24px, 2.8vw, 30px); font-weight: 680; letter-spacing: -0.02em; }
:lang(zh-CN) h2 { letter-spacing: -0.005em; }
.lead { color: var(--text-2); font-size: 16px; }
.steps { list-style: none; margin: 4px 0 10px; padding: 0; display: grid; gap: 10px; }
.steps li { display: flex; align-items: center; gap: 12px; color: var(--text-2); font-size: 14.5px; }
.steps span {
  flex: none; width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; font-weight: 700;
  background: var(--surface); color: var(--brand-text); border: 1px solid var(--brand-line);
}
.flow { position: relative; min-width: 0; display: flex; align-items: center; gap: 18px; }
.svg-card {
  display: grid; gap: 8px; padding: 10px; border-radius: var(--radius-lg);
  background: var(--surface); border: 1px solid var(--border-strong); box-shadow: var(--shadow);
}
.svg-head {
  display: flex; align-items: center; gap: 6px; padding: 0 2px;
  font-family: var(--font-mono); font-size: 11.5px; color: var(--text-2);
}
.svg-head :deep(svg) { color: var(--brand-text); }
.svg-grid { display: grid; grid-template-columns: repeat(2, 68px); gap: 6px; }
.svg-grid figure { margin: 0; }
.svg-grid img {
  width: 68px; height: 68px; border-radius: var(--radius-sm); border: 1px solid var(--border); object-fit: contain;
  --tile: 10px;
}
.arrow { color: var(--brand-text); flex: none; }
.out { width: 156px; aspect-ratio: 1; display: grid; place-items: center; border-radius: 50%; border: 1px solid var(--brand-line); background: var(--glass); box-shadow: var(--shadow), 0 0 0 9px var(--glint); }
.out :deep(bot-avatar) { width: 132px; }
@media (max-width: 1020px) {
  .band { grid-template-columns: minmax(0, 1fr); }
  .flow { justify-content: center; }
}
@media (max-width: 560px) {
  .band { padding: 28px 14px; }
  .svg-grid { grid-template-columns: repeat(2, 54px); gap: 5px; }
  .svg-grid img { width: 54px; height: 54px; }
  .out { width: min(22vw, 106px); }
  .out :deep(bot-avatar) { width: min(20vw, 92px); }
  .flow { gap: 8px; }
  .svg-card { padding: 7px; }
  .svg-head { font-size: 10px; }
}
</style>
