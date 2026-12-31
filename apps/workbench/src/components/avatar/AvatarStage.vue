<script setup lang="ts">
export type StageBackdrop = 'default' | 'checker' | 'dark' | 'light';

withDefaults(defineProps<{ tall?: boolean; backdrop?: StageBackdrop }>(), { backdrop: 'default' });
</script>

<template>
  <div class="stage" :class="[{ tall, checker: backdrop === 'checker' }, 'bg-' + backdrop]" :data-backdrop="backdrop">
    <div v-if="$slots.header" class="stage-head"><slot name="header" /></div>
    <div class="content">
      <div v-if="backdrop !== 'checker'" class="lights" aria-hidden="true">
        <i /><i /><i /><i />
      </div>
      <slot />
    </div>
    <div v-if="$slots.footer" class="footer"><slot name="footer" /></div>
  </div>
</template>

<style scoped>
/* An explicit backdrop is independent of the surrounding site theme. */
.stage {
  --stage-ink: #292c31;
  --stage-secondary: #555a63;
  --stage-bg: #eff0f2;
  --stage-panel: #fcfcfd;
  --stage-chip: #f1f2f4;
  --stage-stroke: #d9dbe0;
  --stage-accent: #35383e;
  --stage-active: #e3e5e8;
  --stage-dot: #d0d2d7;
  --stage-focus: #265f9d;
  --stage-live: #408068;
  position: relative; display: flex; flex-direction: column; min-width: 0;
  border: 1px solid var(--stage-stroke); border-radius: var(--radius-xl); overflow: hidden;
  background-color: var(--stage-bg); color: var(--stage-ink); box-shadow: var(--shadow);
}
:root[data-theme="dark"] .stage:not(.bg-light), .stage.bg-dark {
  --stage-ink: #e7e8eb;
  --stage-secondary: #b4b7bf;
  --stage-bg: #1d1e21;
  --stage-panel: #26272b;
  --stage-chip: #303136;
  --stage-stroke: #414349;
  --stage-accent: #e0e2e6;
  --stage-active: #414349;
  --stage-dot: #393b41;
  --stage-focus: #9ac6f2;
  --stage-live: #83b99f;
}
.stage-head, .footer { min-width: 0; line-height: 1.45; background: var(--stage-panel); }
.stage-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 15px 19px; gap: 12px; border-bottom: 1px solid var(--stage-stroke);
}
.content {
  display: grid; grid-template-columns: minmax(0, 1fr); flex: 1; place-items: center; position: relative; isolation: isolate;
  min-width: 0; min-height: 240px; padding: 22px 16px;
}
.tall .content { min-height: clamp(320px, 44vh, 440px); }
.lights {
  position: absolute; inset: 0; pointer-events: none; z-index: -1;
  background: radial-gradient(var(--stage-dot) .85px, transparent 1px) center / 18px 18px;
}
.lights i {
  position: absolute; width: 13px; height: 13px; border: solid var(--stage-secondary);
  border-width: 1px 0 0 1px; opacity: .5;
}
.lights i:nth-child(1) { left: 18px; top: 18px; }
.lights i:nth-child(2) { right: 18px; top: 18px; transform: rotate(90deg); }
.lights i:nth-child(3) { right: 18px; bottom: 18px; transform: rotate(180deg); }
.lights i:nth-child(4) { left: 18px; bottom: 18px; transform: rotate(270deg); }
.footer {
  display: grid; grid-template-columns: minmax(0, 1fr); justify-items: center; gap: 13px; container-type: inline-size;
  padding: 15px 16px; border-top: 1px solid var(--stage-stroke);
}
.bg-checker { --tile: 22px; }
@media (max-width: 960px) { .tall .content { min-height: 290px; } }
@media (max-width: 560px) {
  .stage-head { padding: 12px 14px; }
  .footer { padding: 12px; }
  .content { padding: 20px 10px; }
}
</style>
