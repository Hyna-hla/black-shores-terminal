# Omni-Bot-Pet Phase 1 (4-Layer Base, 23-Character Pipeline & Dual-Platform Pet) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the standalone `omni-bot-pet` 4-layer monorepo, ship all 23 unified lineless-mochi 2.5D Grok-bot characters (7 migrated WuWa + 8 reset desktop samples + 8 new cross-game heroines) verified via 9-grid QA, and deliver synchronized Windows (`.exe`), Android (`.apk` + overlay), and Web Workbench builds with the L2 `community-core` contract & UI shell ready for Phase 2.

**Architecture:** Clean 4-layer `pnpm` monorepo at `C:\Users\Legion\.gemini\antigravity\scratch\omni-bot-pet` (leaving `bot-avatar-wuwa` untouched). L1 holds `@omni-bot-pet/avatar-core` (6-layer WebGL1 + Gen-2 gemstone eyes), `@omni-bot-pet/maker` (8 rig presets), `@omni-bot-pet/roster` (Single Source of Truth for 7 games + anime, 23 characters), and `tools/character-pipeline` (universal non-SVG 6-layer refinement + 9-grid QA); L2 holds `@omni-bot-pet/community-core` (multi-account check-in, forum task, and local-projection DailyNote contracts); L4 hosts unified Windows Electron, Android native WebView/Overlay/Vosk, and Web Workbench apps staged via `tools/lib/stage-pet.mjs`.

**Tech Stack:** Node.js >= 20, `pnpm`, WebGL1, Electron 35, Vite + Vue 3, JDK 21, Android SDK 35 + Build Tools 35.0.0 + NDK, Chrome CDP headless WebGL testing, `node:test`, built-in `image-generator` subagent (out-of-band asset sessions).

**Spec:** [2026-12-19-omni-bot-pet-design.md](file:///C:/Users/Legion/.gemini/antigravity/brain/ab5c27cd-69ae-4423-9e13-55c3c47760d1/2026-12-19-omni-bot-pet-design.md) (committed into `docs/superpowers/specs/2026-12-19-omni-bot-pet-design.md` in Task 1).

## Global Constraints

- Target repo path: `C:\Users\Legion\.gemini\antigravity\scratch\omni-bot-pet`; NEVER modify `C:\Users\Legion\.gemini\antigravity\scratch\bot-avatar-wuwa`.
- Unified visual style: all 23 characters MUST align to the original 7 WuWa characters' **lineless soft-chin mochi cel style** + `wuwaEye Gen-2` gemstone eyes + airbrush radial peach blush + porcelain highlight dots + luminance-balanced angel-ring hair highlights.
- Dual-platform isolation: Windows portable data dir and app identity (`OmniBotPet`) independent of `WuWaBotPet`; Android `applicationId = "com.omnibotpet.app"` coexists with `com.botavatar.wuwa.*`, enforcing 4-byte uncompressed alignment (Android 15/16) and V1+V2+V3 signing.
- Zero idle GPU/CPU overhead when pointer/touch is still and no clip plays; pet WebGL renderer windows/WebViews MUST remain strictly isolated from public internet access.
- Single source of truth: no client app may hardcode the 23-character list; all 3 clients read from `@omni-bot-pet/roster` / staged `roster.json`.
- Anti-bot compliance: `packages/community-core` MUST halt immediately on `NEEDS_HUMAN_VERIFICATION` with zero automated CAPTCHA bypass or retry loops.

## Review Focus

1. **Chin-outline strip vs. interior face mark preservation:** Stripping dark jaw contours from desktop samples via `buildSpotlessFace` must not erase intentional interior markings (e.g., Cartethyia's forehead star mark) or leave stray dark contour islands along the cheek-hair seam. *(Pinned in Task 3 & Task 4)*
2. **Hair highlight luminance clamping:** Applying procedural angel-ring highlights onto desktop samples that already contain painted hair gloss must clamp output luminance so strands never clip to flat blown-out white (`L > 96`). *(Pinned in Task 3 & Task 4)*
3. **Split-tone hair & extreme headwear bounds:** Lacrimosa's left-white/right-black yin-yang hair (`multiToneGrow`) must not bleed dark pigment across the center part, and wide accessories (Hu Tao's hat, Mornye's floating halo, Qingxiao/Si/Shu horns) must have zero canvas clipping at ±18° yaw/pitch. *(Pinned in Task 3 & Task 5)*
4. **Multi-account isolation & CAPTCHA halt semantics:** Running `CommunityOrchestrator` across multiple accounts on the same community (e.g., official + bilibili) must isolate daily dedup keys and credentials per `accountId`, immediately pause a challenged account with `NEEDS_HUMAN_VERIFICATION` (0 auto-retries), and still complete sibling accounts. *(Pinned in Task 6)*
5. **Pet renderer network isolation & clean local backup:** Windows and Android pet WebViews must hard-block all non-local URLs, and local backup exports must strip any credential/token fields even if mistakenly passed in state. *(Pinned in Task 7)*

---

## File Structure Overview

- `package.json`, `pnpm-workspace.yaml`, `.gitignore`, `docs/superpowers/specs/2026-12-19-omni-bot-pet-design.md`, `docs/superpowers/plans/2026-12-19-omni-bot-pet-phase1-plan.md`
- `packages/avatar-core/` — migrated 6-layer WebGL1 engine (`@omni-bot-pet/avatar-core`)
- `packages/maker/` — migrated 6-layer pack compiler + 3 new presets (`hat-crown`, `twin-tails`, `beast-ears`)
- `packages/vue/`, `packages/react/` — migrated framework wrappers pointing at `@omni-bot-pet/avatar-core`
- `packages/roster/` — `src/games.mjs`, `src/characters.mjs`, `src/index.mjs` (Single Source of Truth for 7 games + anime, 23 characters)
- `packages/community-core/` — `src/types.mjs`, `src/account-store.mjs`, `src/daily-note.mjs`, `src/orchestrator.mjs`, `src/adapters/registry.mjs` (Phase 1 contracts + local stamina projection + mockable orchestrator)
- `avatars/<gameId>/<charId>.json` — 23 immutable QA-verified v2 avatar packs
- `tools/lib/chrome-cdp.mjs`, `tools/lib/stage-pet.mjs` — headless Chrome CDP runner & unified multi-game stager
- `tools/character-pipeline/` — `fetch-refs.mjs`, `refine-pack.mjs`, `build-pack.mjs`, `qa-grid.mjs`, `qa-stage.html`, `work/<charId>/`, `refs/<charId>/`, `qa/`
- `apps/desktop/` — unified Windows Electron desktop pet + 3-tab Control Center
- `apps/android/` — unified Android app (`com.omnibotpet.app`) + `FloatingPetService` + Vosk offline voice + 3-tab UI + `build-apk.mjs`
- `apps/workbench/` — unified Vite + Vue 3 Playground & UGC Maker
- `tests/` — per-task `node:test` suites covering core, maker, roster, pipeline, packs, community-core, desktop, android, and workbench

---

### Task 1: Bootstrap 4-Layer Monorepo, Commit Spec/Plans & Migrate L1 Core (`avatar-core`, `maker`, Wrappers, 7 WuWa Packs)

**Files:**
- Create: `C:\Users\Legion\.gemini\antigravity\scratch\omni-bot-pet\package.json`
- Create: `C:\Users\Legion\.gemini\antigravity\scratch\omni-bot-pet\pnpm-workspace.yaml`
- Create: `C:\Users\Legion\.gemini\antigravity\scratch\omni-bot-pet\.gitignore`
- Create: `docs/superpowers/specs/2026-12-19-omni-bot-pet-design.md` (copied from approved artifact)
- Create: `docs/superpowers/plans/2026-12-19-omni-bot-pet-phase1-plan.md` (copied from approved plan)
- Create: `packages/avatar-core/**` (migrated from `bot-avatar-wuwa/packages/core`, renamed `@omni-bot-pet/avatar-core`)
- Create: `packages/maker/**` (migrated from `bot-avatar-wuwa/packages/maker`, renamed `@omni-bot-pet/maker`, adding presets `hat-crown`, `twin-tails`, `beast-ears`)
- Create: `packages/vue/**`, `packages/react/**` (updated peer/dep to `@omni-bot-pet/avatar-core`)
- Create: `tools/lib/chrome-cdp.mjs`, `tools/poses.html` (migrated test harness)
- Create: `avatars/wuwa/{shorekeeper,aemeath,qingxiao,lily,denia,rover-female,rover-male}.json` & `tools/character-pipeline/work/<wuwa7>/`
- Test: `tests/core-and-maker.test.mjs`

**Interfaces:**
- Produces:
  - `@omni-bot-pet/avatar-core` (`BotAvatar` custom element, `wuwaEye Gen-2`, 14 actions, 6 expressions, v1 & v2 pack support)
  - `@omni-bot-pet/maker` (`applyPreset(rig, preset, opts)` supporting `'veil-drape' | 'short-no-locks' | 'spiral-locks' | 'tall-ponytail' | 'tall-bun' | 'hat-crown' | 'twin-tails' | 'beast-ears'`, `buildFromSvgLayers`, `parseSvgLayers`, `_lib`)
  - `tools/lib/chrome-cdp.mjs`: `withHeadlessPage(fn)`

- [ ] **Step 1: Initialize `omni-bot-pet` repo, workspace files, spec/plans copy, and migrate L1 packages + 7 WuWa baseline packs**
  Initialize Git at `C:\Users\Legion\.gemini\antigravity\scratch\omni-bot-pet`, configure `pnpm-workspace.yaml` (`packages/*`, `apps/*`), copy `avatar-core`, `maker`, `vue`, `react`, `chrome-cdp.mjs`, `poses.html`, and the 7 WuWa baseline packs + `work/` folders without touching `bot-avatar-wuwa`. Run `pnpm install`.
- [ ] **Step 2: Write the failing test `tests/core-and-maker.test.mjs`**
  Assert via headless Chrome CDP + direct module import:
  1. All 7 migrated WuWa packs render cleanly in `@omni-bot-pet/avatar-core` with non-zero premultiplied RGBA output and 0 console errors.
  2. `AvatarMaker.applyPreset(rig, 'hat-crown')` sets `frontExtra.mode === 'crown'`, `overflow >= 0.24`, and lifts `frontExtraDepth`.
  3. `AvatarMaker.applyPreset(rig, 'twin-tails')` sets `locks.swing` within `[0.28, 0.36]` and preserves `hairSide`.
  4. `AvatarMaker.applyPreset(rig, 'beast-ears')` sets `frontExtra.mode === 'crown'` and keeps `backShell` excluded from `frontExtra`.
- [ ] **Step 3: Run test to verify the 3 new preset assertions fail**
  Run: `node --test tests/core-and-maker.test.mjs`
  Expected: FAIL on `'hat-crown'`, `'twin-tails'`, and `'beast-ears'` presets not yet implemented in `packages/maker/src/avatar-layers.js` / `avatar-maker.js`.
- [ ] **Step 4: Implement `hat-crown`, `twin-tails`, and `beast-ears` presets in `packages/maker`**
  Add `applyPreset` (retaining `applyWuwaPreset` alias for compatibility) in `packages/maker/src/avatar-maker.js` and `packages/maker/index.d.ts` covering all 8 presets with exact spec rig parameters.
- [ ] **Step 5: Run tests to verify pass**
  Run: `node --test tests/core-and-maker.test.mjs`
  Expected: PASS (all assertions green).
- [ ] **Step 6: Commit**
  `git add . && git commit -m "chore: bootstrap omni-bot-pet monorepo, migrate L1 core/maker & 7 wuwa baseline packs"`

---

### Task 2: Build Single-Source-of-Truth Unified Roster (`packages/roster`) & Multi-Game Stager (`tools/lib/stage-pet.mjs`)

**Files:**
- Create: `packages/roster/package.json`
- Create: `packages/roster/src/games.mjs`
- Create: `packages/roster/src/characters.mjs`
- Create: `packages/roster/src/index.mjs`
- Create: `packages/roster/index.d.ts`
- Create: `tools/lib/stage-pet.mjs`
- Create: `tools/lib/portrait.mjs` (migrated + generalized from `bot-avatar-wuwa/apps/desktop-pet/scripts/portrait.mjs`)
- Test: `tests/roster-and-stager.test.mjs`

**Interfaces:**
- Consumes: `avatars/<gameId>/<charId>.json`, `packages/avatar-core/src/bot-avatar.js`
- Produces:
  - `@omni-bot-pet/roster`:
    - `GAMES`: frozen map of 8 entries (`wuwa`, `genshin`, `hsr`, `arknights`, `endfield`, `silver-palace`, `nte`, `anime`) with `{ id, nameZh, nameEn, accentColor, communityAdapterId }`
    - `CHARACTERS`: frozen array/map of all 23 launch characters with `{ id, gameId, nameZh, nameEn, tags, greet, packRelPath, batch: 'migrated' | 'desktop-reset' | 'new-cross-game', sourceImagePath?, preset, backdrop, palette, expectedLayers, rigOverrides, portrait?, wikiQueries?, promptDescriptor }`
    - `listGames()`, `listCharacters(filter?)`, `filterCharactersByGame(gameId)`, `getCharacter(id)`, `validateRoster(characters)`, `resolvePackPath(repoRoot, id)`
  - `tools/lib/stage-pet.mjs`:
    - `stagePet(vendorDir, { repoRoot?, includePending? }) -> { stagedIds: string[], manifestPath: string }` (stages `bot-avatar.js`, all existing `avatars/<gameId>/<id>.json` flattened into `vendorDir/avatars/<id>.json` with `stylePortrait` applied once from immutable source, plus `vendorDir/roster.json` metadata manifest; never writes back to `avatars/`).

- [ ] **Step 1: Write the failing test `tests/roster-and-stager.test.mjs`**
  Assert:
  1. `listGames()` contains exact 8 IDs: `wuwa`, `genshin`, `hsr`, `arknights`, `endfield`, `silver-palace`, `nte`, `anime`.
  2. `listCharacters()` contains exact 23 unique character IDs matching spec Section 5.3 (7 migrated + 8 desktop-reset + 8 new-cross-game), every `gameId` exists in `GAMES`, every desktop-reset entry points to its `D:\Desktop\<name>.jpg` path.
  3. `filterCharactersByGame('nte')` returns `['elyms', 'lacrimosa']`; `filterCharactersByGame('all')` returns all 23.
  4. `stagePet(tmpVendorDir)` stages all currently available `.json` packs (7 at this stage), writes `roster.json` containing only staged packs when `includePending: false`, does not mutate source `.json` files (SHA-256 unchanged), and is idempotent when invoked twice (staged output identical, eye travel not double-scaled).
  5. `validateRoster` rejects duplicate character IDs or unknown `gameId`.
- [ ] **Step 2: Run test to verify it fails**
  Run: `node --test tests/roster-and-stager.test.mjs`
  Expected: FAIL (`Cannot find package '@omni-bot-pet/roster'`).
- [ ] **Step 3: Implement `packages/roster` and `tools/lib/stage-pet.mjs` + `tools/lib/portrait.mjs`**
  Populate exact metadata, palettes, rig overrides, and visual descriptors for all 23 characters from spec Section 5.3; implement `stagePet` and `stylePortrait` (keeping Aemeath layer repair for `aemeath` and generic portrait calibration for all characters).
- [ ] **Step 4: Run test to verify it passes**
  Run: `node --test tests/roster-and-stager.test.mjs`
  Expected: PASS.
- [ ] **Step 5: Commit**
  `git add packages/roster tools/lib tests/roster-and-stager.test.mjs && git commit -m "feat(roster): add 23-character unified multi-game registry and idempotent asset stager"`

---

### Task 3: Build Universal Multi-Game 6-Layer Character Pipeline (`tools/character-pipeline`)

**Files:**
- Create: `tools/character-pipeline/fetch-refs.mjs`
- Create: `tools/character-pipeline/refine-pack.mjs`
- Create: `tools/character-pipeline/build-pack.mjs`
- Create: `tools/character-pipeline/qa-grid.mjs`
- Create: `tools/character-pipeline/qa-stage.html`
- Create: `tools/character-pipeline/prompt-manifest.mjs`
- Test: `tests/character-pipeline.test.mjs`

**Interfaces:**
- Consumes: `@omni-bot-pet/roster`, `@omni-bot-pet/maker`, `tools/lib/chrome-cdp.mjs`
- Produces:
  - `fetchRefsForCharacter(charId, { outDir }) -> { charId, savedFiles: string[], paletteHint }` (queries Huiji, PRTS, Moegirl, GameKee, Fandom)
  - `refineCharacterLayers({ charId, workDir, styleMode: 'lineless-mochi', preserveMasks?: { foreheadMark?: Rect } }) -> { writtenLayers: string[], metrics: { chinOutlineRemoved: boolean, maxHairL: number } }`
  - `compileCharacterPack({ charId, layersDir, outPath? }) -> AvatarPackV2` (reads `backExtra`, `back`, `face`, `hair`, `frontExtra`, `flat`; uses `buildFromSvgLayers` zero-warp pipeline + automatic 4×4 supersampled vector eye extraction + `multiToneGrow` + preset rig)
  - `runPackQa({ charId, packPath, outPath, compareBaselineIds?: string[] }) -> { qaPngPath: string, passed: boolean, checks }` (renders 9-angle extreme grid + `wink`/`starry`/`dizzy` expressions + optional baseline comparison strip)

- [ ] **Step 1: Write the failing test `tests/character-pipeline.test.mjs` (pinning Review Focus #1, #2, #3)**
  Create synthetic 1024×1024 test fixture layers in temp dir and assert:
  1. **Review Focus #1 (Chin outline strip & forehead mark preservation):** Given a fixture face with a 4px dark brown chin outline (`#5A3A3A`) and an interior forehead star mark (`preserveMasks.foreheadMark`), `refineCharacterLayers` replaces the dark jaw contour with soft `#FDF6F0` edge (0 dark contour pixels left along bottom rim), adds radial peach blush + porcelain highlight dots, AND preserves >90% of the forehead star pixels inside the mark rect.
  2. **Review Focus #2 (Highlight luminance clamping):** Given a fixture hair layer with pre-painted glossy highlights (`L = 91`), `unifyHairFinish` adds subtle angel-ring sheen to darker hair regions while clamping highlight regions so `maxHairL <= 95` (zero blown-out flat white clip).
  3. **Review Focus #3 (Split-tone `multiToneGrow` isolation):** Given a split left-white (`#F4F6FA`) / right-black (`#1E2028`) hair fixture (matching Lacrimosa's yin-yang split), compiling produces zero black bleed into the left white half and zero white bleed into the right black half across the center part.
  4. `compileCharacterPack` + `runPackQa` succeed end-to-end on a fixture and output valid `AvatarPack v2` + non-empty `qa.png`.
- [ ] **Step 2: Run test to verify it fails**
  Run: `node --test tests/character-pipeline.test.mjs`
  Expected: FAIL (`ERR_MODULE_NOT_FOUND`).
- [ ] **Step 3: Implement `refine-pack.mjs`, `build-pack.mjs`, `fetch-refs.mjs`, `prompt-manifest.mjs`, `qa-grid.mjs`, and `qa-stage.html`**
  Extract and generalize the proven helpers from `bot-avatar-wuwa/tools/wuwa-pipeline/` (`buildSpotlessFace`, `cleanIslands`, `softMask`, `edtBleed`, `compileCharacterPack`, `runPackQa`), adding:
  - `stripChinLineart` + `preserveForeheadMark` in `buildSpotlessFace`
  - luminance-aware `unifyHairFinish` (clamping additive angel-ring weight by `smoothstep(86, 72, localL)`)
  - side-by-side baseline comparison strip in `qa-grid.mjs` comparing new characters directly next to `shorekeeper` and `aemeath`
  - multi-Wiki fetchers (Huiji, PRTS, Moegirl, GameKee, Fandom) in `fetch-refs.mjs`
- [ ] **Step 4: Run test to verify it passes**
  Run: `node --test tests/character-pipeline.test.mjs`
  Expected: PASS.
- [ ] **Step 5: Commit**
  `git add tools/character-pipeline tests/character-pipeline.test.mjs && git commit -m "feat(pipeline): build universal 6-layer lineless-mochi character pipeline and 9-grid QA"`

---

### Task 4: Mode A Full Workflow Reset — Rebuild 8 Desktop Sample Characters

**Target IDs (8):** `wuwa/cartethyia`, `wuwa/iuno`, `wuwa/mornye`, `wuwa/sigrika`, `genshin/hutao`, `endfield/si`, `anime/sakiko`, `anime/mutsumi`.

**Files:**
- Create: `tools/character-pipeline/work/<id>/{flat,face,back,hair,frontExtra?,backExtra?}.png` (for all 8 IDs)
- Create: `tools/character-pipeline/specs/<id>.mjs` (lightweight per-character declarative segmentation & preserve-mask parameters)
- Create: `avatars/<gameId>/<id>.json` (8 compiled v2 packs)
- Create: `tools/character-pipeline/qa/<id>-qa.png` & `tools/character-pipeline/qa/batch1a-comparison.png`
- Test: `tests/packs-batch1a.test.mjs`

**Interfaces:**
- Consumes: `D:\Desktop\{卡提希娅,尤诺,莫宁,西格莉卡,胡桃,祀,丰川祥子,若叶睦}.jpg`, `tools/character-pipeline/{refine-pack,build-pack,qa-grid}.mjs`, built-in `image-generator` (for pixel-anchored occluded hair/forehead completion where bangs/hat obscure back/face)
- Produces: 8 QA-verified `AvatarPack v2` `.json` files in `avatars/<gameId>/`

- [ ] **Step 1: Write the failing test `tests/packs-batch1a.test.mjs`**
  For all 8 IDs, assert:
  1. `avatars/<gameId>/<id>.json` exists, `version === 2`, `rig.eyes.style === 'wuwa'`, valid non-empty `back`, `face`, `hair`, `eyes`, `flat`, and required extras (`frontExtra` for all 8; `backExtra` for `iuno`, `mornye`, `sigrika`).
  2. Headless WebGL framebuffer check at `(yaw=0, pitch=0)`, `(-18, 0)`, `(+18, 0)`, `(0, -10)`, `(0, +10)` renders cleanly with 0 clipped border pixels (all 4 outer 2px frame edges remain `alpha === 0`, pinning Review Focus #3 for Hu Tao's hat & Mornye's halo).
  3. Eye geometry detects two symmetric eyes within face bounds and `play('wink')` / `play('starry')` / `play('dizzy')` change eye framebuffer regions cleanly.
- [ ] **Step 2: Run test to verify it fails**
  Run: `node --test tests/packs-batch1a.test.mjs`
  Expected: FAIL (packs not generated yet).
- [ ] **Step 3: Normalize all 8 desktop `.jpg` originals to immutable `1024×1024` `flat.png` & perform pixel-aligned 6-layer separation**
  For each of the 8 characters:
  - Copy/normalize `D:\Desktop\<name>.jpg` to `work/<id>/flat.png` (lossless PNG, centered framing);
  - Produce pixel-aligned `face.png`, `back.png`, `hair.png`, `frontExtra.png`, and `backExtra.png` (where applicable) using deterministic segmentation + pixel-anchored `image-generator` edit strictly for occluded forehead/under-hat zones (registering back onto `flat.png`'s exact grid);
  - Run `refine-pack.mjs` (unified lineless mochi style: strip hard chin outline, preserve Cartethyia forehead star mark, luminance-clamped hair gloss, 3px `edtBleed`);
  - Run `build-pack.mjs` → `avatars/<gameId>/<id>.json` and `qa-grid.mjs` → `qa/<id>-qa.png`.
- [ ] **Step 4: Visually inspect every `<id>-qa.png` and `batch1a-comparison.png` via `read_file` and fix any seam/bleed/clipping defects**
  Compare directly beside `shorekeeper` and `aemeath` to confirm 100% style alignment, zero chin outline residue, zero dark jaw bowl, clean elf ears/earrings, and clean crowns/hats/halos across all 9 angles.
- [ ] **Step 5: Run test to verify all 8 packs pass**
  Run: `node --test tests/packs-batch1a.test.mjs`
  Expected: PASS.
- [ ] **Step 6: Commit**
  `git add avatars tools/character-pipeline tests/packs-batch1a.test.mjs && git commit -m "feat(avatars): rebuild 8 desktop sample characters via unified 6-layer lineless-mochi pipeline"`

---

### Task 5: Mode B From-Scratch Production — Build 8 New Cross-Game Popular Heroines

**Target IDs (8):** `hsr/silver-wolf`, `hsr/feiying`, `arknights/shu`, `arknights/surtr`, `arknights/morpheus`, `silver-palace/cinderella`, `nte/elyms`, `nte/lacrimosa`.

**Files:**
- Create: `tools/character-pipeline/refs/<id>/*` (fetched official references)
- Create: `tools/character-pipeline/work/<id>/{flat,face,back,hair,frontExtra?,backExtra?}.png`
- Create: `tools/character-pipeline/specs/<id>.mjs`
- Create: `avatars/<gameId>/<id>.json` (8 compiled v2 packs)
- Create: `tools/character-pipeline/qa/<id>-qa.png` & `tools/character-pipeline/qa/all-23-showcase.png`
- Test: `tests/packs-all23.test.mjs`

**Interfaces:**
- Consumes: `tools/character-pipeline/{fetch-refs,prompt-manifest,refine-pack,build-pack,qa-grid}.mjs`, built-in `image-generator`
- Produces: Complete set of 23 QA-verified `AvatarPack v2` `.json` files in `avatars/<gameId>/`

- [ ] **Step 1: Write the failing test `tests/packs-all23.test.mjs`**
  Assert across **all 23** roster characters (`listCharacters()`):
  1. Every character has an existing `avatars/<gameId>/<id>.json` (`version === 2`, `rig.eyes.style === 'wuwa'`, expected `frontExtra`/`backExtra` present).
  2. Headless WebGL 9-angle framebuffer check passes with 0 border-pixel clipping and 0 console errors for all 23 characters.
  3. Specific visual/structural invariants: `lacrimosa` `hair` layer preserves distinct left-light / right-dark median Luma separation (`|L_left - L_right| > 40`, pinning Review Focus #3); `shu` has both `frontExtra` (horns) and `backExtra` (hairpin); `elyms` has valid gradient iris color; `silver-wolf`, `feiying`, `surtr`, `morpheus`, `cinderella` all have non-empty `frontExtra`.
- [ ] **Step 2: Run test to verify it fails**
  Run: `node --test tests/packs-all23.test.mjs`
  Expected: FAIL (8 Mode B packs missing).
- [ ] **Step 3: Fetch official references & generate lineless-mochi `flat.png` for all 8 Mode B characters**
  Run `fetch-refs.mjs` for all 8 IDs; inspect fetched reference art via `read_file`; generate 1024×1024 front-facing lineless-mochi `flat.png` matching the 7 WuWa baseline style via `image-generator` (verifying exact official hair/eye/accessory anchors for every character before proceeding).
- [ ] **Step 4: Run 6-layer separation, `refine-pack.mjs`, `build-pack.mjs`, and `qa-grid.mjs` for all 8 Mode B characters + generate `all-23-showcase.png`**
  Visually inspect every `<id>-qa.png` and `all-23-showcase.png` via `read_file`; iterate on any seam, color bleed, or ear/horn artifact until all 23 characters read as one cohesive collection.
- [ ] **Step 5: Run full 23-pack test suite**
  Run: `node --test tests/packs-all23.test.mjs`
  Expected: PASS (23/23 packs green).
- [ ] **Step 6: Commit**
  `git add avatars tools/character-pipeline tests/packs-all23.test.mjs && git commit -m "feat(avatars): add 8 cross-game heroines (HSR/Arknights/SilverPalace/NTE) completing 23-pack roster"`

---

### Task 6: Implement L2 `packages/community-core` Contracts, Multi-Account Store, Local Stamina Projection & Orchestrator

**Files:**
- Create: `packages/community-core/package.json`
- Create: `packages/community-core/src/types.mjs`
- Create: `packages/community-core/src/account-store.mjs`
- Create: `packages/community-core/src/daily-note.mjs`
- Create: `packages/community-core/src/orchestrator.mjs`
- Create: `packages/community-core/src/adapters/registry.mjs` (registers 5 adapter descriptors: `miyoushe`, `kurobbs`, `skland`, `nte`, `silver-palace` with `allowedHosts`, `supportedGames`, `loginUrl`, `checkinPortalUrl`, and Phase 1 safe `webview-only` / mockable default executors ready for Phase 2 live API implementations)
- Create: `packages/community-core/src/index.mjs`
- Test: `tests/community-core.test.mjs`

**Interfaces:**
- Consumes: `@omni-bot-pet/roster` (`GAMES`)
- Produces:
  - `createAccountStore(initialState?)`: `addAccount({ adapterId, alias, channel, enabledGames, enableForumTasks, enableDailyNote })`, `updateAccount(accountId, patch)`, `removeAccount(accountId)`, `listAccounts(adapterId?)`, `exportSanitizedBackup()` (strips any secret/token/cookie keys)
  - `projectDailyNote(note, nowMs) -> ProjectedDailyNote` (computes live `projectedCurrent`, `remainingSecToFull`, `isNearCap` when `>= threshold`, default `0.9`)
  - `createCommunityOrchestrator({ bridge, registry, store, clock?, sleep? })`:
    - `runAll({ includeForumTasks, refreshNotes }) -> RunSummary`
    - `runAccount(accountId, opts) -> AccountRunResult`
    - `resumeAfterHumanVerify(accountId) -> AccountRunResult`
    - `refreshDailyNotes(accountId?) -> GameDailyNote[]`
    - `getPetNotificationState(nowMs) -> { uncheckedCount, nearCapGames, shouldCelebrate }`
  - `assertAllowedHost(adapter, rawUrl)` (throws `HostNotAllowedError` for any URL not in `adapter.allowedHosts` or non-HTTPS)

- [ ] **Step 1: Write the failing test `tests/community-core.test.mjs` (pinning Review Focus #4 & #5b)**
  Assert:
  1. Multi-account isolation: two `miyoushe` accounts (`official` + `bilibili`) run in one `runAll()` pass, receive distinct `accountId` contexts, write distinct dedup keys `(date, adapterId, accountId, scope)`, and a second `runAll()` on the same local date returns `ALREADY_DONE` without re-calling adapter HTTP hooks.
  2. CAPTCHA halt semantics: when Account A returns `{ status: 'NEEDS_HUMAN_VERIFICATION', humanVerifyUrl }`, orchestrator executes 0 retries on Account A, marks Account A `NEEDS_HUMAN_VERIFICATION`, AND still executes Account B and sibling adapters (`kurobbs`, `skland`) to completion.
  3. `projectDailyNote(note, nowMs)` accurately projects Waveplates (`6 min/pt`, max 240) and Resin (`8 min/pt`, max 200) forward in time, caps at `max`, sets `isNearCap: true` at `>= 90%`, and never calls network APIs.
  4. `assertAllowedHost` rejects non-HTTPS URLs and hosts outside `adapter.allowedHosts`.
  5. `exportSanitizedBackup()` strips `cookie`, `stoken`, `token`, `cred`, `password`, and `secret` recursively from any exported JSON.
- [ ] **Step 2: Run test to verify it fails**
  Run: `node --test tests/community-core.test.mjs`
  Expected: FAIL (`Cannot find package '@omni-bot-pet/community-core'`).
- [ ] **Step 3: Implement `packages/community-core`**
  Build all modules cleanly with zero Node/browser platform globals (pure ESM JS so both Electron Main and Android isolated JS WebView execute the exact same bundle).
- [ ] **Step 4: Run test to verify it passes**
  Run: `node --test tests/community-core.test.mjs`
  Expected: PASS.
- [ ] **Step 5: Commit**
  `git add packages/community-core tests/community-core.test.mjs && git commit -m "feat(community-core): add multi-account orchestrator, local daily-note projection, and 5-community registry"`

---

### Task 7: Build Unified L4 Clients — Windows Desktop Pet (`apps/desktop`), Android Unified App (`apps/android`), and Web Workbench (`apps/workbench`)

**Files:**
- Create: `apps/desktop/**` (refactored from `bot-avatar-wuwa/apps/desktop-pet` v1.4 with identity `OmniBotPet`, dynamic 23-character roster loading via `vendor/roster.json`, 3-tab Control Center: 全角色库 + 便笺与社区签到中心骨架 + 外观与互动/日常小工具, strict local-only pet renderer network guard, `scripts/stage-assets.mjs`, `scripts/build-win.mjs`)
- Create: `apps/android/**` (refactored from `bot-avatar-wuwa/apps/mobile-pet` v1.5.3 with `package="com.omnibotpet.app"`, independent launcher icon & label `跨游灵动桌宠`, dynamic 23-character staging + thumbnails, 3-tab UI: 全角色库 / 动作与外观 / 便笺与社区签到骨架, `FloatingPetService` cycling unified roster, Vosk offline voice, local sanitized backup export, `scripts/build-apk.mjs` with 4-byte alignment + V1/V2/V3 signing)
- Create: `apps/workbench/**` (refactored from `bot-avatar-wuwa/apps/playground` Vite + Vue 3 app reading `@omni-bot-pet/roster` with 8 game filter pills, all 23 characters, and 6-layer UGC `.json` Maker)
- Modify: `package.json` (root scripts: `dev`, `build`, `test`, `pet`, `pet:exe`, `pet:apk`)
- Test: `tests/desktop-app.test.mjs`, `tests/android-build.test.mjs`, `tests/workbench-e2e.test.mjs`

**Interfaces:**
- Consumes: `@omni-bot-pet/avatar-core`, `@omni-bot-pet/maker`, `@omni-bot-pet/roster`, `@omni-bot-pet/community-core`, `tools/lib/stage-pet.mjs`
- Produces:
  - Windows portable `.exe` at `apps/desktop/release/OmniBotPet-win32-x64/OmniBotPet.exe`
  - Signed Android `.apk` at `apps/android/release/OmniBotPet-v1.0.0.apk`
  - Built Web Workbench at `apps/workbench/dist/`

- [ ] **Step 1: Write the failing tests `tests/desktop-app.test.mjs`, `tests/android-build.test.mjs`, and `tests/workbench-e2e.test.mjs` (pinning Review Focus #5)**
  Assert:
  1. `tests/desktop-app.test.mjs`: `apps/desktop/scripts/stage-assets.mjs` stages all 23 packs + `roster.json`; `isStrictlyLocalPetUrl()` rejects all public HTTPS URLs; Control Center renders 8 game filter tabs + 23 character cards + Community/DailyNote multi-account skeleton; backup export strips secrets; Electron unit runtime tests pass.
  2. `tests/android-build.test.mjs`: `AndroidManifest.xml` declares `package="com.omnibotpet.app"` (not `com.botavatar.wuwa.*`); `build-apk.mjs` stages all 23 packs + `roster.json` + thumbnails; built `.apk` passes 4-byte uncompressed alignment check for `resources.arsc` & `classes.dex` and passes `apksigner verify` (V1+V2+V3); Java `VoiceCommandsTest` passes.
  3. `tests/workbench-e2e.test.mjs`: Vite production build succeeds; headless Chrome loads `#playground`, switches across characters from all 7 games + anime, and confirms 0 console/page errors.
- [ ] **Step 2: Run tests to verify they fail**
  Run: `node --test tests/desktop-app.test.mjs tests/android-build.test.mjs tests/workbench-e2e.test.mjs`
  Expected: FAIL (apps not created yet).
- [ ] **Step 3: Implement `apps/desktop`, `apps/android`, and `apps/workbench`**
  Port and modularize from `bot-avatar-wuwa` while removing all WuWa-only hardcoding, wiring `@omni-bot-pet/roster` and `@omni-bot-pet/community-core` cleanly across all 3 apps, and adding root `package.json` build/test scripts.
- [ ] **Step 4: Build all 3 targets and run full Phase 1 verification suite**
  Run:
  - `pnpm test`
  - `pnpm build`
  - `pnpm pet:exe`
  - `pnpm pet:apk`
  Expected: All automated tests PASS, `OmniBotPet.exe` and `OmniBotPet-v1.0.0.apk` built and verified (4-byte aligned + V1/V2/V3 signed).
- [ ] **Step 5: Commit Phase 1 release**
  `git add apps package.json tests && git commit -m "feat(phase1): ship unified 23-character desktop pet, Android APK/overlay, and Web workbench"`
