import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const dataDir = path.dirname(require.resolve('hanzi-writer-data/package.json'));

// GB 2312 level 1 occupies rows 16–55, excluding the last five cells.
// Keep only medians. The original outlines never ship with the application.
export function stageLettering(vendor) {
  const { characters } = JSON.parse(fs.readFileSync(path.join(vendor, 'roster.json'), 'utf8'));
  const titles = '黑海岸终端陪伴潮汐群岛角色卡带岛上菜圃全库便笺签到外观与互动共鸣档案专注同行手记晴岚听潮屿深远征';
  const chars = new Set([...titles, ...characters.map(c => c.nameZh).join('')].filter(c => /\p{Script=Han}/u.test(c)));
  const decoder = new TextDecoder('gbk', { fatal: true });
  for (let row = 0xb0; row <= 0xd7; row++) {
    for (let col = 0xa1; col <= (row === 0xd7 ? 0xf9 : 0xfe); col++) {
      chars.add(decoder.decode(Uint8Array.of(row, col)));
    }
  }
  const glyphs = {};
  const missing = [];
  for (const ch of chars) {
    const file = path.join(dataDir, ch + '.json');
    if (!fs.existsSync(file)) {
      missing.push(ch);
      continue;
    }
    glyphs[ch] = JSON.parse(fs.readFileSync(file, 'utf8')).medians;
  }
  const script = '// hanzi-writer-data medians, see ARPHICPL.TXT\nwindow.QL_GLYPHS = ' + JSON.stringify(glyphs) + ';\n';
  fs.writeFileSync(path.join(vendor, 'glyphs.js'), script);
  fs.copyFileSync(path.join(dataDir, 'ARPHICPL.TXT'), path.join(vendor, 'ARPHICPL.TXT'));
  console.log('[desktop] Qinglan:', Object.keys(glyphs).length, 'glyphs,', Buffer.byteLength(script), 'bytes');
  if (missing.length) console.warn('[desktop] Using system font for:', missing.join(''));
}
