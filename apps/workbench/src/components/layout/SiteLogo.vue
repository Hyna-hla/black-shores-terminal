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
.logo { display: inline-flex; align-items: center; gap: 10px; width: fit-content; color: var(--text); font-weight: 720; font-size: 18px; letter-spacing: -.025em; }
.word { white-space: nowrap; }
.word:lang(zh-CN) { letter-spacing: .045em; font-size: 17px; }
.mark { filter: drop-shadow(0 3px 5px #0058ae20); }
@media (max-width: 960px) { .logo { gap: 7px; font-size: 16px; } .mark { width: 31px; height: 31px; } }
@media (max-width: 620px) { .header .word { display: none; } }
</style>
