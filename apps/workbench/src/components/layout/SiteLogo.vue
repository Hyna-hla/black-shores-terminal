<script setup lang="ts">
import { t } from '../../i18n';
</script>

<template>
  <RouterLink to="/" class="logo" :aria-label="t('site.title')">
    <img src="/studio.svg" class="mark" alt="" width="35" height="35" />
    <span class="word">{{ t('site.brand') }}</span>
  </RouterLink>
</template>

<style scoped>
.logo { display: inline-flex; align-items: center; gap: 10px; width: fit-content; color: var(--text); border-radius: 8px; font-weight: 670; font-size: 18px; letter-spacing: -.025em; }
.word { white-space: nowrap; }
.word:lang(zh-CN) { letter-spacing: .045em; font-size: 17px; }
.mark { width: 32px; height: 32px; filter: grayscale(1) contrast(1.24) brightness(.88); }
:root[data-theme="dark"] .mark { filter: grayscale(1) contrast(1.18) invert(.9); }
@media (max-width: 960px) { .logo { gap: 7px; font-size: 16px; } .mark { width: 31px; height: 31px; } }
@media (max-width: 640px) { .header .word { display: none; } }
</style>
