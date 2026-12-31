<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { ROSTER_CHARACTERS, ROSTER_GAMES, type DemoAvatar } from '../../lib/avatars';
import { lang, t } from '../../i18n';
import { moveChoice } from '../../composables/choice';
import Icon from '../ui/Icon.vue';

const props = defineProps<{ avatars: DemoAvatar[]; label: string }>();
const model = defineModel<string>({ required: true });
const activeGame = ref('all');
const query = ref('');
const picker = ref<HTMLElement>();
const canScrollUp = ref(false);
const canScrollDown = ref(false);
function measure() {
  const el = picker.value;
  canScrollUp.value = !!el && el.scrollTop > 1;
  canScrollDown.value = !!el && el.scrollHeight - el.scrollTop > el.clientHeight + 1;
}
function pageBy(direction: number) {
  const el = picker.value;
  if (el) el.scrollBy({ top: direction * el.clientHeight, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
const filterPills = computed(() => [
  { id: 'all', label: t('home.play.all'), count: props.avatars.length, color: 'var(--brand)' },
  ...ROSTER_GAMES.map(g => ({
    id: g.id, label: lang.value === 'zh' ? g.nameZh : g.nameEn,
    count: ROSTER_CHARACTERS.filter(c => c.gameId === g.id).length, color: g.accentColor,
  })),
]);
const matches = computed(() => {
  const q = query.value.trim().toLowerCase();
  return props.avatars.filter(a => {
    if (activeGame.value !== 'all' && a.gameId !== activeGame.value) return false;
    if (!q) return true;
    const spec = ROSTER_CHARACTERS.find(c => c.id === a.id);
    return [a.name, a.id, spec?.nameEn, spec?.nameZh].some(x => x?.toLowerCase().includes(q));
  });
});
const tabStop = computed(() => matches.value.find(a => a.id === model.value)?.id ?? matches.value[0]?.id);
function clear() { activeGame.value = 'all'; query.value = ''; }
function reveal() {
  const list = picker.value;
  const item = list?.querySelector<HTMLElement>('[aria-checked="true"]');
  if (!list || !item) return;
  const offset = item.getBoundingClientRect().top - list.getBoundingClientRect().top;
  if (offset < 0 || offset + item.offsetHeight > list.clientHeight) list.scrollTop += offset - 3;
}
watch(picker, (el, _, cleanup) => {
  if (!el) return;
  const observer = new ResizeObserver(measure);
  observer.observe(el);
  cleanup(() => observer.disconnect());
});
watch(matches, measure, { flush: 'post' });
watch([activeGame, query], () => { if (picker.value) picker.value.scrollTop = 0; });
watch(model, id => {
  if (!matches.value.some(a => a.id === id)) clear();
  nextTick(reveal);
});
</script>

<template>
  <div class="picker-wrap">
    <div class="toolbar">
      <label class="find">
        <Icon name="search" :size="15" />
        <input v-model="query" type="search" :aria-label="t('home.play.search')" :placeholder="t('home.play.search')" />
      </label>
      <template v-if="canScrollUp || canScrollDown">
        <button type="button" class="tool-btn" :disabled="!canScrollUp" aria-controls="roster-panel"
          :title="t('home.play.prev')" :aria-label="t('home.play.prev')" @click="pageBy(-1)"><Icon name="arrow-up" /></button>
        <button type="button" class="tool-btn" :disabled="!canScrollDown" aria-controls="roster-panel"
          :title="t('home.play.next')" :aria-label="t('home.play.next')" @click="pageBy(1)"><Icon name="arrow-down" /></button>
      </template>
    </div>
    <div class="filter-row" role="tablist" :aria-label="label" @keydown="moveChoice">
      <button v-for="pill in filterPills" :key="pill.id" type="button" role="tab" class="filter-pill"
        :class="{ on: activeGame === pill.id }" :data-game-filter="pill.id" :aria-selected="activeGame === pill.id"
        :tabindex="activeGame === pill.id ? 0 : -1" aria-controls="roster-panel" @click="activeGame = pill.id">
        <span v-if="pill.id !== 'all'" class="pill-dot" :style="{ background: pill.color }" />
        <span>{{ pill.label }}</span><small>{{ pill.count }}</small>
      </button>
    </div>
    <div id="roster-panel" role="tabpanel" :aria-label="label">
      <div v-if="matches.length" ref="picker" class="picker" role="radiogroup" @scroll.passive="measure" :aria-label="label" @keydown="moveChoice">
        <button v-for="a in matches" :key="a.id" type="button" role="radio" :aria-checked="model === a.id"
          :data-char-id="a.id" :data-game-id="a.gameId" :class="{ on: model === a.id }"
          :tabindex="tabStop === a.id ? 0 : -1" :style="{ '--tint': a.accentColor }"
          :title="a.gameLabel + ' · ' + a.name" @click="model = a.id">
          <span class="thumb" aria-hidden="true">
            <img v-if="a.portrait" :src="a.portrait" alt="" width="40" height="40" loading="lazy" decoding="async" />
            <Icon v-else name="smile" :size="20" />
          </span>
          <span class="char-name">{{ a.name }}</span>
          <span v-if="model === a.id" class="check"><Icon name="check" :size="11" /></span>
        </button>
      </div>
      <div v-else class="empty" role="status">{{ t('home.play.empty') }}
        <button type="button" @click="clear">{{ t('home.play.resetFilter') }}</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.picker-wrap { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; container-type: inline-size; }
.toolbar { display: flex; align-items: center; gap: 6px; }
.toolbar button { border-color: var(--border); color: var(--brand-text); }
.toolbar button:disabled { background: var(--bg-soft); color: var(--border-strong); }
.find { flex: 1; min-width: 0; display: flex; align-items: center; gap: 9px; position: relative; color: var(--text-3); }
.find svg { position: absolute; left: 12px; pointer-events: none; }
.find input { width: 100%; padding: 7px 10px 7px 36px; font-size: 13px; background: var(--bg-soft); border-color: var(--border); }
.find input:focus { border-color: var(--brand); }
.filter-row { display: flex; flex-wrap: wrap; gap: 6px; }
.filter-pill {
  display: inline-flex; align-items: center; gap: 6px; min-height: 30px;
  padding: 4px 9px; border-radius: var(--radius-sm);
  border: 1px solid var(--border); background: var(--surface);
  color: var(--text-2); font-size: 12px; font-weight: 550; cursor: pointer;
  transition: border-color var(--press), background-color var(--press);
}
.filter-pill small { font: 12px var(--font-mono); color: var(--text-3); }
.filter-pill.on { color: var(--on-brand); background: var(--brand); border-color: var(--brand); }
.filter-pill.on small { color: inherit; }
.pill-dot { width: 6px; height: 6px; border-radius: 50%; flex: none; }
.picker {
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px;
  max-height: 198px; overflow-y: auto; padding: 3px 7px 3px 3px; margin: -3px;
  scroll-padding: 3px; overscroll-behavior: contain; scroll-snap-type: y proximity;
}
.picker button {
  position: relative; display: flex; gap: 7px; align-items: center; min-height: 58px; padding: 6px 8px;
  text-align: left; border: 1px solid var(--border); border-radius: 10px;
  background: linear-gradient(108deg, color-mix(in srgb, var(--tint) 9%, var(--surface)), var(--surface));
  color: var(--text-2); font-size: 13px; line-height: 1.35; font-weight: 600; scroll-snap-align: start;
  transition: border-color var(--press), color var(--press), transform var(--press);
}
.picker .on {
  color: var(--brand-text); border-color: var(--brand); background: var(--brand-soft);
  box-shadow: inset 0 0 0 .5px var(--brand);
}
.check {
  display: grid; place-items: center; border-radius: 50%; width: 15px; height: 15px;
  position: absolute; right: 3px; top: 3px; background: var(--brand); color: var(--on-brand);
}
.char-name { min-width: 0; overflow-wrap: anywhere; }
.picker button.on .char-name { padding-right: 3px; }
.thumb { flex: none; display: grid; place-items: center; width: 40px; height: 40px; color: var(--text-3); }
.thumb img { object-fit: contain; }
.empty { color: var(--text-3); text-align: center; padding: 32px 0; font-size: 14px; }
.empty button { margin-left: 6px; border: 0; color: var(--brand-text); background: none; font-weight: 600; }
@media (hover: hover) and (pointer: fine) {
  .filter-pill:hover:not(.on), .picker button:hover:not(.on) { border-color: var(--brand-line); color: var(--brand-text); }
}
@media (prefers-reduced-motion: no-preference) { .picker button:active { transform: scale(.98); } }
.picker:lang(en) { grid-template-columns: repeat(3, minmax(0, 1fr)); }
@container (max-width: 510px) {
  .picker { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .picker:lang(en) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container (max-width: 372px) {
  .picker { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .picker button { padding: 5px 6px; gap: 5px; }
  .thumb, .thumb img { width: 36px; height: 36px; }
}
</style>
