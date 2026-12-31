<script setup lang="ts">
export type StageBackdrop = 'default' | 'checker' | 'dark' | 'light';

withDefaults(defineProps<{ tall?: boolean; backdrop?: StageBackdrop }>(), { backdrop: 'default' });
</script>

<template>
  <div class="stage" :class="[{ tall, checker: backdrop === 'checker' }, 'bg-' + backdrop]" :data-backdrop="backdrop">
    <div v-if="$slots.header" class="stage-head"><slot name="header" /></div>
    <div class="content">
      <div v-if="backdrop !== 'checker'" class="lights" aria-hidden="true">
        <div class="dots" />
        <div class="glow" />
        <svg viewBox="0 0 500 360" fill="none" preserveAspectRatio="xMidYMid meet">
          <circle cx="250" cy="172" r="132" stroke="currentColor"/>
          <circle cx="250" cy="172" r="142" stroke="currentColor" stroke-width="4" stroke-dasharray="1 12.52"/>
          <ellipse cx="250" cy="296" rx="145" ry="18" stroke="currentColor"/>
          <ellipse cx="250" cy="296" rx="116" ry="13" stroke="currentColor"/>
          <path d="M250 19v19m-4-10h8M97 172h20m266 0h20M250 309v15M100 168v8m300-8v8" stroke="currentColor" stroke-width="1.6"/>
        </svg>
      </div>
      <slot />
    </div>
    <div v-if="$slots.footer" class="footer"><slot name="footer" /></div>
  </div>
</template>

<style scoped>
.stage {
  --stage-ink: #233f63;
  --stage-secondary: #435e7c;
  --stage-line: #558abc50;
  --stage-bg: #e9f2fd;
  --stage-shine: #a4d9ffae;
  --stage-bloom: #98efe06b;
  --stage-dot: #4275a331;
  --stage-panel: #fafdffdc;
  --stage-chip: #ffffffba;
  --stage-stroke: #4275a32e;
  --stage-accent: #1258b4;
  --stage-active: #e0efff;
  position: relative; isolation: isolate; display: flex; flex-direction: column; min-width: 0;
  border: 1px solid var(--stage-stroke); border-radius: var(--radius-xl); overflow: hidden;
  background-color: var(--stage-bg); color: var(--stage-ink);
  box-shadow: var(--shadow), inset 0 1px var(--glint);
}
:root[data-theme="dark"] .stage:not(.bg-light), .stage.bg-dark {
  --stage-ink: #f0f8ff;
  --stage-secondary: #b7cce6;
  --stage-line: #93d6ff56;
  --stage-bg: #11243d;
  --stage-shine: #3065adbd;
  --stage-bloom: #1f879a75;
  --stage-dot: #b3d7ff32;
  --stage-panel: #102138e8;
  --stage-chip: #233750d9;
  --stage-stroke: #8db1de40;
  --stage-accent: #9aceff;
  --stage-active: #274d77;
}
.stage-head, .footer {
  min-width: 0; line-height: 1.45; background: var(--stage-panel); backdrop-filter: blur(14px);
}
.stage-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 14px 18px; gap: 12px; border-bottom: 1px solid var(--stage-stroke);
}
.content {
  display: grid; flex: 1; place-items: center; position: relative; isolation: isolate;
  min-width: 0; min-height: 240px; padding: 22px 16px; overflow: hidden;
}
.tall .content { min-height: clamp(340px, 45vh, 460px); }
.lights, .dots, .glow, .lights svg { position: absolute; inset: 0; pointer-events: none; }
.lights { z-index: -1; }
.dots { background: radial-gradient(var(--stage-dot) .85px, transparent .95px) center / 16px 16px; }
.glow {
  background: radial-gradient(ellipse 28% 6% at 50% 82%, #1b477e4f, transparent 90%),
    radial-gradient(ellipse 46% 75% at 42% 42%, var(--stage-shine), transparent 90%),
    radial-gradient(ellipse 48% 80% at 74% 85%, var(--stage-bloom), transparent 90%);
}
.lights svg { margin: auto; height: 99%; width: 100%; color: var(--stage-line); }
.footer { padding: 14px 16px; border-top: 1px solid var(--stage-stroke); display: grid; justify-items: center; gap: 12px; }
.bg-checker { --tile: 22px; }
@media (max-width: 960px) { .tall .content { min-height: 290px; } }
@media (max-width: 560px) {
  .stage-head { padding: 12px 14px; }
  .footer { padding: 12px; }
  .content { padding: 20px 10px; }
}
</style>
