<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import Icon from '../ui/Icon.vue';
import { DOC_PAGES, docMeta } from '../../lib/docs';
import { lang, t } from '../../i18n';
import { searchOpen } from '../../composables/search';

// Search over the docs' titles and section headings in the current language.
const router = useRouter();
const q = ref('');
const active = ref(0);
const dialog = ref<HTMLDialogElement | null>(null);
const input = ref<HTMLInputElement | null>(null);
const list = ref<HTMLElement | null>(null);

interface Hit { page: string; id?: string; title: string; text: string }

const entries = computed<Hit[]>(() =>
  DOC_PAGES.flatMap((page) => {
    const m = docMeta(lang.value, page);
    if (!m) return [];
    return [{ page, title: m.title, text: m.title }, ...m.headings.map((h) => ({ page, id: h.id, title: m.title, text: h.text }))];
  }),
);

const hits = computed(() => {
  const words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return entries.value.filter((e) => !e.id);
  return entries.value
    .map((e) => {
      const hay = `${e.text} ${e.title}`.toLowerCase();
      if (!words.every((w) => hay.includes(w))) return null;
      const score = (e.text.toLowerCase().startsWith(words[0]) ? 0 : 1) + (e.id ? 0.5 : 0);
      return { e, score };
    })
    .filter((x): x is { e: Hit; score: number } => !!x)
    .sort((a, b) => a.score - b.score)
    .slice(0, 30)
    .map((x) => x.e);
});

watch(q, () => {
  active.value = 0;
  if (list.value) list.value.scrollTop = 0;
});
watch(searchOpen, async (open) => {
  if (!open) {
    dialog.value?.close();
    return;
  }
  q.value = '';
  active.value = 0;
  await nextTick();
  if (!searchOpen.value) return;
  dialog.value?.showModal();
  input.value?.focus();
  if (list.value) list.value.scrollTop = 0;
});

function go(h: Hit | undefined) {
  if (!h) return;
  searchOpen.value = false;
  router.push({ path: `/docs/${h.page}`, hash: h.id ? `#${h.id}` : '' });
}
function move(d: number) {
  const n = hits.value.length;
  if (!n) return;
  active.value = (active.value + d + n) % n;
  nextTick(() => list.value?.querySelector('.on')?.scrollIntoView({ block: 'nearest' }));
}
function onKey(e: KeyboardEvent) {
  if (e.isComposing) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    searchOpen.value = false;
    return;
  }
  if (e.target !== input.value) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    move(e.key === 'ArrowDown' ? 1 : -1);
  } else if (e.key === 'Enter') {
    e.preventDefault();
    go(hits.value[active.value]);
  }
}

// ⌘K / Ctrl+K anywhere, "/" when not typing
function onGlobalKey(e: KeyboardEvent) {
  if (e.isComposing || e.repeat) return;
  const typing = (e.target as HTMLElement)?.closest?.('input, textarea, [contenteditable="true"]');
  if ((e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing && !searchOpen.value)) {
    e.preventDefault();
    searchOpen.value = !searchOpen.value;
  }
}
onMounted(() => addEventListener('keydown', onGlobalKey));
onBeforeUnmount(() => removeEventListener('keydown', onGlobalKey));
</script>

<template>
  <Teleport to="body">
    <dialog id="doc-search" ref="dialog" class="backdrop" role="dialog" aria-modal="true" :aria-label="t('nav.search')"
      @keydown="onKey" @cancel.prevent="searchOpen = false" @mousedown.self="searchOpen = false">
      <div class="panel">
        <div class="field">
          <Icon name="search" :size="21" />
          <input ref="input" v-model="q" type="search" role="combobox" :aria-label="t('nav.search')"
            aria-controls="doc-hits" aria-autocomplete="list" :aria-expanded="searchOpen"
            :aria-activedescendant="hits.length ? 'doc-hit-' + active : undefined"
            :placeholder="t('search.placeholder')" autocomplete="off" spellcheck="false" />
          <button type="button" class="dismiss" aria-keyshortcuts="Escape" :aria-label="t('common.close')" @click="searchOpen = false">
            <Icon name="x" :size="17" />
          </button>
        </div>
        <ul id="doc-hits" ref="list" class="hits" :class="{ filtered: q.trim() }" role="listbox" :aria-label="t('search.results')">
          <li v-if="!hits.length" class="empty" role="presentation"><span role="status">{{ t('search.empty') }}</span></li>
          <li v-for="(h, i) in hits" :id="'doc-hit-' + i" :key="h.page + '/' + (h.id ?? '')"
            role="option" :aria-selected="i === active" :class="{ on: i === active }"
            @mousemove="active = i" @click="go(h)">
            <span class="kind" aria-hidden="true"><template v-if="h.id">#</template><Icon v-else name="file" :size="17" /></span>
            <span class="txt">
              <span class="main">{{ h.text }}</span>
              <span v-if="q.trim()" class="sub">{{ h.id ? h.title : t('search.page') }}</span>
            </span>
            <Icon name="enter" :size="16" class="go" />
          </li>
        </ul>
        <div class="foot" :aria-label="t('search.keys')">
          <span><kbd>↑</kbd><kbd>↓</kbd> {{ t('search.select') }}</span>
          <span><kbd>Enter</kbd> {{ t('search.go') }}</span>
          <span><kbd>Esc</kbd> {{ t('common.close') }}</span>
        </div>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
:global(html:has(dialog.backdrop[open])) { overflow: hidden; }
.backdrop {
  position: fixed; inset: 0; margin: 0; width: 100%; height: 100%; max-width: none; max-height: none;
  border: none; background: transparent; color: var(--text); padding: min(13dvh, 118px) 16px 16px;
}
.backdrop::backdrop { background: var(--scrim); backdrop-filter: blur(8px); }
.panel {
  margin: 0 auto; width: min(596px, 100%); max-height: min(81dvh, 590px);
  display: grid; grid-template-rows: auto minmax(0, 1fr) auto; grid-template-columns: minmax(0, 1fr);
  background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-xl);
  box-shadow: var(--shadow-lg); overflow: hidden;
}
.field { position: relative; display: flex; align-items: center; gap: 12px; padding: 16px 16px 14px; }
.field > .icon { position: absolute; left: 29px; color: var(--text-3); pointer-events: none; }
.field input[type="search"] {
  flex: 1; height: 43px; font-size: 16px; padding: 0 12px 0 44px; border-radius: 11px;
  border: 1px solid var(--border); background: var(--bg-soft);
}
.dismiss {
  flex: none; display: grid; place-items: center; width: 34px; height: 34px; padding: 0;
  border: 0; border-radius: 50%; color: var(--text-2); background: var(--surface-2);
}
.dismiss:hover { color: var(--text); background: var(--surface-3); }
.hits {
  margin: 0; padding: 0 10px 10px; list-style: none; overflow-y: auto;
  scroll-padding-block: 6px; overscroll-behavior: contain;
}
.hits.filtered { max-height: calc(7 * 64px + 10px); }
.hits li {
  display: flex; align-items: center; gap: 13px; padding: 11px 15px;
  border-radius: 11px; cursor: pointer; color: var(--text-2); min-height: 48px;
}
.hits li.on { background: var(--brand-soft); color: var(--text); }
.hits li.empty { color: var(--text-3); justify-content: center; padding: 42px 24px; cursor: default; }
.kind { width: 20px; flex: none; display: grid; place-items: center; font-weight: 600; color: var(--text-3); }
.txt { flex: 1; min-width: 0; display: grid; gap: 2px; overflow-wrap: anywhere; }
.main { font-size: 15px; line-height: 21px; font-weight: 550; }
.sub { color: var(--text-3); font-size: 13px; line-height: 19px; }
.go { opacity: 0; }
.on .go { opacity: 1; }
.foot {
  display: flex; flex-wrap: wrap; gap: 12px 21px; padding: 13px 20px;
  border-top: 1px solid var(--border); font-size: 12.5px; color: var(--text-2); background: var(--bg-soft);
}
.foot span { display: flex; gap: 5px; align-items: center; }
@media (hover: none), (max-width: 480px) {
  .foot { display: none; }
  .backdrop { padding: 12px; }
  .field { padding-left: 12px; gap: 9px; }
  .field > .icon { left: 23px; }
  .field input[type="search"] { padding-left: 38px; }
}
@media (forced-colors: active) { .hits li.on { outline: 2px solid Highlight; outline-offset: -2px; } }
</style>
