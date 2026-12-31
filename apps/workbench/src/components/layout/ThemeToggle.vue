<script setup lang="ts">
import { computed } from 'vue';
import { theme, toggleTheme } from '../../composables/theme';
import Icon from '../ui/Icon.vue';
import { t } from '../../i18n';

const label = computed(() => t(theme.value === 'dark' ? 'nav.toLight' : 'nav.toDark'));
</script>

<template>
  <button type="button" class="icon-btn tool-btn theme" :aria-label="label" :title="label" @click="toggleTheme">
    <Icon :name="theme === 'dark' ? 'sun' : 'moon'" :size="18" />
  </button>
</template>

<style scoped>
.theme:hover { color: var(--brand-text); }
</style>
