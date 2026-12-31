/// <reference types="vite/client" />

declare module '@omni-bot-pet/avatar-core/rin' {}

/** A Markdown file, rendered at build time by plugins/markdown.ts. */
declare module '*.md' {
  const doc: { title: string; html: string; headings: { depth: number; id: string; text: string }[] };
  export default doc;
}
declare module '*.md?meta' {
  const meta: { title: string; headings: { depth: number; id: string; text: string }[] };
  export default meta;
}

declare module 'virtual:studio-roster' {
  import type { CharacterSpec, GameSpec } from '@omni-bot-pet/roster';
  export const games: GameSpec[];
  export const nadeshikoPortrait: string;
  export const characters: (Pick<CharacterSpec, 'id' | 'gameId' | 'nameZh' | 'nameEn' | 'packRelPath' | 'preset'> & { portrait: string })[];
}
