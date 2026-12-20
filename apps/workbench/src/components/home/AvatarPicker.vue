<script setup lang="ts">
import { computed, ref } from 'vue';
import type { DemoAvatar } from '../../lib/avatars';
import { ROSTER_CHARACTERS, ROSTER_GAMES } from '../../lib/avatars';
import { lang } from '../../i18n';

const props = defineProps<{ avatars: DemoAvatar[]; label: string }>();
const model = defineModel<string>({ required: true });

const activeGame = ref<string>('all');

const gameCounts = computed<Record<string, number>>(() => {
  const counts: Record<string, number> = { all: ROSTER_CHARACTERS.length };
  for (const g of ROSTER_GAMES) counts[g.id] = 0;
  for (const c of ROSTER_CHARACTERS) {
    counts[c.gameId] = (counts[c.gameId] ?? 0) + 1;
  }
  return counts;
});

const filterPills = computed(() => {
  const isZh = lang.value === 'zh';
  return [
    { id: 'all', label: `${isZh ? '全部' : 'All'} (${gameCounts.value.all})`, color: '#7fe3ff' },
    ...ROSTER_GAMES.map((g) => ({
      id: g.id,
      label: `${isZh ? g.nameZh : g.nameEn} (${gameCounts.value[g.id] ?? 0})`,
      color: g.accentColor,
    })),
  ];
});

const filteredAvatars = computed(() => {
  if (activeGame.value === 'all') return props.avatars;
  return props.avatars.filter((a) => a.gameId === activeGame.value);
});
</script>

<template>
  <div class="picker-wrap">
    <div class="filter-row" role="tablist" :aria-label="label">
      <button
        v-for="pill in filterPills"
        :key="pill.id"
        type="button"
        role="tab"
        class="filter-pill"
        :class="{ on: activeGame === pill.id }"
        :data-game-filter="pill.id"
        :aria-selected="activeGame === pill.id"
        @click="activeGame = pill.id"
      >
        <span class="pill-dot" :style="{ background: pill.color }" />
        <span>{{ pill.label }}</span>
      </button>
    </div>

    <div class="picker" role="radiogroup" :aria-label="label">
      <button
        v-for="a in filteredAvatars"
        :key="a.id"
        type="button"
        role="radio"
        :aria-checked="model === a.id"
        :data-char-id="a.id"
        :data-game-id="a.gameId"
        :class="{ on: model === a.id }"
        @click="model = a.id"
      >
        <span class="char-dot" :style="{ background: a.accentColor }" />
        <span class="char-name">{{ a.name }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.picker-wrap { display: grid; gap: 10px; }
.filter-row { display: flex; flex-wrap: wrap; gap: 6px; }
.filter-pill {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 4px 10px; border-radius: 999px;
  border: 1px solid var(--border); background: var(--surface);
  color: var(--text-3); font: inherit; font-size: 11.5px; font-weight: 560;
  cursor: pointer; transition: border-color 0.15s, background-color 0.15s, color 0.15s;
}
.filter-pill:hover { border-color: var(--border-strong); color: var(--text); }
.filter-pill.on { border-color: var(--brand); background: var(--brand-soft); color: var(--text); }
.pill-dot { width: 7px; height: 7px; border-radius: 50%; flex: none; }

.picker { display: flex; flex-wrap: wrap; gap: 7px; max-height: 220px; overflow-y: auto; padding: 2px 0; }
.picker button {
  display: inline-flex; align-items: center; gap: 7px; height: 34px; padding: 0 12px 0 9px; max-width: 190px;
  border: 1px solid var(--border); border-radius: 999px; background: var(--surface); color: var(--text-2);
  font: inherit; font-size: 12.5px; font-weight: 550; cursor: pointer;
  transition: border-color 0.15s, background-color 0.15s, color 0.15s;
}
.picker button:hover { border-color: var(--border-strong); color: var(--text); }
.picker button.on { border-color: var(--brand); background: var(--brand-soft); color: var(--text); }
.char-dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.char-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
