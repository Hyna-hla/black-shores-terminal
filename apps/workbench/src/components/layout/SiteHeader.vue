<script setup lang="ts">
import { useRoute } from 'vue-router';
import SiteLogo from './SiteLogo.vue';
import ThemeToggle from './ThemeToggle.vue';
import LangSwitch from './LangSwitch.vue';
import Icon from '../ui/Icon.vue';
import { searchOpen } from '../../composables/search';
import { t } from '../../i18n';

const route = useRoute();
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
</script>

<template>
  <header class="header">
    <div class="container inner">
      <SiteLogo />
      <nav class="nav" :aria-label="t('nav.menu')">
        <RouterLink to="/" :class="{ on: route.name === 'home' }">{{ t('nav.home') }}</RouterLink>
        <RouterLink to="/maker" :class="{ on: route.name === 'maker' }">{{ t('nav.maker') }}</RouterLink>
        <RouterLink to="/docs" :class="{ on: route.name === 'docs' }" :aria-current="route.name === 'docs' ? 'page' : undefined">{{ t('nav.docs') }}</RouterLink>
      </nav>
      <div class="tools">
        <button type="button" class="search tool-btn" :aria-label="t('nav.search')" aria-haspopup="dialog" :aria-expanded="searchOpen" aria-controls="doc-search" aria-keyshortcuts="Control+k Meta+k /" @click="searchOpen = true">
          <Icon name="search" :size="16" />
          <span class="label">{{ t('nav.search') }}</span>
          <kbd class="keys">{{ isMac ? '⌘' : 'Ctrl' }} K</kbd>
        </button>
        <LangSwitch />
        <ThemeToggle />
        <a class="icon-btn tool-btn github" href="https://github.com/Hyna-hla/black-shores-terminal" target="_blank" rel="noopener noreferrer"
          aria-label="GitHub" title="GitHub">
          <Icon name="github" :size="18" />
        </a>
      </div>
    </div>
  </header>
</template>

<style scoped>
.header {
  position: sticky; top: 0; z-index: 50; height: var(--header-h);
  background: var(--header-bg); backdrop-filter: blur(20px);
  border-bottom: 1px solid var(--border);
}
.inner { display: flex; height: 100%; align-items: center; gap: clamp(28px, 4.5vw, 64px); }
.nav { display: flex; align-items: center; gap: clamp(16px, 2.1vw, 30px); }
.nav a {
  display: inline-flex; align-items: center; position: relative; padding: 0 4px; height: 36px;
  border-radius: 6px; white-space: nowrap; font-size: 14px; font-weight: 550;
  color: var(--text-2); transition: color var(--press);
}
.nav a:hover, .nav a.on { color: var(--text); }
.nav a.on::after {
  content: ""; position: absolute; top: calc(50% + var(--header-h) / 2 - 2px);
  left: 4px; right: 4px; height: 2px; border-radius: 2px; background: currentColor;
}
.tools { display: flex; align-items: center; gap: 5px; margin-left: auto; }
.search {
  background: var(--surface-2); color: var(--text-3); padding: 0 7px 0 11px; font-weight: 450;
  gap: 8px; margin-right: 10px; min-width: clamp(188px, 16vw, 228px);
}
.search:hover { background: var(--surface-3); }
.keys { margin-left: auto; border-color: var(--border); }
.github { position: relative; margin-left: 10px; }
.github::before { content: ""; position: absolute; left: -8px; width: 1px; height: 16px; background: var(--border-strong); }
@media (max-width: 960px) {
  .inner { gap: 24px; }
  .nav { gap: 14px; }
  .tools { gap: 3px; }
  .search { min-width: 170px; margin-right: 4px; }
}
@media (max-width: 780px) {
  .search { min-width: 36px; padding: 0; background: none; margin: 0; }
  .search .label, .keys { display: none; }
}
@media (max-width: 640px) {
  .inner { gap: 12px; }
  .nav { gap: 9px; }
  .nav a { font-size: 13px; padding: 0 2px; }
  .tools { gap: 0; }
  .github { display: none; }
  .tools :deep(.tool-btn) { padding: 0; min-width: 34px; }
}
@media (max-width: 370px) {
  .inner { gap: 8px; padding-inline: 10px; }
  .nav { gap: 6px; }
  .tools :deep(.tool-btn) { min-width: 30px; }
}
</style>
