import { readFileSync } from 'node:fs';
import { listCharacters, listGames } from '@omni-bot-pet/roster';
import type { AvatarPack } from '@omni-bot-pet/avatar-core';
import type { Plugin } from 'vite';

// Read the shared Node roster at build time. The preview only needs labels, pack
// paths and the existing flat images, never node:path or a second live renderer.
export function studioRoster(): Plugin {
  const id = 'virtual:studio-roster';
  let dev = false;
  return {
    name: 'studio-roster',
    configResolved(config) { dev = config.command === 'serve'; },
    resolveId(source) { if (source === id) return '\0' + id; },
    load(source) {
      if (source !== '\0' + id) return;
      const thumbnail = (id: string, file: URL) => {
        const { layers } = JSON.parse(readFileSync(file, 'utf8')) as AvatarPack;
        const flat = layers.flat ?? '';
        let portrait = JSON.stringify(flat);
        const match = /^data:image\/(webp|png);base64,(.+)$/.exec(flat);
        if (match && !dev) {
          const ref = this.emitFile({
            type: 'asset', name: id + '.' + match[1], source: Buffer.from(match[2], 'base64'),
          });
          portrait = 'import.meta.ROLLUP_FILE_URL_' + ref;
        }
        return portrait;
      };
      const nadeshiko = thumbnail('nadeshiko', new URL('../src/assets/nadeshiko.json', import.meta.url));
      const characters = listCharacters().map(({ id, gameId, nameZh, nameEn, packRelPath, preset }) => {
        const portrait = thumbnail(id, new URL('../../../' + packRelPath, import.meta.url));
        const meta = { id, gameId, nameZh, nameEn, packRelPath, preset };
        return '{ ...' + JSON.stringify(meta) + ', portrait: ' + portrait + ' }';
      });
      return 'export const games = ' + JSON.stringify(listGames()) + ';\n' +
        'export const nadeshikoPortrait = ' + nadeshiko + ';\n' +
        'export const characters = [' + characters.join(',\n') + '];';
    },
  };
}
