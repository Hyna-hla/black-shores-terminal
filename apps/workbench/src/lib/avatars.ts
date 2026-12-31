// Dynamic unified avatar roster: all 43 packs from @omni-bot-pet/roster, built-in Rin,
// example Nadeshiko pack, and browser-saved Maker packs (IndexedDB).
import { computed } from 'vue';
import type { AvatarAction, AvatarExpression } from '@omni-bot-pet/avatar-core';
import type { GameId } from '@omni-bot-pet/roster';
import { characters, games, nadeshikoPortrait } from 'virtual:studio-roster';
import { rinProps } from './rin';
import { saved } from './saved';
import { lang, t } from '../i18n';
import nadeshikoUrl from '../assets/nadeshiko.json?url';

const packUrls = import.meta.glob<string>('../../../../avatars/*/*.json', {
  eager: true,
  query: '?url',
  import: 'default',
});

export interface DemoAvatar {
  id: string;
  name: string;
  gameId: GameId | 'builtin' | 'custom';
  gameLabel: string;
  accentColor: string;
  preset?: string;
  portrait?: string;
  /** Props for <BotAvatar>. */
  bind: Record<string, unknown>;
}

export const ROSTER_GAMES = games;
export const ROSTER_CHARACTERS = characters;

export function resolveCharacterPackUrl(packRelPath: string): string {
  const key = `../../../../${packRelPath}`;
  return packUrls[key] ?? `${import.meta.env.BASE_URL}${packRelPath}`;
}

export const nadeshiko = { pack: nadeshikoUrl };

export const demoAvatars = computed<DemoAvatar[]>(() => {
  const isZh = lang.value === 'zh';
  const rosterEntries: DemoAvatar[] = ROSTER_CHARACTERS.map((spec) => {
    const game = games.find((g) => g.id === spec.gameId)!;
    return {
      id: spec.id,
      name: isZh ? spec.nameZh : spec.nameEn,
      gameId: spec.gameId,
      gameLabel: isZh ? game.nameZh : game.nameEn,
      accentColor: game.accentColor,
      preset: spec.preset,
      portrait: spec.portrait,
      bind: { pack: resolveCharacterPackUrl(spec.packRelPath) },
    };
  });

  return [
    ...rosterEntries,
    {
      id: 'rin',
      name: 'Rin',
      gameId: 'builtin',
      gameLabel: isZh ? '内置示例' : 'Built-in',
      portrait: rinProps.fallback,
      accentColor: '#5484b5',
      bind: rinProps,
    },
    {
      id: 'nadeshiko',
      name: t('home.list.rows.nadeshiko.name'),
      gameId: 'builtin',
      gameLabel: isZh ? '内置示例' : 'Built-in',
      accentColor: '#f48fb1',
      portrait: nadeshikoPortrait,
      bind: nadeshiko,
    },
    ...saved.value.map((r) => ({
      id: r.id,
      name: r.name,
      gameId: 'custom' as const,
      gameLabel: isZh ? '本地自制' : 'Saved',
      accentColor: '#f5b041',
      portrait: r.pack.layers.flat,
      bind: { pack: r.pack },
    })),
  ];
});

export const ACTIONS: AvatarAction[] = [
  'wink',
  'starry',
  'happy',
  'cheer',
  'greet',
  'curious',
  'shy',
  'surprised',
  'dizzy',
  'doze',
  'nod',
  'shake',
  'angry',
  'blink',
];
export const EXPRESSIONS: AvatarExpression[] = ['neutral', 'happy', 'wink', 'starry', 'sleepy', 'angry'];
