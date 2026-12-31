<script setup lang="ts">
import Icon from '../ui/Icon.vue';
import { lang, setLang, t } from '../../i18n';
</script>

<template>
  <button type="button" class="lang tool-btn" :title="t('nav.lang')" :aria-label="t('nav.lang')" @click="setLang(lang === 'zh' ? 'en' : 'zh')">
    <Icon name="languages" :size="17" />
    <span>{{ t('nav.langShort') }}</span>
  </button>
</template>

<style scoped>
@media (max-width: 620px) { span { display: none; } }
</style>
