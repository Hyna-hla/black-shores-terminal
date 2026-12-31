import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import vue from '@vitejs/plugin-vue';
import { studioRoster } from './plugins/roster';
import { markdown } from './plugins/markdown';

const notices: Plugin = {
  name: 'project-notices',
  generateBundle() {
    for (const fileName of ['LICENSE', 'NOTICE.md']) {
      const source = readFileSync(new URL('../../' + fileName, import.meta.url), 'utf8');
      this.emitFile({ type: 'asset', fileName, source });
    }
  },
};

// base './' so the built site works from any sub-path (GitHub Pages, a folder on a server).
export default defineConfig({
  base: './',
  plugins: [studioRoster(), markdown(), vue(), notices],
  server: { port: 5173 },
  build: { chunkSizeWarningLimit: 2000 },
});
