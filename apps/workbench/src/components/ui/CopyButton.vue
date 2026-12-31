<script setup lang="ts">
import UiButton from './UiButton.vue';
import { useCopy } from '../../composables/copy';
import { t } from '../../i18n';

/** A button that copies `text`; its label turns into "Copied" for a moment. */
const props = withDefaults(defineProps<{ text: string; label?: string; variant?: 'primary' | 'secondary' | 'soft' | 'ghost'; size?: 'sm' | 'md' }>(), {
  variant: 'secondary',
  size: 'md',
});
const { copied, failed, copy } = useCopy();
</script>

<template>
  <UiButton :class="{ copied, failed }" :variant="copied ? 'soft' : variant" :size="size" :icon="copied ? 'check' : 'copy'" @click="copy(props.text)">
    <span class="feedback" aria-live="polite">
      <span v-if="!failed" aria-hidden="true" class="reserve">{{ label ?? t('common.copy') }}</span>
      <span>{{ failed ? t('common.copyFailed') : copied ? t('common.copied') : (label ?? t('common.copy')) }}</span>
    </span>
  </UiButton>
</template>

<style scoped>
.feedback { display: grid; }
.feedback span { grid-area: 1 / 1; }
.reserve { visibility: hidden; }
.copied { color: var(--success); background: color-mix(in srgb, var(--success) 8%, var(--surface)); }
.failed { color: var(--danger); background: var(--surface); border-color: currentColor; }
</style>
