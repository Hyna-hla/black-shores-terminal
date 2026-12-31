<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { useRoute } from 'vue-router';
import DocsSidebar from '../components/docs/DocsSidebar.vue';
import DocsToc from '../components/docs/DocsToc.vue';
import DocsPager from '../components/docs/DocsPager.vue';
import MarkdownContent from '../components/docs/MarkdownContent.vue';
import UiButton from '../components/ui/UiButton.vue';
import Icon from '../components/ui/Icon.vue';
import { DOC_GROUPS, loadDoc, type DocPage } from '../lib/docs';
import { lang, t } from '../i18n';

const route = useRoute();
const page = computed(() => String(route.params.page));
const doc = shallowRef<DocPage | null>(null);
const missing = ref(false);
const menuOpen = ref(false);
const menu = ref<HTMLButtonElement>();
const sidebar = ref<HTMLElement>();
watch(menuOpen, (open) => {
  if (open) sidebar.value?.querySelector<HTMLElement>('a[aria-current="page"], a.on')?.focus({ preventScroll: true });
}, { flush: 'post' });
function closeMenu() {
  if (!menuOpen.value) return;
  menuOpen.value = false;
  menu.value?.focus({ preventScroll: true });
}
const group = computed(() => DOC_GROUPS.find((g) => g.pages.includes(page.value)));

let token = 0;
watch(
  [page, lang],
  async ([p, l]) => {
    const mine = ++token;
    menuOpen.value = false;
    const load = loadDoc(l, p);
    if (!load) {
      doc.value = null;
      missing.value = true;
      return;
    }
    const d = await load;
    if (mine !== token) return; // a newer page was asked for meanwhile
    doc.value = d;
    missing.value = false;
    document.title = `${d.title} · ${t('site.brand')}`;
  },
  { immediate: true },
);
</script>

<template>
  <div class="container docs" @keydown.esc="closeMenu">
    <div class="mobilebar">
      <button ref="menu" type="button" class="menu" aria-controls="doc-menu" :aria-expanded="menuOpen" @click="menuOpen = !menuOpen">
        <Icon :name="menuOpen ? 'x' : 'menu'" :size="16" /> {{ t('docs.menu') }}
      </button>
      <span v-if="doc" class="crumb">{{ doc.title }}</span>
    </div>

    <aside id="doc-menu" ref="sidebar" class="sidebar" :class="{ open: menuOpen }">
      <DocsSidebar :page="page" @navigate="closeMenu" />
    </aside>
    <div v-if="menuOpen" class="scrim" @click="closeMenu" />

    <article class="content">
      <template v-if="doc">
        <p v-if="group" class="eyebrow"><Icon name="book" :size="15" />{{ t('nav.docs') }} <span>/</span> {{ t(group.title) }}</p>
        <h1>{{ doc.title }}</h1>
        <MarkdownContent :html="doc.html" />
        <DocsPager :page="page" />
      </template>
      <div v-else-if="missing" class="missing">
        <p>{{ t('docs.notFound') }}</p>
        <UiButton to="/docs" icon="book">{{ t('docs.backHome') }}</UiButton>
      </div>
    </article>

    <aside class="toc-col">
      <DocsToc v-if="doc" :page="page" :headings="doc.headings" />
    </aside>
  </div>
</template>

<style scoped>
:global(html:has(.docs)) { background: var(--paper); }
.docs { display: grid; grid-template-columns: 192px minmax(0, 1fr) 178px; gap: clamp(34px, 4.2vw, 58px); }
.sidebar, .toc-col {
  position: sticky; top: var(--header-h); align-self: start; max-height: calc(100dvh - var(--header-h));
  overflow-y: auto; padding: 46px 5px 38px; scroll-padding-block: 8px;
}
.sidebar { margin-left: -5px; }
.content { min-width: 0; max-width: 740px; width: 100%; justify-self: center; padding: 44px 0 80px; }
.eyebrow {
  display: flex; align-items: center; gap: 9px; font-size: 13px; font-weight: 600;
  color: var(--text-3); margin-bottom: 13px;
}
.eyebrow span { font-weight: 400; }
h1 { font-size: clamp(30px, 3.1vw, 38px); font-weight: 680; margin-bottom: 18px; }
.missing { display: grid; gap: 18px; justify-items: start; padding: 60px 0; color: var(--text-2); }
.mobilebar, .scrim { display: none; }
@media (max-width: 1100px) {
  .docs { grid-template-columns: 190px minmax(0, 1fr); gap: 36px; }
  .toc-col { display: none; }
}
@media (max-width: 860px) {
  :global(html:has(.docs)) { scroll-padding-top: calc(var(--header-h) + 60px); }
  .docs { grid-template-columns: minmax(0, 1fr); gap: 0; --bar-h: 46px; }
  .mobilebar {
    display: flex; align-items: center; gap: 14px; position: sticky; top: var(--header-h); z-index: 30;
    margin: 0 calc(-1 * var(--gutter)); padding: 0 var(--gutter); height: var(--bar-h);
    background: var(--header-bg); backdrop-filter: blur(16px); border-bottom: 1px solid var(--border);
  }
  .menu {
    flex: none; display: inline-flex; align-items: center; gap: 7px; border: 0; background: none; padding: 7px 4px; margin-left: -4px; border-radius: var(--radius-xs);
    font-size: 13px; font-weight: 600; color: var(--brand-text);
  }
  .crumb { color: var(--text-2); font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sidebar {
    position: fixed; z-index: 45; top: calc(var(--header-h) + var(--bar-h)); left: 0; bottom: 0; width: min(310px, 85vw);
    height: calc(100dvh - var(--header-h) - var(--bar-h)); max-height: none;
    margin: 0; padding: 24px 20px 36px; background: var(--surface); border-right: 1px solid var(--border);
    visibility: hidden; transform: translateX(-102%); overscroll-behavior: contain;
    transition: transform .2s var(--ease), visibility 0s linear .2s;
  }
  .sidebar.open { transform: none; visibility: visible; transition-delay: 0s; box-shadow: var(--shadow-lg); }
  .scrim { display: block; position: fixed; inset: calc(var(--header-h) + var(--bar-h)) 0 0; z-index: 44; background: var(--scrim); }
  .content { padding-block: 28px 48px; }
  .eyebrow { display: none; }
}
</style>
