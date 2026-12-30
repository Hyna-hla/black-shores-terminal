import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listCharacters, listGames } from '@omni-bot-pet/roster';

const REPO_ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const DESKTOP_ROOT = path.join(REPO_ROOT, 'apps', 'desktop');
const require = createRequire(import.meta.url);

test('an archive launch can still switch after its extracted avatars disappear', async t => {
  const { createBuiltinPacks } = require(path.join(DESKTOP_ROOT, 'src', 'roster.cjs'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pet-archive-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const characters = [{ id: 'initial' }, { id: 'other' }];
  fs.mkdirSync(path.join(dir, 'avatars'));
  for (const { id } of characters) {
    fs.writeFileSync(path.join(dir, 'avatars', id + '.json'), JSON.stringify({ id, name: '试用' }));
  }
  const archive = createBuiltinPacks(dir, characters, true);
  const installed = createBuiltinPacks(dir, characters, false);
  assert.equal(JSON.parse(await archive.read('initial')).id, 'initial');
  fs.unlinkSync(path.join(dir, 'avatars/other.json'));
  assert.equal(archive.available('other'), true);
  assert.deepEqual(JSON.parse(await archive.read('other')), { id: 'other', name: '试用' });
  assert.equal(installed.available('other'), false);
  assert.equal(archive.available('../other'), false);
});

test('desktop stage-assets stages all 43 unified packs, roster.json, community-core, and icons', () => {
  const stageScript = path.join(DESKTOP_ROOT, 'scripts', 'stage-assets.mjs');
  assert.ok(fs.existsSync(stageScript), 'missing apps/desktop/scripts/stage-assets.mjs');

  execFileSync(process.execPath, [stageScript], { cwd: DESKTOP_ROOT, stdio: 'pipe' });

  const vendorDir = path.join(DESKTOP_ROOT, 'vendor');
  const rosterPath = path.join(vendorDir, 'roster.json');
  assert.ok(fs.existsSync(rosterPath), 'missing vendor/roster.json');
  const roster = JSON.parse(fs.readFileSync(rosterPath, 'utf8'));
  assert.equal(roster.games.length, listGames().length);
  assert.equal(roster.games.length, 8);
  assert.equal(roster.characters.length, listCharacters().length);
  assert.equal(roster.characters.length, 43);

  for (const c of listCharacters()) {
    const stagedPack = path.join(vendorDir, 'avatars', `${c.id}.json`);
    assert.ok(fs.existsSync(stagedPack), `missing staged pack vendor/avatars/${c.id}.json`);
  }
  assert.ok(fs.existsSync(path.join(vendorDir, 'bot-avatar.js')), 'missing vendor/bot-avatar.js');
  assert.ok(fs.existsSync(path.join(vendorDir, 'community-core.js')), 'missing vendor/community-core.js');
  assert.ok(fs.existsSync(path.join(vendorDir, 'tray-icon.png')), 'missing vendor/tray-icon.png');
  assert.ok(fs.existsSync(path.join(vendorDir, 'app-icon.png')), 'missing vendor/app-icon.png');
  assert.ok(fs.existsSync(path.join(vendorDir, 'app-icon.ico')), 'missing vendor/app-icon.ico');
  const overdriveDir = path.join(vendorDir, 'pier');
  assert.deepEqual(fs.readFileSync(path.join(overdriveDir,'overdrive.html')),
    fs.readFileSync(path.join(REPO_ROOT,'assets/atlas/pier/overdrive.html')));
  assert.deepEqual(fs.readFileSync(path.join(overdriveDir,'overdrive-cover.png')),
    fs.readFileSync(path.join(REPO_ROOT,'games/overdrive/assets/key-art.png')));

  const brandDir = path.join(REPO_ROOT, 'assets', 'brand');
  for (const iconName of ['app-icon.png', 'tray-icon.png', 'app-icon.ico']) {
    assert.deepEqual(
      fs.readFileSync(path.join(vendorDir, iconName)),
      fs.readFileSync(path.join(brandDir, iconName)),
      `staged vendor/${iconName} must match checked-in Lily brand asset`,
    );
  }

  const sfxDir = path.join(REPO_ROOT, 'assets', 'sfx');
  for (const wavName of ['riling_tap.wav', 'riling_cheek.wav', 'riling_double.wav', 'riling_cuddle.wav', 'riling_snack.wav']) {
    const stagedWav = path.join(vendorDir, 'sfx', wavName);
    assert.ok(fs.existsSync(stagedWav), `missing staged Riling SFX vendor/sfx/${wavName}`);
    assert.deepEqual(
      fs.readFileSync(stagedWav),
      fs.readFileSync(path.join(sfxDir, wavName)),
      `staged vendor/sfx/${wavName} must match shared assets/sfx/${wavName}`,
    );
  }
});

test('isStrictlyLocalPetUrl enforces hard network isolation for pet renderer windows', () => {
  const { isStrictlyLocalPetUrl } = require(path.join(DESKTOP_ROOT, 'src', 'network-guard.cjs'));

  const allowed = [
    'file:///C:/apps/OmniBotPet/index.html',
    'data:image/png;base64,iVBORw0KGgo=',
    'blob:file:///1234-5678',
    'devtools://devtools/bundled/inspector.html',
    'chrome-extension://abcdef/script.js',
    'http://127.0.0.1:4173/',
    'http://localhost:5173/index.html',
    'http://[::1]:18765/status',
    'ws://127.0.0.1:18765/',
  ];
  for (const url of allowed) {
    assert.equal(isStrictlyLocalPetUrl(url), true, `expected allowed local URL: ${url}`);
  }

  const blocked = [
    '',
    'https://bbs.mihoyo.com',
    'https://example.com',
    'http://8.8.8.8/',
    'http://127.0.0.1.evil.com/',
    'https://localhost/',
    'https://api.kurobbs.com/',
    'wss://example.com/socket',
    'javascript:alert(1)',
    'file://attacker/share/x.html',
    'file://10.0.0.1/share/payload.html',
  ];
  for (const url of blocked) {
    assert.equal(isStrictlyLocalPetUrl(url), false, `expected blocked non-local URL: ${url}`);
  }
});

test('desktop main.cjs uses dynamic roster.json, 黑海岸终端 branding, Lily icons, and 3-tab settings.html', () => {
  const mainSrc = fs.readFileSync(path.join(DESKTOP_ROOT, 'src', 'main.cjs'), 'utf8');
  assert.ok(mainSrc.includes('isStrictlyLocalPetUrl'), 'main.cjs must wire isStrictlyLocalPetUrl');
  assert.ok(mainSrc.includes('omni-pet-settings.json'), 'main.cjs must use omni-pet-settings.json');
  assert.ok(!mainSrc.includes('wuwa-pet-settings.json'), 'main.cjs must not use legacy wuwa-pet-settings.json');
  assert.ok(mainSrc.includes('roster.json'), 'main.cjs must load vendor/roster.json dynamically');
  assert.ok(mainSrc.includes('黑海岸终端 · 控制中心'), 'main.cjs must title settings window 黑海岸终端 · 控制中心');
  assert.ok(mainSrc.includes('黑海岸终端 · 角色制作工坊'), 'main.cjs must title workshop window 黑海岸终端 · 角色制作工坊');
  assert.ok(mainSrc.includes('tray.setToolTip(`黑海岸终端'), 'main.cjs must set tray tooltip to 黑海岸终端');

  // Verify no hardcoded character array or cross-game IDs baked into main.cjs.
  for (const id of ['silver-wolf', 'cinderella', 'lacrimosa', 'morpheus', 'surtr', 'hutao']) {
    assert.ok(!mainSrc.includes(`id: '${id}'`) && !mainSrc.includes(`'${id}'`), `main.cjs must not hardcode character "${id}"`);
  }

  assert.ok(mainSrc.includes("ipcMain.handle('pet:load-sfx'"), 'main.cjs must expose allowlisted pet:load-sfx IPC');
  assert.ok(mainSrc.includes('ALLOWED_SFX_CUES'), 'main.cjs must restrict pet:load-sfx to explicit cue allowlist');
  const preloadSrc = fs.readFileSync(path.join(DESKTOP_ROOT, 'src', 'preload.cjs'), 'utf8');
  assert.ok(preloadSrc.includes('loadSfx:'), 'preload.cjs must expose loadSfx');
  const rendererSrc = fs.readFileSync(path.join(DESKTOP_ROOT, 'src', 'renderer.js'), 'utf8');
  assert.ok(rendererSrc.includes('playRilingCue'), 'renderer.js must play Riling vocal cues');

  const settingsHtml = fs.readFileSync(path.join(DESKTOP_ROOT, 'src', 'settings.html'), 'utf8');
  assert.ok(settingsHtml.includes('黑海岸终端'), 'settings.html must display 黑海岸终端 brand name');
  assert.ok(settingsHtml.includes('../vendor/app-icon.png'), 'settings.html must render Lily brand icon');
  assert.ok(settingsHtml.includes('全角色库'), 'settings.html missing tab 全角色库');
  assert.ok(settingsHtml.includes('实时便笺与多社区签到中心'), 'settings.html missing tab 实时便笺与多社区签到中心');
  assert.ok(settingsHtml.includes('外观与互动'), 'settings.html missing tab 外观与互动');

  const bridgeSrc = fs.readFileSync(path.join(DESKTOP_ROOT, 'src', 'community-bridge.cjs'), 'utf8');
  assert.ok(bridgeSrc.includes('黑海岸终端 · 安全验证'), 'community-bridge.cjs must brand human-verify window 黑海岸终端');
  assert.ok(bridgeSrc.includes('黑海岸终端 · 官方登录'), 'community-bridge.cjs must brand auth window 黑海岸终端');

  const buildWinSrc = fs.readFileSync(path.join(DESKTOP_ROOT, 'scripts', 'build-win.mjs'), 'utf8');
  assert.ok(buildWinSrc.includes("name: 'omni-bot-pet'"), 'build-win.mjs must keep internal name omni-bot-pet to preserve userData path');
  assert.ok(buildWinSrc.includes("productName: '黑海岸终端'"), 'build-win.mjs must set productName to 黑海岸终端');
  assert.ok(buildWinSrc.includes('黑海岸终端-win32-x64'), 'build-win.mjs must publish to release/黑海岸终端-win32-x64');
  assert.ok(buildWinSrc.includes('黑海岸终端.exe'), 'build-win.mjs must build 黑海岸终端.exe');
  assert.ok(buildWinSrc.includes('embed-win-icon.ps1'), 'build-win.mjs must embed Lily .ico into the built .exe');
  assert.ok(fs.existsSync(path.join(DESKTOP_ROOT, 'scripts', 'embed-win-icon.ps1')), 'missing apps/desktop/scripts/embed-win-icon.ps1');

  // Verify workshopWin installs window-open deny and will-navigate local-URL guard.
  const workshopBlock = mainSrc.slice(mainSrc.indexOf('function openLocalWorkshopWindow()'), mainSrc.indexOf('let settingsWin = null;'));
  assert.ok(workshopBlock.includes("setWindowOpenHandler(() => ({ action: 'deny' }))"), 'workshopWin must deny new windows');
  assert.ok(workshopBlock.includes("'will-navigate'") && workshopBlock.includes('isStrictlyLocalPetUrl'), 'workshopWin must guard will-navigate');

  // Verify settings.js avoids innerHTML interpolation for note/account cards.
  const settingsJs = fs.readFileSync(path.join(DESKTOP_ROOT, 'src', 'settings.js'), 'utf8');
  assert.ok(!settingsJs.includes('.innerHTML'), 'settings.js must use safe DOM textContent instead of innerHTML');

  // Verify bridge CORS forbids wildcard and workshop serves over loopback HTTP.
  assert.ok(!mainSrc.includes("Access-Control-Allow-Origin', '*'"), 'main.cjs must not set wildcard Access-Control-Allow-Origin');
  assert.ok(mainSrc.includes('isAllowedBridgeOrigin'), 'main.cjs must validate bridge Origin headers');
  assert.ok(!workshopBlock.includes('workshopWin.loadFile'), 'openLocalWorkshopWindow must not loadFile over file://');
  assert.ok(workshopBlock.includes('startWorkshopServer') && workshopBlock.includes('loadURL'), 'openLocalWorkshopWindow must serve workshop over loopback HTTP');
  assert.ok(workshopBlock.includes('webSecurity: true'), 'workshopWin must keep webSecurity enabled');
});

test('isAllowedBridgeOrigin only permits missing/empty or loopback http(s) origins', () => {
  const { isAllowedBridgeOrigin } = require(path.join(DESKTOP_ROOT, 'src', 'network-guard.cjs'));

  const allowed = [
    undefined,
    '',
    'http://127.0.0.1:4173',
    'http://localhost:5173',
    'http://127.0.0.1:54321',
  ];
  for (const origin of allowed) {
    assert.equal(isAllowedBridgeOrigin(origin), true, `expected allowed origin: ${String(origin)}`);
  }

  const rejected = [
    'https://evil.example.com',
    'http://127.0.0.1.evil.com',
    'null',
    'file://',
  ];
  for (const origin of rejected) {
    assert.equal(isAllowedBridgeOrigin(origin), false, `expected rejected origin: ${origin}`);
  }
});

test('workshop loopback server serves static assets with MIME types, binds to 127.0.0.1, and blocks traversal', async (t) => {
  const { startWorkshopServer } = require(path.join(DESKTOP_ROOT, 'src', 'workshop-server.cjs'));
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-workshop-test-'));
  t.after(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));

  const workshopDir = path.join(tmpRoot, 'workshop');
  fs.mkdirSync(path.join(workshopDir, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(workshopDir, 'index.html'), '<!doctype html><html><body>ok</body></html>');
  fs.writeFileSync(path.join(workshopDir, 'assets', 'app.js'), 'export const ok = true;');
  fs.writeFileSync(path.join(tmpRoot, 'package.json'), '{"secret":true}');

  const srv = await startWorkshopServer(workshopDir);
  t.after(() => srv.close());

  assert.equal(srv.server.address().address, '127.0.0.1');
  assert.ok(srv.url.startsWith('http://127.0.0.1:'));

  const getRaw = (reqPath) =>
    new Promise((resolve, reject) => {
      const req = http.request({ host: '127.0.0.1', port: srv.port, path: reqPath, method: 'GET' }, (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
      });
      req.on('error', reject);
      req.end();
    });

  const indexRes = await getRaw('/');
  assert.equal(indexRes.status, 200);
  assert.match(String(indexRes.headers['content-type']), /^text\/html\b/);
  assert.ok(indexRes.body.includes('ok'));

  const jsRes = await getRaw('/assets/app.js');
  assert.equal(jsRes.status, 200);
  assert.match(String(jsRes.headers['content-type']), /^application\/javascript\b/);
  assert.ok(jsRes.body.includes('export const ok = true;'));

  const travRes = await getRaw('/../package.json');
  assert.ok(travRes.status === 403 || travRes.status === 404, `expected 403/404 for traversal, got ${travRes.status}`);
  assert.ok(!travRes.body.includes('secret'), 'traversal response must not leak parent file');

  const encTravRes = await getRaw('/%2e%2e/package.json');
  assert.ok(encTravRes.status === 403 || encTravRes.status === 404, `expected 403/404 for encoded traversal, got ${encTravRes.status}`);
  assert.ok(!encTravRes.body.includes('secret'), 'encoded traversal response must not leak parent file');
});

test('desktop backup serializer strips secrets recursively via community-core sanitizeBackupPayload', () => {
  const { exportSanitizedBackup } = require(path.join(DESKTOP_ROOT, 'src', 'backup.cjs'));
  const raw = {
    app: 'OmniBotPet',
    version: '1.0.0',
    settings: {
      character: 'shorekeeper',
      size: 220,
      apiKey: 'sk-super-secret',
      llmConfig: { provider: 'openai', model: 'gpt-4.1-mini', token: 'tok-123' },
    },
    community: {
      accounts: [
        {
          accountId: 'acc-1',
          adapterId: 'miyoushe',
          alias: '官服主号',
          cookie: 'mid=abc;stoken=xyz',
          stoken: 'v2_secret',
          ltoken: 'lt_secret',
          secret: 'shh',
          nested: {
            password: 'pw',
            authorization: 'Bearer 123',
            cred: 'cred-123',
            vault: { raw: 'never' },
            keepMe: 'ok',
          },
        },
      ],
    },
  };

  const sanitized = exportSanitizedBackup(raw);
  const serialized = JSON.stringify(sanitized);
  for (const forbidden of [
    'sk-super-secret',
    'tok-123',
    'mid=abc',
    'v2_secret',
    'lt_secret',
    'shh',
    'Bearer 123',
    'cred-123',
    '"cookie"',
    '"stoken"',
    '"token"',
    '"apiKey"',
    '"secret"',
    '"ltoken"',
    '"password"',
    '"authorization"',
    '"cred"',
    '"vault"',
  ]) {
    assert.ok(!serialized.includes(forbidden), `sanitized backup leaked forbidden token: ${forbidden}`);
  }
  assert.equal(sanitized.settings.character, 'shorekeeper');
  assert.equal(sanitized.community.accounts[0].alias, '官服主号');
  assert.equal(sanitized.community.accounts[0].nested.keepMe, 'ok');
});

test('desktop runtime modules handle settings, cursor hit-testing, chat cancellation, recovery, edge docking, and pomodoro', async (t) => {
  const { createCursorRouter, hitTest } = require(path.join(DESKTOP_ROOT, 'src', 'cursor.cjs'));
  const { createSettingsStore, normalizeSettings } = require(path.join(DESKTOP_ROOT, 'src', 'settings.cjs'));
  const { createCharacterLoader } = require(path.join(DESKTOP_ROOT, 'src', 'characters.js'));
  const { createChat } = require(path.join(DESKTOP_ROOT, 'src', 'chat.cjs'));
  const { createRecovery } = require(path.join(DESKTOP_ROOT, 'src', 'recovery.cjs'));
  const { sanitizeSettingsPatch, validateLlmConfig, describePomodoro } = require(path.join(DESKTOP_ROOT, 'src', 'control.cjs'));
  const { presets, sameEndpoint } = require(path.join(DESKTOP_ROOT, 'src', 'providers.cjs'));
  const { dockAt, dockLayout } = require(path.join(DESKTOP_ROOT, 'src', 'edge.cjs'));

  // Settings migration & atomic flush
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-pet-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'omni-pet-settings.json');
  fs.writeFileSync(file, JSON.stringify({
    buddy: { character: 'removed', size: -1 },
    llmConfig: { model: 'local' },
    x: 'bad',
    bridgePort: -1,
  }));
  const roster = listCharacters().map((c) => ({ id: c.id, name: c.nameZh }));
  const store = createSettingsStore(() => file, () => state);
  const state = store.load(roster);
  assert.equal(state.character, roster[0].id);
  assert.equal(state.buddy.character, roster[1].id);
  assert.equal(state.buddy.size, 200);
  assert.equal(state.x, null);
  assert.equal(state.bridgePort, 18765);
  assert.equal(state.llmConfig.enabled, false);
  store.schedule();
  state.x = 120;
  store.flush();
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), state);

  // LLM config HTTPS guard
  const openai = { provider: 'openai', enabled: true, ...presets.openai, apiKey: 'fake-openai' };
  assert.equal(validateLlmConfig({ ...openai, baseUrl: 'http://localhost:11434/v1' }).ok, false);
  assert.equal(validateLlmConfig({ ...openai, baseUrl: 'https://127.0.0.1/v1' }).ok, false);
  const okCfg = validateLlmConfig({ ...openai, baseUrl: 'https://gateway.example/prefix/v1/chat/completions/' });
  assert.equal(okCfg.ok, true);
  assert.equal(okCfg.value.baseUrl, 'https://gateway.example/prefix/v1');
  assert.equal(sameEndpoint(okCfg.value, openai), false);

  // Settings patch sanitizer accepts dynamic roster IDs
  const patched = sanitizeSettingsPatch({ character: 'silver-wolf', buddyCharacter: 'hutao', size: 999 }, roster);
  assert.equal(patched.ok, true);
  assert.equal(patched.clean.character, 'silver-wolf');
  assert.equal(patched.clean.buddyCharacter, 'hutao');
  assert.equal(patched.clean.size, 420);
  assert.equal(sanitizeSettingsPatch({ character: 'unknown-hero' }, roster).ok, false);

  // Rotated mask click-through hit test
  const mask = new Uint8Array(4096);
  mask[32 * 64 + 52] = 1;
  const theta = (17 * Math.PI) / 180;
  const rect = { left: 0, top: 0, right: 64, bottom: 64, cos: Math.cos(theta), sin: Math.sin(theta) };
  assert.equal(hitTest({ zones: [], rect, mask }, 52, 32), false);
  assert.equal(
    hitTest({ zones: [], rect, mask }, 32 + 20.5 * rect.cos - 0.5 * rect.sin, 32 + 20.5 * rect.sin + 0.5 * rect.cos),
    true,
  );

  // Cursor router dual-window smoke
  const fakeWin = (x) =>
    Object.assign(new EventEmitter(), {
      webContents: new EventEmitter(),
      isDestroyed: () => false,
      getBounds: () => ({ x, y: 0, width: 160, height: 160 }),
      frames: [],
      ignored: [],
    });
  const main = fakeWin(0);
  const router = createCursorRouter({
    position: () => ({ x: 49, y: 32 }),
    follow: () => false,
    locked: () => false,
    activity: () => {},
    sendCursor: (w, frame) => w.frames.push(frame),
    ignoreMouse: (w, value) => w.ignored.push(value),
  });
  router.attach(main);
  const m = new Uint8Array(4096);
  m[1] = 1;
  router.setMask(main, { mask: m, rect: { left: 48, top: 32, right: 112, bottom: 96 } });
  assert.equal(router.sample(0), 16);
  assert.deepEqual(main.ignored, [true, false]);

  // Character loader coalescing
  const defined = [];
  const choose = createCharacterLoader({
    load: async (id) => ({ id }),
    define: (id, pack) => defined.push(id),
    select: () => {},
    release: () => {},
    failed: assert.fail,
  });
  await choose('shorekeeper', 0);
  await choose('hutao', 0);
  assert.deepEqual(defined, ['shorekeeper', 'hutao']);

  // Chat late-reply cancellation
  const calls = [];
  const chat = createChat({
    dispatch: () => {},
    request: (url, options) => new Promise((resolve) => calls.push({ url, options, resolve })),
  });
  chat.bind('shorekeeper', 0);
  const late = chat.ask('first', openai, 'p1');
  chat.bind('hutao', 0);
  assert.equal(calls[0].options.signal.aborted, true);
  calls[0].resolve({ ok: true, json: async () => ({ choices: [{ message: { content: '[happy]late' } }] }) });
  assert.equal((await late).cancelled, true);

  // Recovery backoff cap
  let reloads = 0;
  let blocked = 0;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const recovery = createRecovery({ reload: () => reloads++, exhausted: () => blocked++, reset() {}, now: () => 0 });
  for (const delay of [300, 600, 1200]) {
    recovery.fail();
    t.mock.timers.tick(delay);
  }
  recovery.fail();
  assert.equal(reloads, 3);
  assert.equal(blocked, 1);

  // Edge dock layout + pomodoro
  const disp = { id: 1, workArea: { x: 0, y: 0, width: 1920, height: 1080 } };
  const dock = dockAt(disp, { x: 1, y: 500 }, { x: 1, y: 500 }, 200);
  assert.equal(dock.edge, 'left');
  assert.equal(dockLayout(dock, disp.workArea, 384, 200).x, 0);
  assert.equal(describePomodoro(1000 + 124000, 1000).text, '02:04');
  assert.equal(normalizeSettings({ pomodoroEndsAt: 'bad' }, roster).pomodoroEndsAt, 0);

  // Riling SFX allowlist path guard
  const { resolveAllowedSfxPath } = require(path.join(DESKTOP_ROOT, 'src', 'sfx.cjs'));
  const vendorDir = path.join(DESKTOP_ROOT, 'vendor');
  for (const cue of ['tap', 'cheek', 'double', 'cuddle', 'snack']) {
    const resolved = resolveAllowedSfxPath(vendorDir, cue);
    assert.ok(resolved && resolved.endsWith(path.join('sfx', `riling_${cue}.wav`)), `expected valid path for cue ${cue}`);
    assert.ok(fs.existsSync(resolved), `expected staged WAV file for cue ${cue}`);
  }
  for (const bad of ['', null, undefined, 123, 'tap.wav', '../package.json', '..\\main.cjs', '__proto__', 'constructor', 'riling_tap']) {
    assert.equal(resolveAllowedSfxPath(vendorDir, bad), null, `expected rejected cue: ${String(bad)}`);
  }
});
