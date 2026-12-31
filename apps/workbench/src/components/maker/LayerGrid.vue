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
.layers { display: grid; grid-template-columns: repeat(auto-fit, minmax(52px, 1fr)); gap: 8px; }
.layers.six { grid-template-columns: repeat(6, minmax(0, 1fr)); }
figure { min-width: 0; margin: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; justify-items: center; align-content: start; }
img {
  --tile: 10px; width: 100%; max-width: 74px; aspect-ratio: 1; object-fit: contain;
  border-radius: 8px; border: 1px solid var(--border);
}
figcaption { color: var(--text-2); font-size: 12px; line-height: 1.35; text-align: center; text-wrap: balance; }
@container (max-width: 330px) {
  .layers { gap: 7px 5px; }
  .layers img { max-width: 48px; }
}
@container (max-width: 268px) {
  .layers.six { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
</style>
