import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getCharacter } from '@omni-bot-pet/roster';
import { withHeadlessPage } from '../lib/chrome-cdp.mjs';

const PIPELINE_DIR = dirname(fileURLToPath(import.meta.url));
const DEFAULT_REFS_DIR = join(PIPELINE_DIR, 'refs');

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 OmniBotPetPipeline/1.0';

const NOISE_IMAGE_RE =
  /\b(logo|icon_element|element|rarity|star|weapon|echo|skill|forte|UI_|audio|bg_|banner_bg)\b|\.(svg|ogg|mp3|wav|mp4|webm)$/i;
const PORTRAIT_BONUS_RE = /(立绘|头像|半身|形象|icon|portrait|avatar|card|splash|illust|full|head|resonator|operator)/i;

const HUIJI_BY_GAME = {
  wuwa: { api: 'https://wuwa.huijiwiki.com/api.php', origin: 'https://wuwa.huijiwiki.com/' },
  genshin: { api: 'https://ys.huijiwiki.com/api.php', origin: 'https://ys.huijiwiki.com/' },
  hsr: { api: 'https://sr.huijiwiki.com/api.php', origin: 'https://sr.huijiwiki.com/' },
};

const FANDOM_BY_GAME = {
  wuwa: { api: 'https://wutheringwaves.fandom.com/api.php', origin: 'https://wutheringwaves.fandom.com/' },
  genshin: { api: 'https://genshin-impact.fandom.com/api.php', origin: 'https://genshin-impact.fandom.com/' },
  hsr: { api: 'https://honkai-star-rail.fandom.com/api.php', origin: 'https://honkai-star-rail.fandom.com/' },
  arknights: { api: 'https://arknights.fandom.com/api.php', origin: 'https://arknights.fandom.com/' },
};

function getWikiEndpointsForGame(gameId) {
  return [
    { key: 'prts', type: 'mediawiki', api: 'https://prts.wiki/api.php', origin: 'https://prts.wiki/' },
    {
      key: 'huiji',
      type: 'mediawiki',
      ...(HUIJI_BY_GAME[gameId] || { api: 'https://www.huijiwiki.com/api.php', origin: 'https://www.huijiwiki.com/' }),
    },
    { key: 'moegirl', type: 'mediawiki', api: 'https://mzh.moegirl.org.cn/api.php', origin: 'https://mzh.moegirl.org.cn/' },
    { key: 'gamekee', type: 'gamekee', api: 'https://www.gamekee.com/v1/search', origin: 'https://www.gamekee.com/' },
    {
      key: 'fandom',
      type: 'mediawiki',
      ...(FANDOM_BY_GAME[gameId] || { api: 'https://community.fandom.com/api.php', origin: 'https://community.fandom.com/' }),
    },
  ];
}

function isPngBuffer(buf) {
  return (
    buf.length > 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  );
}

function extFromMime(mime) {
  if (/webp/i.test(mime)) return '.webp';
  if (/jpe?g/i.test(mime)) return '.jpg';
  return '.png';
}

async function ensurePngBuffer(buf, mimeHint = 'image/webp', allowBrowser = true) {
  if (isPngBuffer(buf) || !allowBrowser) return buf;
  const dataUrl = `data:${mimeHint};base64,${buf.toString('base64')}`;
  let converted = null;
  await withHeadlessPage(async ({ evaluate }) => {
    const pngDataUrl = await evaluate(`(async () => {
      const img = new Image();
      img.src = ${JSON.stringify(dataUrl)};
      await img.decode();
      const cv = document.createElement('canvas');
      cv.width = img.naturalWidth || img.width;
      cv.height = img.naturalHeight || img.height;
      cv.getContext('2d').drawImage(img, 0, 0);
      return cv.toDataURL('image/png');
    })()`);
    const comma = pngDataUrl.indexOf(',');
    if (comma > 0) converted = Buffer.from(pngDataUrl.slice(comma + 1), 'base64');
  });
  return converted && isPngBuffer(converted) ? converted : buf;
}

async function fetchJson(url, origin, fetchFn, timeoutMs = 15000) {
  const res = await fetchFn(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json,text/plain,*/*',
      Referer: origin,
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  return res.json();
}

async function downloadImageBytes(imageUrl, origin, fetchFn, timeoutMs = 20000) {
  const res = await fetchFn(imageUrl, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'image/png,image/webp,image/apng,image/*,*/*;q=0.8',
      Referer: origin,
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} downloading ${imageUrl}`);
  const contentType = (res.headers?.get?.('content-type') || '').split(';')[0].trim() || 'image/png';
  const buf = Buffer.from(await res.arrayBuffer());
  return { buf, contentType };
}

function scoreImageTitle(fileTitle, spec, width = 0, height = 0) {
  if (!fileTitle || NOISE_IMAGE_RE.test(fileTitle)) return -100;
  let score = 0;
  const lower = fileTitle.toLowerCase();
  const enCompact = spec.nameEn.toLowerCase().replace(/[^a-z0-9]+/g, '');
  if (lower.includes(spec.nameZh.toLowerCase()) || (enCompact && lower.includes(enCompact))) {
    score += 30;
  }
  if (PORTRAIT_BONUS_RE.test(fileTitle)) score += 25;
  if (/(头像|icon|avatar|head)/i.test(fileTitle)) score += 10;
  if (width >= 256 && height >= 256) score += 15;
  if (width > 0 && height > 0) {
    const ratio = Math.max(width, height) / Math.max(1, Math.min(width, height));
    if (ratio <= 2.2) score += 10;
  }
  return score;
}

async function queryGamekeeCandidates(endpoint, queryTitle, spec, fetchFn) {
  const url = `${endpoint.api}?q=${encodeURIComponent(queryTitle)}`;
  const data = await fetchJson(url, endpoint.origin, fetchFn);
  const candidates = [];

  if (data?.query?.pages) {
    for (const page of Object.values(data.query.pages)) {
      const thumb = page?.thumbnail?.source || page?.original?.source;
      if (thumb && !/\.svg$/i.test(thumb)) {
        candidates.push({ url: thumb, title: page.title || queryTitle, score: 100, mime: 'image/png' });
      }
    }
    return candidates;
  }

  const list = data?.data?.list || data?.data?.items || data?.items || [];
  for (const item of Array.isArray(list) ? list : []) {
    const imgUrl = item?.icon || item?.avatar || item?.thumb || item?.image || item?.cover;
    if (typeof imgUrl === 'string' && /^https?:\/\//i.test(imgUrl) && !/\.svg$/i.test(imgUrl)) {
      const title = item.title || item.name || queryTitle;
      candidates.push({ url: imgUrl, title, score: 50 + scoreImageTitle(title, spec), mime: 'image/png' });
    }
  }
  return candidates.sort((a, b) => b.score - a.score);
}

async function queryMediaWikiCandidates(endpoint, queryTitle, spec, fetchFn) {
  const candidates = [];
  const isFileTitle = /^(file|文件|图像):/i.test(queryTitle);

  if (isFileTitle) {
    const iiUrl =
      `${endpoint.api}?action=query&titles=${encodeURIComponent(queryTitle)}` +
      `&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=1024&redirects=1&format=json`;
    const data = await fetchJson(iiUrl, endpoint.origin, fetchFn);
    for (const page of Object.values(data?.query?.pages || {})) {
      const info = page?.imageinfo?.[0];
      const url = info?.thumburl || info?.url;
      if (url && !/\.svg$/i.test(url)) {
        candidates.push({
          url,
          title: page.title || queryTitle,
          score: 80 + scoreImageTitle(page.title || queryTitle, spec, info.width, info.height),
          mime: info.mime || 'image/png',
        });
      }
    }
    return candidates;
  }

  const resolvePageImages = async (pageTitle) => {
    const piUrl =
      `${endpoint.api}?action=query&titles=${encodeURIComponent(pageTitle)}` +
      `&prop=pageimages|images&piprop=original|thumbnail&pithumbsize=1024&imlimit=50&redirects=1&format=json`;
    const data = await fetchJson(piUrl, endpoint.origin, fetchFn);
    const pages = Object.values(data?.query?.pages || {}).filter((p) => p && p.missing === undefined);
    if (!pages.length) return false;

    const fileTitles = [];
    for (const page of pages) {
      if (page.thumbnail?.source && !/\.svg$/i.test(page.thumbnail.source)) {
        candidates.push({
          url: page.thumbnail.source,
          title: page.pageimage || page.title,
          score: 100,
          mime: 'image/png',
        });
      }
      if (page.original?.source && !/\.svg$/i.test(page.original.source)) {
        candidates.push({
          url: page.original.source,
          title: page.pageimage || page.title,
          score: 95,
          mime: 'image/png',
        });
      }
      for (const im of page.images || []) {
        if (im?.title && !NOISE_IMAGE_RE.test(im.title)) fileTitles.push(im.title);
      }
    }

    const rankedFiles = fileTitles
      .map((t) => ({ title: t, s: scoreImageTitle(t, spec) }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 10)
      .map((x) => x.title);

    if (rankedFiles.length) {
      const iiUrl =
        `${endpoint.api}?action=query&titles=${encodeURIComponent(rankedFiles.join('|'))}` +
        `&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=1024&format=json`;
      const iiData = await fetchJson(iiUrl, endpoint.origin, fetchFn);
      for (const fPage of Object.values(iiData?.query?.pages || {})) {
        const info = fPage?.imageinfo?.[0];
        const url = info?.thumburl || info?.url;
        if (!url || (info?.mime && /svg/i.test(info.mime))) continue;
        const score = scoreImageTitle(fPage.title, spec, info.width, info.height);
        if (score >= 0) {
          candidates.push({
            url,
            title: fPage.title,
            score,
            mime: info.mime || 'image/png',
          });
        }
      }
    }
    return true;
  };

  const foundDirect = await resolvePageImages(queryTitle);
  if (!foundDirect) {
    const searchUrl =
      `${endpoint.api}?action=query&list=search&srsearch=${encodeURIComponent(queryTitle)}&srlimit=2&format=json`;
    const searchData = await fetchJson(searchUrl, endpoint.origin, fetchFn);
    for (const hit of searchData?.query?.search || []) {
      if (hit?.title) await resolvePageImages(hit.title);
    }
  }

  return candidates.sort((a, b) => b.score - a.score);
}

/**
 * Fetch reference portrait(s) for any registered character across PRTS, Huiji, Moegirl, GameKee, and Fandom.
 */
export async function fetchRefsForCharacter(charId, opts = {}) {
  const spec = getCharacter(charId);
  const outDir = resolve(opts.outDir || join(DEFAULT_REFS_DIR, spec.id));
  const fetchFn = opts.fetchImpl ?? globalThis.fetch;
  const isMocked = Boolean(opts.fetchImpl);
  const minBytes = opts.minBytes ?? (isMocked ? 1 : 5000);
  const force = Boolean(opts.force);
  const maxRefs = opts.maxRefs ?? 3;

  const paletteHint = { ...spec.palette };
  const primaryRefPath = join(outDir, 'ref.png');

  if (!force && !isMocked && existsSync(primaryRefPath)) {
    try {
      const st = statSync(primaryRefPath);
      if (st.isFile() && st.size > 5000) {
        return { charId: spec.id, savedFiles: [primaryRefPath], paletteHint };
      }
    } catch {
      // Proceed to fetch if stat fails
    }
  }

  const endpoints = getWikiEndpointsForGame(spec.gameId);
  const savedFiles = [];
  const manifestEntries = [];
  const errors = [];

  for (const endpoint of endpoints) {
    if (savedFiles.length >= maxRefs) break;
    const queries = spec.wikiQueries?.[endpoint.key] || [];
    if (!queries.length) continue;

    let savedFromEndpoint = false;
    for (const q of queries) {
      if (savedFromEndpoint) break;
      let candidates = [];
      try {
        candidates =
          endpoint.type === 'gamekee'
            ? await queryGamekeeCandidates(endpoint, q, spec, fetchFn)
            : await queryMediaWikiCandidates(endpoint, q, spec, fetchFn);
      } catch (err) {
        errors.push(`[${endpoint.key}:${q}] ${err.message}`);
        continue;
      }

      for (const cand of candidates) {
        try {
          const { buf, contentType } = await downloadImageBytes(cand.url, endpoint.origin, fetchFn);
          if (buf.byteLength < minBytes) {
            errors.push(`[${endpoint.key}:${cand.title}] image too small (${buf.byteLength} bytes)`);
            continue;
          }
          const finalBuf = await ensurePngBuffer(buf, cand.mime || contentType, !isMocked);
          if (finalBuf.byteLength < minBytes) {
            errors.push(`[${endpoint.key}:${cand.title}] converted PNG too small (${finalBuf.byteLength} bytes)`);
            continue;
          }

          mkdirSync(outDir, { recursive: true });
          const ext = isPngBuffer(finalBuf) ? '.png' : extFromMime(cand.mime || contentType);
          const fileName = savedFiles.length === 0 ? `ref${ext}` : `ref-${endpoint.key}${ext}`;
          const filePath = join(outDir, fileName);
          writeFileSync(filePath, finalBuf);
          savedFiles.push(filePath);
          manifestEntries.push({
            fileName,
            sourceWiki: endpoint.key,
            sourceQuery: q,
            sourceTitle: cand.title,
            imageUrl: cand.url,
            bytes: finalBuf.byteLength,
          });
          savedFromEndpoint = true;
          break;
        } catch (err) {
          errors.push(`[${endpoint.key}:${cand.title}] ${err.message}`);
        }
      }
    }
  }

  if (!savedFiles.length) {
    throw new Error(
      `Failed to fetch reference portraits for "${spec.id}" (${spec.nameZh}). Attempts:\n${errors.join('\n')}`
    );
  }

  const manifestPath = join(outDir, 'manifest.json');
  writeFileSync(
    manifestPath,
    `${JSON.stringify(
      {
        charId: spec.id,
        gameId: spec.gameId,
        nameZh: spec.nameZh,
        nameEn: spec.nameEn,
        backdrop: spec.backdrop,
        paletteHint,
        refs: manifestEntries,
        fetchedAt: new Date().toISOString(),
      },
      null,
      2
    )}\n`,
    'utf8'
  );

  return { charId: spec.id, savedFiles, paletteHint };
}

function parseCliArgs(argv) {
  const args = { charId: null, outDir: undefined, force: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--force' || a === '-f') args.force = true;
    else if (a === '--char' || a === '-c') args.charId = argv[++i] || null;
    else if (a.startsWith('--char=')) args.charId = a.slice('--char='.length);
    else if (a === '--out' || a === '-o') args.outDir = argv[++i] || undefined;
    else if (a.startsWith('--out=')) args.outDir = a.slice('--out='.length);
    else if (!a.startsWith('-') && !args.charId) args.charId = a;
  }
  return args;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { charId, outDir, force } = parseCliArgs(process.argv.slice(2));
  if (!charId) {
    console.error('usage: node tools/character-pipeline/fetch-refs.mjs <charId> [--out <dir>] [--force]');
    process.exit(1);
  }
  const res = await fetchRefsForCharacter(charId, { outDir, force });
  console.log(`[ok] ${res.charId}: saved ${res.savedFiles.length} ref(s) -> ${res.savedFiles.join(', ')}`);
}
