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
  if (e.key === 'ArrowDown') (e.preventDefault(), move(1));
  else if (e.key === 'ArrowUp') (e.preventDefault(), move(-1));
  else if (e.key === 'Enter') (e.preventDefault(), go(hits.value[active.value]));
  else if (e.key === 'Escape') {
    e.preventDefault();
    searchOpen.value = false;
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
    <dialog ref="dialog" class="backdrop" role="dialog" aria-modal="true" :aria-label="t('nav.search')"
      @cancel.prevent="searchOpen = false" @mousedown.self="searchOpen = false">
      <div class="panel">
        <div class="field">
          <Icon name="search" :size="21" />
          <input ref="input" v-model="q" type="search" role="combobox" :aria-label="t('nav.search')"
            aria-controls="doc-hits" aria-autocomplete="list" :aria-expanded="searchOpen"
            :aria-activedescendant="hits.length ? 'doc-hit-' + active : undefined"
            :placeholder="t('search.placeholder')" autocomplete="off" spellcheck="false" @keydown="onKey" />
          <button type="button" class="dismiss" :aria-label="t('common.close')" @click="searchOpen = false">
            <kbd>Esc</kbd><Icon name="x" :size="18" />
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
  border: none; background: transparent; color: var(--text); padding: min(12dvh, 110px) 16px 16px;
}
.backdrop::backdrop { background: rgb(6 19 42 / 44%); backdrop-filter: blur(7px); }
.panel {
  margin: 0 auto; width: min(580px, 100%); max-height: min(81dvh, 580px);
  display: grid; grid-template-rows: auto minmax(0, 1fr) auto;
  background: var(--surface); border: 1px solid var(--border-strong); border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg), inset 0 1px var(--glint); overflow: hidden;
}
.field {
  display: flex; align-items: center; gap: 12px; padding: 0 18px;
  border-bottom: 1px solid var(--border); color: var(--brand-text);
}
.field:focus-within { border-bottom-color: var(--brand-line); box-shadow: inset 0 -1px var(--brand-line); }
.field input[type="search"], .field input[type="search"]:focus { border-radius: 0; flex: 1; height: 60px; border: 0; background: none; box-shadow: none; padding: 0; font-size: 16px; }
.dismiss { border: 0; padding: 6px 0 6px 6px; background: transparent; }
.dismiss:hover kbd { color: var(--brand-text); border-color: var(--brand-line); }
.dismiss .icon { display: none; }
.hits { margin: 0; padding: 8px; list-style: none; overflow-y: auto; overscroll-behavior: contain; }
.hits.filtered { max-height: calc(7 * 58px + 16px); scroll-padding: 8px; }
.hits li {
  display: flex; align-items: center; gap: 12px; padding: 10px 14px;
  border-radius: var(--radius-sm); cursor: pointer; color: var(--text-2); min-height: 46px;
}
.hits li.on { background: var(--brand-soft); color: var(--brand-text); }
.hits li.empty { color: var(--text-3); justify-content: center; padding: 42px 24px; cursor: default; }
.kind { width: 19px; display: grid; place-items: center; font-weight: 700; }
.txt { flex: 1; min-width: 0; display: grid; overflow-wrap: anywhere; }
.main { font-size: 14.5px; line-height: 20px; font-weight: 550; }
.sub { color: var(--text-2); font-size: 12.5px; line-height: 18px; }
.go { opacity: 0; }
.on .go { opacity: 1; }
.foot { display: flex; gap: 18px; padding: 12px 18px; border-top: 1px solid var(--border); font-size: 12px; color: var(--text-3); background: var(--bg-soft); }
.foot span { display: flex; gap: 5px; align-items: center; }
@media (hover: none), (max-width: 480px) {
  .foot, .dismiss kbd { display: none; }
  .dismiss .icon { display: block; }
  .backdrop { padding: 12px; }
}
</style>
