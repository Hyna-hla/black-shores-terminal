# Omni-Bot-Pet Phase 2 (Dual-Platform L3 Secure Bridges & 5-Community Check-in / Forum / DailyNote Engine) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wire live multi-account game check-ins, community forum daily tasks (browse/like/share/points), and real-time Daily Notes (stamina/waveplates/resin/trailblaze power/sanity, daily commissions, weekly bosses) across 5 community platforms (`miyoushe`, `kurobbs`, `skland`, `nte`, `silver-palace`) on both Windows Electron and Android APK using shared `packages/community-core`.

**Architecture:** Both Windows (Electron Main) and Android (Native Java + isolated non-pet JS WebView host) implement the identical 3-primitive L3 `PlatformBridge` contract (`vault`, `http`, `interactiveWebView`) so `packages/community-core` runs unmodified on both OSes. Pet WebGL views remain 100% network-isolated; credentials stay locally encrypted per `accountId` (Windows DPAPI `safeStorage` / Android Keystore); any CAPTCHA/risk-control challenge pauses that account and opens its dedicated visible official WebView for manual completion.

**Tech Stack:** Node.js ESM (`packages/community-core`), Electron 35 (`safeStorage`, dynamic `BrowserWindow` `partition`), Android Java 21 (`KeyStore` AES-GCM, `HttpURLConnection`, isolated `CommunityAuthActivity` + `CommunityEngineHost`), `node:test`, `javac` unit tests.

**Spec:** [2026-12-19-omni-bot-pet-design.md](file:///C:/Users/Legion/.gemini/antigravity/brain/ab5c27cd-69ae-4423-9e13-55c3c47760d1/2026-12-19-omni-bot-pet-design.md)
**Prerequisite:** Phase 1 Plan ([2026-12-19-omni-bot-pet-phase1-plan.md](file:///C:/Users/Legion/.gemini/antigravity/brain/ab5c27cd-69ae-4423-9e13-55c3c47760d1/2026-12-19-omni-bot-pet-phase1-plan.md)) completed and passing.

## Global Constraints

- **Zero CAPTCHA bypass (AG1):** Never integrate third-party CAPTCHA solvers or automated slider/click bypasses; return `NEEDS_HUMAN_VERIFICATION` and open the official visible WebView for the user.
- **Zero pet renderer network access (AG2):** Enabling L3 community HTTPS access and Android `INTERNET` permission MUST NOT allow pet renderer windows/WebViews (`index.html` / `overlay.html`) to load any non-local URL.
- **Zero cloud relay (NG1):** Credentials live strictly in Windows `safeStorage` / Android Keystore keyed by `vault://<adapterId>/<accountId>`, never logged in plaintext, never exported in backups.
- **In-app / active-runtime trigger only (NG3):** Triggers on app open, manual "One-Click All" button, or active desktop-pet/floating-overlay reminder tick; zero closed-app Android background workers.
- **Strict domain allowlist:** L3 HTTP bridges MUST reject any request whose hostname is not in the active adapter's `allowedHosts` or whose scheme is not `https:`.

## Review Focus

1. **Android `CookieManager` singleton cross-account leak:** Adding Account B on Android must clear WebView cookies prior to auth, extract Account B's session into Keystore under `accountId_B`, clear again, and inject per-account headers directly in `CommunityHttpBridge` so Account A and Account B never cross-contaminate. *(Pinned in Task 2)*
2. **Domain allowlist & redirect escape:** If a community endpoint responds with a `302` redirect to a host outside `adapter.allowedHosts`, the L3 HTTP bridge must refuse to follow the redirect with credentials attached. *(Pinned in Task 1 & Task 2)*
3. **Partial adapter failure isolation:** If `skland` or `nte` returns HTTP 500 or schema drift during `runAll()`, `miyoushe` and `kurobbs` results and DailyNotes must still succeed and persist cleanly, while the failing sub-task degrades to `DEGRADED_WEBVIEW`. *(Pinned in Task 5 & Task 6)*
4. **Forum task human-paced throttling & like/unlike safety:** Forum daily tasks must enforce configured randomized inter-step delays (injected/mockable clock in tests) and cap per-run requests so an account cannot spin in a fast loop. *(Pinned in Task 3 & Task 4)*
5. **Android pet WebView firewall after adding `INTERNET` permission:** Once `INTERNET` permission is added to `AndroidManifest.xml` for L3 community requests, `MainActivity` and `FloatingPetService` pet WebViews must enforce `shouldInterceptRequest` blocking all `http://` / `https://` requests with empty 403 responses. *(Pinned in Task 2)*

---

### Task 1: Windows L3 Secure Platform Bridge (`apps/desktop/src/community-bridge.cjs`)

**Files:**
- Create: `apps/desktop/src/community-bridge.cjs`
- Create: `apps/desktop/src/community-ipc.cjs`
- Modify: `apps/desktop/src/main.cjs` (wire IPC handlers for community center, keep pet window `webRequest` strictly local-only)
- Modify: `apps/desktop/src/settings-preload.cjs` (expose safe community IPC methods to Control Center only, NOT to pet preload)
- Test: `tests/desktop-bridge.test.mjs`

**Interfaces:**
- Consumes: `@omni-bot-pet/community-core` (`assertAllowedHost`, `createCommunityOrchestrator`, `ADAPTER_REGISTRY`)
- Produces:
  - `createDesktopCommunityBridge({ userDataDir, safeStorage, fetchImpl, openWindow }) -> PlatformBridge`:
    - `vault.get(adapterId, accountId)`, `vault.set(adapterId, accountId, secretObj)`, `vault.delete(adapterId, accountId)`
    - `http.request(adapterId, { url, method, headers, body, accountId })` (enforces `allowedHosts`, `redirect: 'manual'`, blocks cross-host credential forwarding)
    - `interactiveWebView.openAuth({ adapterId, accountId, url, successMatcher }) -> Promise<{ cookies, localStorage, capturedTokens }>` (uses `partition: 'persist:community-' + adapterId + '-' + accountId`)
    - `interactiveWebView.openHumanVerify({ adapterId, accountId, url }) -> Promise<{ completed: boolean }>`

- [ ] **Step 1: Write the failing test `tests/desktop-bridge.test.mjs` (pinning Review Focus #2)**
  Assert:
  1. `vault.set` writes encrypted blobs (ciphertext on disk does not contain plaintext `stoken`/`cookie`) and roundtrips cleanly per `(adapterId, accountId)` without overwriting sibling accounts.
  2. `http.request` allows URLs in `adapter.allowedHosts`, blocks non-allowlisted hosts, blocks `http://`, and refuses `302` redirect to an unlisted host (never forwarding Cookie/Authorization headers).
  3. `interactiveWebView` computes distinct `partition` strings for two accounts on the same adapter.
  4. Pet window `preload.cjs` exposes zero community credential or network APIs.
- [ ] **Step 2: Run test to verify it fails**
  Run: `node --test tests/desktop-bridge.test.mjs`
  Expected: FAIL (`Cannot find module 'apps/desktop/src/community-bridge.cjs'`).
- [ ] **Step 3: Implement `community-bridge.cjs`, `community-ipc.cjs`, and wire into `main.cjs` & `settings-preload.cjs`**
  Use Electron `safeStorage.encryptString` / `decryptString` (with injectable crypto provider for headless unit testing), manual redirect host re-validation, and per-account isolated `BrowserWindow` sessions.
- [ ] **Step 4: Run test to verify it passes**
  Run: `node --test tests/desktop-bridge.test.mjs`
  Expected: PASS.
- [ ] **Step 5: Commit**
  `git add apps/desktop/src tests/desktop-bridge.test.mjs && git commit -m "feat(desktop): add encrypted multi-account L3 community bridge and isolated auth windows"`

---

### Task 2: Android L3 Secure Platform Bridge (`CredentialVault`, `CommunityHttpBridge`, `CommunityAuthActivity`, `CommunityEngineHost`)

**Files:**
- Create: `apps/android/java/com/omnibotpet/app/community/CredentialVault.java`
- Create: `apps/android/java/com/omnibotpet/app/community/CommunityHttpBridge.java`
- Create: `apps/android/java/com/omnibotpet/app/community/CommunityAuthActivity.java`
- Create: `apps/android/java/com/omnibotpet/app/community/CommunityEngineHost.java`
- Modify: `apps/android/AndroidManifest.xml` (add `INTERNET` permission + register `CommunityAuthActivity`)
- Modify: `apps/android/java/com/omnibotpet/app/MainActivity.java` & `FloatingPetService.java` (enforce `shouldInterceptRequest` local-only firewall on pet WebViews, wire `CommunityEngineHost` for Control Drawer)
- Modify: `apps/android/scripts/build-apk.mjs` (bundle `packages/community-core` JS into `assets/vendor/community-core.js` and compile new Java sources)
- Test: `apps/android/test/CommunityBridgeTest.java`, `tests/android-bridge-contract.test.mjs`

**Interfaces:**
- Consumes: `packages/community-core` bundled JS
- Produces:
  - Android JS-to-Native bridge (`window.OmniCommunityBridge`) exposing the exact same `vault`, `http`, and `interactiveWebView` contract as Windows Task 1.
  - Pet WebView `LocalOnlyWebViewClient.isAllowedPetUrl(String url)` blocking all `http:` / `https:` URLs.

- [ ] **Step 1: Write failing Java + Node tests `CommunityBridgeTest.java` and `tests/android-bridge-contract.test.mjs` (pinning Review Focus #1, #2, #5)**
  Assert:
  1. `CommunityHttpBridge.isAllowedUrl(allowedHosts, url)` blocks non-HTTPS, unlisted hosts, and cross-host redirects.
  2. `CredentialVault` stores two accounts for `"miyoushe"` independently with encrypted bytes on disk and zero cross-account bleed.
  3. `LocalOnlyWebViewClient.isAllowedPetUrl("https://bbs.mihoyo.com")` returns `false` while `"file:///android_asset/index.html"` returns `true`.
  4. `CommunityAuthActivity` login flow contract explicitly clears `CookieManager` before and after extracting cookies into `CredentialVault`.
- [ ] **Step 2: Run tests to verify failure**
  Run: `javac ... CommunityBridgeTest.java` & `node --test tests/android-bridge-contract.test.mjs`
  Expected: FAIL (classes not created yet).
- [ ] **Step 3: Implement the 4 Android L3 Java classes, update `AndroidManifest.xml`, add pet WebView local-only firewall, and update `build-apk.mjs`**
- [ ] **Step 4: Run Java tests, Node contract tests, and APK build verification**
  Run: `node --test tests/android-bridge-contract.test.mjs` and `pnpm pet:apk`
  Expected: PASS and signed APK built cleanly.
- [ ] **Step 5: Commit**
  `git add apps/android tests/android-bridge-contract.test.mjs && git commit -m "feat(android): add Keystore multi-account L3 bridge, isolated auth WebView, and pet network firewall"`

---

### Task 3: Implement `miyoushe` Adapter (Genshin + HSR Check-in, MiYouBi Forum Tasks & Live Daily Notes)

**Files:**
- Create: `packages/community-core/src/adapters/miyoushe.mjs`
- Create: `packages/community-core/src/adapters/miyoushe-ds.mjs` (DS signature helper)
- Modify: `packages/community-core/src/adapters/registry.mjs`
- Test: `tests/adapter-miyoushe.test.mjs`

**Interfaces:**
- Consumes: `PlatformBridge` (`vault`, `http`, `interactiveWebView`), `GameDailyNote` schema
- Produces:
  - `miyousheAdapter`: `allowedHosts` (`api-takumi.mihoyo.com`, `api-takumi-record.mihoyo.com`, `bbs-api.miyoushe.com`, `passport-api.mihoyo.com`, `act.mihoyo.com`), `loginByQrOrWebView(bridge, account)`, `inspectAccount`, `runGameCheckins` (Genshin `hk4e_cn` + HSR `hkrpg_cn`, official & bilibili roles), `runForumTasks` (MiYouBi board sign, read 3 posts, like 5 posts, share 1 post with randomized human delay), `fetchDailyNotes` (Genshin resin/commissions/weekly bosses/teapot/expeditions + HSR trailblaze power/reserve/daily training/echo of war/simulated universe).

- [ ] **Step 1: Write the failing test `tests/adapter-miyoushe.test.mjs` (pinning Review Focus #4)**
  Using mocked HTTP responses:
  1. Verifies DS header format & `stoken` + `cookie_token` header injection.
  2. Verifies simultaneous Genshin + HSR check-in for an account binding both games (including `official` + `bilibili` UIDs).
  3. Verifies Geetest challenge (`gt` / `is_risk: true` / retcode `1034`) immediately returns `NEEDS_HUMAN_VERIFICATION` with 0 retries.
  4. Verifies MiYouBi forum tasks respect `sleep()` throttling between calls and stop cleanly when daily quota is already met.
  5. Verifies `fetchDailyNotes` normalizes both Genshin and HSR payloads into valid `GameDailyNote` objects.
- [ ] **Step 2: Run test to verify it fails**
  Run: `node --test tests/adapter-miyoushe.test.mjs`
  Expected: FAIL.
- [ ] **Step 3: Implement `miyoushe.mjs` and `miyoushe-ds.mjs` and wire into `registry.mjs`**
- [ ] **Step 4: Run test to verify it passes**
  Run: `node --test tests/adapter-miyoushe.test.mjs`
  Expected: PASS.
- [ ] **Step 5: Commit**
  `git add packages/community-core tests/adapter-miyoushe.test.mjs && git commit -m "feat(community): implement miyoushe adapter for Genshin/HSR check-ins, forum tasks, and daily notes"`

---

### Task 4: Implement `kurobbs` Adapter (WuWa Check-in, KuroBi Forum Tasks & Live Waveplate Daily Notes)

**Files:**
- Create: `packages/community-core/src/adapters/kurobbs.mjs`
- Modify: `packages/community-core/src/adapters/registry.mjs`
- Test: `tests/adapter-kurobbs.test.mjs`

**Interfaces:**
- Consumes: `PlatformBridge`, `GameDailyNote` schema
- Produces:
  - `kurobbsAdapter`: `allowedHosts` (`api.kurobbs.com`, `www.kurobbs.com`), `inspectAccount` (binds WuWa roles), `runGameCheckins` (WuWa daily reward check-in), `runForumTasks` (KuroBBS community check-in, browse, like, share with human-paced throttling), `fetchDailyNotes` (Waveplates `current/240`, Crystal Solvent reserve, daily activity `current/100`, weekly bosses `remaining/3`, radio/pioneer podcast tracker).

- [ ] **Step 1: Write the failing test `tests/adapter-kurobbs.test.mjs` (pinning Review Focus #4)**
  Assert mocked KuroBBS token auth, WuWa game check-in, already-checked idempotency, risk-control `NEEDS_HUMAN_VERIFICATION` halt, human-paced forum task execution, and WuWa `GameDailyNote` normalization (Waveplates + weekly bosses + activity).
- [ ] **Step 2: Run test to verify it fails**
  Run: `node --test tests/adapter-kurobbs.test.mjs`
  Expected: FAIL.
- [ ] **Step 3: Implement `kurobbs.mjs` and wire into `registry.mjs`**
- [ ] **Step 4: Run test to verify it passes**
  Run: `node --test tests/adapter-kurobbs.test.mjs`
  Expected: PASS.
- [ ] **Step 5: Commit**
  `git add packages/community-core tests/adapter-kurobbs.test.mjs && git commit -m "feat(community): implement kurobbs adapter for WuWa check-ins, forum tasks, and waveplate notes"`

---

### Task 5: Implement `skland` Adapter (Arknights + Endfield Check-in, Community Tasks & Live Sanity/Endfield Daily Notes)

**Files:**
- Create: `packages/community-core/src/adapters/skland.mjs`
- Create: `packages/community-core/src/adapters/skland-sign.mjs` (HMAC/MD5 Skland request signature helper)
- Modify: `packages/community-core/src/adapters/registry.mjs`
- Test: `tests/adapter-skland.test.mjs`

**Interfaces:**
- Consumes: `PlatformBridge`, `GameDailyNote` schema
- Produces:
  - `sklandAdapter`: `allowedHosts` (`zonai.skland.com`, `as.hypergryph.com`, `www.skland.com`), Hypergryph pass → Skland `cred` + `sign` exchange, multi-game role binding (`arknights` + `endfield`, official + bilibili), daily check-ins for both games, available community tasks, and live Arknights sanity/RIIC/annihilation + Endfield DailyNote normalization with graceful `DEGRADED_WEBVIEW` fallback if an Endfield endpoint shifts.

- [ ] **Step 1: Write the failing test `tests/adapter-skland.test.mjs` (pinning Review Focus #3)**
  Assert Skland signature generation, dual-game binding (`arknights` + `endfield`), independent official/bilibili check-ins, Arknights sanity/annihilation `GameDailyNote` normalization, and graceful single-game `DEGRADED_WEBVIEW` fallback when Endfield endpoint returns 500 without failing Arknights.
- [ ] **Step 2: Run test to verify it fails**
  Run: `node --test tests/adapter-skland.test.mjs`
  Expected: FAIL.
- [ ] **Step 3: Implement `skland.mjs` and `skland-sign.mjs` and wire into `registry.mjs`**
- [ ] **Step 4: Run test to verify it passes**
  Run: `node --test tests/adapter-skland.test.mjs`
  Expected: PASS.
- [ ] **Step 5: Commit**
  `git add packages/community-core tests/adapter-skland.test.mjs && git commit -m "feat(community): implement skland adapter for Arknights and Endfield check-ins and daily notes"`

---

### Task 6: Implement `nte` (异环) & `silver-palace` (白银之城) Adapters + Dual-Platform Live UI Wiring, Pet Celebrations/Alerts & Release Builds

**Files:**
- Create: `packages/community-core/src/adapters/nte.mjs` (塔吉多 / 异环 official adapter with API + `webview-only` fallback + vitality note/manual calibration)
- Create: `packages/community-core/src/adapters/silver-palace.mjs` (`silverpalace.cn` / TapTap `webview-only` check-in portal + manual stamina tracker + API upgrade slot)
- Modify: `packages/community-core/src/adapters/registry.mjs`
- Modify: `apps/desktop/src/settings.html`, `apps/desktop/src/settings.js`, `apps/desktop/src/main.cjs`, `apps/desktop/src/renderer.js` (wire live multi-account UI, DailyNote dashboard with live countdown timers, one-click run-all, optional run-on-startup toggle, CAPTCHA manual-verify popup button, pet `cheer`/`starry` celebration & `>=90%` stamina reminder bubble)
- Modify: `apps/android/assets/index.html`, `apps/android/assets/overlay.html`, `apps/android/java/com/omnibotpet/app/MainActivity.java` (wire identical live DailyNote + multi-account check-in UI via `CommunityEngineHost`, pet celebration & stamina alert linkage)
- Test: `tests/phase2-e2e.test.mjs`

**Interfaces:**
- Consumes: Tasks 1–5 (`CommunityOrchestrator`, all 5 adapters, Windows & Android L3 bridges)
- Produces: Final Phase 2 Windows portable `.exe` and Android signed `.apk` with all 23 characters + full 5-community multi-account check-in, forum tasks, and live DailyNote dashboard.

- [ ] **Step 1: Write the failing test `tests/phase2-e2e.test.mjs` (pinning Review Focus #3 & #5)**
  Assert end-to-end across all 5 adapters (`miyoushe`, `kurobbs`, `skland`, `nte`, `silver-palace`):
  1. `runAll()` with mixed multi-account fixtures completes `miyoushe`, `kurobbs`, `skland`, degrades `silver-palace` cleanly to `DEGRADED_WEBVIEW` / manual confirmation, isolates a simulated `nte` 500 error without failing others, and triggers `shouldCelebrate: true` when all enabled API accounts finish.
  2. A stamina note projected to `>= 90%` emits `nearCapGames` pet alert state.
  3. Sanitized backup export from both Desktop and Android settings serializers contains 0 credential fields.
- [ ] **Step 2: Run test to verify it fails**
  Run: `node --test tests/phase2-e2e.test.mjs`
  Expected: FAIL.
- [ ] **Step 3: Implement `nte.mjs`, `silver-palace.mjs`, and wire live Community & DailyNote UI + pet triggers on Windows Desktop and Android**
- [ ] **Step 4: Run full test suite and build final dual-platform Phase 2 artifacts**
  Run:
  - `pnpm test`
  - `pnpm build`
  - `pnpm pet:exe`
  - `pnpm pet:apk`
  Expected: 100% automated tests PASS; updated `OmniBotPet.exe` and `OmniBotPet-v1.0.0.apk` (aligned + V1/V2/V3 signed) built cleanly.
- [ ] **Step 5: Commit Phase 2 release**
  `git add packages/community-core apps tests && git commit -m "feat(phase2): wire live 5-community multi-account check-in, forum tasks, and daily notes across Win/Android"`
