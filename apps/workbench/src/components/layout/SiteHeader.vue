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
        <button type="button" class="search tool-btn" :aria-label="t('nav.search')" aria-haspopup="dialog" aria-keyshortcuts="Control+k Meta+k /" @click="searchOpen = true">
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
  background: var(--header-bg); backdrop-filter: saturate(1.4) blur(20px);
  border-bottom: 1px solid var(--border); box-shadow: inset 0 1px var(--glint);
}
.inner { display: flex; height: 100%; align-items: center; gap: clamp(24px, 4vw, 56px); }
.nav { display: flex; height: 100%; gap: clamp(12px, 2vw, 28px); }
.nav a {
  display: inline-flex; align-items: center; position: relative; padding: 0 4px; white-space: nowrap;
  font-size: 14px; font-weight: 600; color: var(--text-2); transition: color var(--press);
}
.nav a:hover, .nav a.on { color: var(--brand-text); }
.nav a.on::after { content: ""; position: absolute; bottom: -1px; left: 4px; right: 4px; height: 3px; border-radius: 2px; background: var(--brand); }
.tools { display: flex; align-items: center; gap: 4px; margin-left: auto; }
.search {
  background: color-mix(in srgb, var(--surface-2) 66%, transparent);
  color: var(--text-3); border-color: var(--border); padding: 0 7px 0 11px; font-weight: 450;
  gap: 8px; margin-right: 12px; min-width: clamp(182px, 16.8vw, 240px);
}
.search:hover { background: var(--surface); border-color: var(--border-strong); }
.keys { margin-left: auto; }
@media (max-width: 860px) {
  .inner { gap: 20px; }
  .search { min-width: 36px; padding: 0; background: none; margin: 0; border-color: transparent; }
  .search .label, .keys { display: none; }
}
@media (max-width: 620px) {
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
