<script setup lang="ts">
import { t } from '../../i18n';
export type LayerPreviewKey = 'backExtra' | 'back' | 'face' | 'hair' | 'eyes' | 'frontExtra';
defineProps<{ layers: { key: LayerPreviewKey; src: string }[] }>();
</script>

<template>
  <div id="layers" class="layers" :class="{ six: layers.length > 4 }">
    <figure v-for="l in layers" :key="l.key" :data-layer-key="l.key">
      <img class="checker" :src="l.src" :alt="t(`maker.layer.${l.key}`)" />
      <figcaption>{{ t(`maker.layer.${l.key}`) }}</figcaption>
    </figure>
  </div>
</template>

<style scoped>
.layers { display: grid; grid-template-columns: repeat(auto-fit, minmax(42px, 1fr)); gap: 7px; }
figure { min-width: 0; margin: 0; display: grid; gap: 5px; justify-items: center; align-content: start; }
img { --tile: 10px; width: 100%; max-width: 74px; aspect-ratio: 1; object-fit: contain; border-radius: 7px; border: 1px solid var(--border); }
figcaption { color: var(--text-2); font-size: 12px; line-height: 1.25; text-align: center; }
@media (min-width: 741px) and (max-width: 1020px), (max-width: 370px) {
  .layers.six { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .six img { max-width: 52px; }
}
</style>
