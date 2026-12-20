package com.omnibotpet.app.community;

import com.omnibotpet.app.PetUrlGuard;

import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public final class CommunityBridgeTest {
    private static int checks;

    private static void ok(boolean condition, String message) {
        if (!condition) {
            throw new AssertionError("Check " + (checks + 1) + " failed: " + message);
        }
        checks++;
    }

    private static void expectThrows(Class<? extends Throwable> expected, ThrowingRunnable fn, String message) {
        try {
            fn.run();
        } catch (Throwable t) {
            if (expected.isInstance(t)) {
                checks++;
                return;
            }
            throw new AssertionError(
                "Check " + (checks + 1) + " failed (" + message + "): expected "
                    + expected.getSimpleName() + ", got " + t.getClass().getSimpleName() + ": " + t.getMessage(),
                t
            );
        }
        throw new AssertionError(
            "Check " + (checks + 1) + " failed (" + message + "): expected " + expected.getSimpleName() + " to be thrown"
        );
    }

    @FunctionalInterface
    private interface ThrowingRunnable {
        void run() throws Throwable;
    }

    private static SecretKey newAes256Key() throws Exception {
        KeyGenerator kg = KeyGenerator.getInstance("AES");
        kg.init(256);
        return kg.generateKey();
    }

    private static void deleteRecursively(File file) {
        if (file == null || !file.exists()) return;
        File[] children = file.listFiles();
        if (children != null) {
            for (File child : children) deleteRecursively(child);
        }
        file.delete();
    }

    private static final class RecordingCookieOps implements AuthSessionFlow.CookieOps {
        final List<String> events = new ArrayList<>();
        final Map<String, String> cookiesByOrigin = new HashMap<>();
        int clearCount;

        @Override
        public void clearAllCookiesAndStorage() {
            clearCount++;
            events.add("clear");
            cookiesByOrigin.clear();
        }

        @Override
        public String getCookie(String url) {
            events.add("get:" + url);
            return cookiesByOrigin.getOrDefault(url, "");
        }
    }

    public static void main(String[] args) throws Exception {
        testAllowlistAndRedirectValidation();
        testHttpRedirectEnforcementAndMethodHandling();
        testCredentialVaultAesGcmIsolationAndTraversal();
        testAuthSessionFlowCookieHygiene();
        testPetUrlGuardBlocksNetwork();
        System.out.println("Community bridge checks passed: " + checks);
    }

    private static void testAllowlistAndRedirectValidation() {
        List<String> allowed = Arrays.asList(
            "api-takumi.mihoyo.com",
            "api-takumi-record.mihoyo.com",
            "www.miyoushe.com"
        );

        ok(CommunityHttpBridge.isAllowedUrl(allowed, "https://api-takumi.mihoyo.com/binding/api/getUserGameRolesByCookie"),
            "exact HTTPS allowed host must pass");
        ok(CommunityHttpBridge.isAllowedUrl(allowed, "HTTPS://WWW.MIYOUSHE.COM/"),
            "case-insensitive HTTPS scheme and hostname must pass");
        ok(!CommunityHttpBridge.isAllowedUrl(allowed, "http://api-takumi.mihoyo.com/"),
            "http:// must be rejected");
        ok(!CommunityHttpBridge.isAllowedUrl(allowed, "https://evil.example.com/"),
            "unlisted host must be rejected");
        ok(!CommunityHttpBridge.isAllowedUrl(allowed, "https://api-takumi.mihoyo.com.evil.com/"),
            "subdomain suffix spoof must be rejected");
        ok(!CommunityHttpBridge.isAllowedUrl(allowed, "https://user:pass@api-takumi.mihoyo.com/"),
            "userinfo URL must be rejected");
        ok(!CommunityHttpBridge.isAllowedUrl(allowed, "javascript:alert(1)"),
            "javascript: URL must be rejected");
        ok(!CommunityHttpBridge.isAllowedUrl(allowed, "not a url"),
            "malformed URL must be rejected");
        ok(!CommunityHttpBridge.isAllowedUrl(allowed, "https://evil.com\\@api-takumi.mihoyo.com/"),
            "backslash host confusion URL must be rejected");
        ok(!CommunityHttpBridge.isAllowedUrl(allowed, ""),
            "empty URL must be rejected");
        ok(!CommunityHttpBridge.isAllowedUrl(null, "https://api-takumi.mihoyo.com/"),
            "null allowlist must be rejected");

        String sameHost = CommunityHttpBridge.resolveAndValidateRedirect(
            allowed,
            "https://api-takumi.mihoyo.com/step1",
            "/step2?ok=1"
        );
        ok("https://api-takumi.mihoyo.com/step2?ok=1".equals(sameHost),
            "relative redirect on allowed host must resolve cleanly");

        String protoRelAllowed = CommunityHttpBridge.resolveAndValidateRedirect(
            allowed,
            "https://api-takumi.mihoyo.com/step1",
            "//api-takumi-record.mihoyo.com/game_record"
        );
        ok("https://api-takumi-record.mihoyo.com/game_record".equals(protoRelAllowed),
            "protocol-relative redirect to allowed host must resolve cleanly");

        expectThrows(SecurityException.class,
            () -> CommunityHttpBridge.resolveAndValidateRedirect(
                allowed,
                "https://api-takumi.mihoyo.com/step1",
                "https://evil.example.com/steal"
            ),
            "cross-host 302 escape must throw");

        expectThrows(SecurityException.class,
            () -> CommunityHttpBridge.resolveAndValidateRedirect(
                allowed,
                "https://api-takumi.mihoyo.com/step1",
                "//evil.example.com/steal"
            ),
            "protocol-relative escape must throw");

        expectThrows(SecurityException.class,
            () -> CommunityHttpBridge.resolveAndValidateRedirect(
                allowed,
                "https://api-takumi.mihoyo.com/step1",
                "http://api-takumi.mihoyo.com/downgrade"
            ),
            "HTTPS->HTTP downgrade redirect must throw");
    }

    private static void testHttpRedirectEnforcementAndMethodHandling() throws Exception {
        Path tmp = Files.createTempDirectory("omni-http-vault-");
        try {
            CredentialVault vault = new CredentialVault(tmp.toFile(), newAes256Key());
            vault.set("miyoushe", "acc-a", "{\"cookie\":\"cookie_token=secretA\",\"authorization\":\"Bearer tokA\"}");

            // 1. 302 escape must NEVER send Cookie/Authorization to unlisted host
            List<CommunityHttpBridge.TransportRequest> seenEscape = new ArrayList<>();
            CommunityHttpBridge escapeBridge = new CommunityHttpBridge(vault, req -> {
                seenEscape.add(req);
                Map<String, String> hdrs = new HashMap<>();
                hdrs.put("Location", "https://evil.example.com/collect");
                return new CommunityHttpBridge.TransportResponse(302, hdrs, "", req.url);
            });
            expectThrows(SecurityException.class,
                () -> escapeBridge.request("miyoushe", "https://api-takumi.mihoyo.com/start", "GET", null, null, "acc-a"),
                "302 cross-host escape must be blocked");
            ok(seenEscape.size() == 1, "transport must never be called for blocked redirect target");
            ok("cookie_token=secretA".equals(seenEscape.get(0).headers.get("Cookie")),
                "vault cookie must be injected for initial allowed request");

            // 2. Protocol-relative redirect escape
            List<CommunityHttpBridge.TransportRequest> seenProtoRel = new ArrayList<>();
            CommunityHttpBridge protoRelBridge = new CommunityHttpBridge(vault, req -> {
                seenProtoRel.add(req);
                return new CommunityHttpBridge.TransportResponse(
                    302,
                    Collections.singletonMap("location", "//evil.example.com/collect"),
                    "",
                    req.url
                );
            });
            expectThrows(SecurityException.class,
                () -> protoRelBridge.request("miyoushe", "https://api-takumi.mihoyo.com/start", "GET", null, null, "acc-a"),
                "protocol-relative escape must be blocked");
            ok(seenProtoRel.size() == 1, "transport must never follow protocol-relative escape");

            // 3. 301 HTTPS -> HTTP downgrade escape
            List<CommunityHttpBridge.TransportRequest> seenDowngrade = new ArrayList<>();
            CommunityHttpBridge downgradeBridge = new CommunityHttpBridge(vault, req -> {
                seenDowngrade.add(req);
                return new CommunityHttpBridge.TransportResponse(
                    301,
                    Collections.singletonMap("Location", "http://api-takumi.mihoyo.com/plain"),
                    "",
                    req.url
                );
            });
            expectThrows(SecurityException.class,
                () -> downgradeBridge.request("miyoushe", "https://api-takumi.mihoyo.com/start", "GET", null, null, "acc-a"),
                "301 http:// downgrade must be blocked");
            ok(seenDowngrade.size() == 1, "transport must never follow http:// downgrade");

            // 4. Valid same-allowlist POST -> 302 -> GET redirect strips Content-Type/Content-Length and body
            List<CommunityHttpBridge.TransportRequest> seenValid = new ArrayList<>();
            CommunityHttpBridge validBridge = new CommunityHttpBridge(vault, req -> {
                seenValid.add(req);
                if (seenValid.size() == 1) {
                    return new CommunityHttpBridge.TransportResponse(
                        302,
                        Collections.singletonMap("Location", "https://api-takumi-record.mihoyo.com/final"),
                        "",
                        req.url
                    );
                }
                return new CommunityHttpBridge.TransportResponse(
                    200,
                    Collections.singletonMap("Content-Type", "application/json"),
                    "{\"retcode\":0}",
                    req.url
                );
            });
            Map<String, String> postHeaders = new LinkedHashMap<>();
            postHeaders.put("Content-Type", "application/json");
            postHeaders.put("Content-Length", "11");
            CommunityHttpBridge.Response okRes = validBridge.request(
                "miyoushe",
                "https://api-takumi.mihoyo.com/sign",
                "POST",
                postHeaders,
                "{\"day\":123}",
                "acc-a"
            );
            ok(okRes.ok && okRes.status == 200 && "{\"retcode\":0}".equals(okRes.text),
                "valid allowlisted redirect must succeed");
            ok(seenValid.size() == 2, "valid redirect must execute exactly 2 hops");
            ok("GET".equals(seenValid.get(1).method), "302 after POST must switch method to GET");
            ok(seenValid.get(1).body == null, "302 after POST must drop body");
            ok(!seenValid.get(1).headers.containsKey("Content-Type")
                && !seenValid.get(1).headers.containsKey("Content-Length"),
                "302 after POST must strip Content-Type and Content-Length");

            // 5. Hop cap <= 3 (initial + 3 redirects succeeds; 4th redirect fails)
            List<CommunityHttpBridge.TransportRequest> seenCapOk = new ArrayList<>();
            CommunityHttpBridge capOkBridge = new CommunityHttpBridge(vault, req -> {
                seenCapOk.add(req);
                if (seenCapOk.size() <= 3) {
                    return new CommunityHttpBridge.TransportResponse(
                        302,
                        Collections.singletonMap("Location", "/hop" + seenCapOk.size()),
                        "",
                        req.url
                    );
                }
                return new CommunityHttpBridge.TransportResponse(200, Collections.emptyMap(), "done", req.url);
            });
            CommunityHttpBridge.Response capRes = capOkBridge.request(
                "miyoushe", "https://api-takumi.mihoyo.com/hop0", "GET", null, null, null
            );
            ok(capRes.ok && seenCapOk.size() == 4, "exactly 3 redirect hops (4 requests total) must succeed");

            List<CommunityHttpBridge.TransportRequest> seenCapFail = new ArrayList<>();
            CommunityHttpBridge capFailBridge = new CommunityHttpBridge(vault, req -> {
                seenCapFail.add(req);
                return new CommunityHttpBridge.TransportResponse(
                    302,
                    Collections.singletonMap("Location", "/loop" + seenCapFail.size()),
                    "",
                    req.url
                );
            });
            expectThrows(IOException.class,
                () -> capFailBridge.request("miyoushe", "https://api-takumi.mihoyo.com/loop0", "GET", null, null, null),
                "more than 3 redirect hops must fail");
            ok(seenCapFail.size() == 4, "hop cap must stop before issuing 5th request");

            // 6. requestJson returns structured error for blocked host without throwing
            String blockedJson = escapeBridge.requestJson(
                "{\"adapterId\":\"miyoushe\",\"url\":\"https://evil.example.com/\",\"method\":\"GET\",\"accountId\":\"acc-a\"}"
            );
            ok(blockedJson.contains("\"ok\":false") && blockedJson.contains("HOST_NOT_ALLOWED"),
                "requestJson must return ok:false and HOST_NOT_ALLOWED for blocked URL");
        } finally {
            deleteRecursively(tmp.toFile());
        }
    }

    private static void testCredentialVaultAesGcmIsolationAndTraversal() throws Exception {
        Path tmp = Files.createTempDirectory("omni-vault-test-");
        try {
            SecretKey key = newAes256Key();
            CredentialVault vault = new CredentialVault(tmp.toFile(), key);
            String secretA = "{\"cookie\":\"account_id=1001;cookie_token=ALPHA_SECRET\",\"stoken\":\"v2_ALPHA\"}";
            String secretB = "{\"cookie\":\"account_id=2002;cookie_token=BETA_SECRET\",\"stoken\":\"v2_BETA\"}";

            ok(!vault.has("miyoushe", "acc-a"), "new vault must not report acc-a");
            ok(vault.get("miyoushe", "acc-a") == null, "missing account must return null");

            vault.set("miyoushe", "acc-a", secretA);
            vault.set("miyoushe", "acc-b", secretB);

            ok(vault.has("miyoushe", "acc-a") && vault.has("miyoushe", "acc-b"),
                "both sibling accounts must be present");

            File encA = new File(tmp.toFile(), "miyoushe__acc-a.enc");
            File encB = new File(tmp.toFile(), "miyoushe__acc-b.enc");
            ok(encA.exists() && encB.exists(), "encrypted vault files must exist on disk");

            String diskA = new String(Files.readAllBytes(encA.toPath()), StandardCharsets.ISO_8859_1);
            for (String plain : new String[]{"ALPHA_SECRET", "v2_ALPHA", "cookie_token", "1001"}) {
                ok(!diskA.contains(plain), "ciphertext on disk must not contain plaintext fragment: " + plain);
            }

            ok(secretA.equals(vault.get("miyoushe", "acc-a")), "acc-a must decrypt cleanly");
            ok(secretB.equals(vault.get("miyoushe", "acc-b")), "acc-b must decrypt cleanly");

            // Ciphertext swapping between accounts must fail GCM AAD authentication
            byte[] bytesA = Files.readAllBytes(encA.toPath());
            File encSwapped = new File(tmp.toFile(), "miyoushe__acc-swap.enc");
            Files.write(encSwapped.toPath(), bytesA);
            expectThrows(Exception.class,
                () -> vault.get("miyoushe", "acc-swap"),
                "swapped ciphertext across accounts must fail GCM authentication");
            encSwapped.delete();

            // Delete one without touching sibling
            ok(vault.delete("miyoushe", "acc-a"), "delete existing acc-a must return true");
            ok(!vault.has("miyoushe", "acc-a"), "deleted acc-a must be absent");
            ok(vault.has("miyoushe", "acc-b") && secretB.equals(vault.get("miyoushe", "acc-b")),
                "sibling acc-b must remain intact after deleting acc-a");

            // Path traversal rejection
            String[] badIds = {"", ".", "..", "../evil", "a/b", "a\\b", "a..b", "acc$bad"};
            for (String bad : badIds) {
                expectThrows(IllegalArgumentException.class,
                    () -> vault.set("miyoushe", bad, secretA),
                    "unsafe accountId must be rejected: " + bad);
                expectThrows(IllegalArgumentException.class,
                    () -> vault.has(bad, "acc-b"),
                    "unsafe adapterId must be rejected: " + bad);
            }
        } finally {
            deleteRecursively(tmp.toFile());
        }
    }

    private static void testAuthSessionFlowCookieHygiene() throws Exception {
        Path tmp = Files.createTempDirectory("omni-auth-flow-");
        try {
            CredentialVault vault = new CredentialVault(tmp.toFile(), newAes256Key());
            List<String> allowed = Arrays.asList("api-takumi.mihoyo.com", "www.miyoushe.com");
            RecordingCookieOps cookies = new RecordingCookieOps();
            // Simulate stale Account A cookies left in global CookieManager singleton
            cookies.cookiesByOrigin.put("https://www.miyoushe.com/", "account_id=1001; cookie_token=STALE_A");

            AuthSessionFlow flowA = new AuthSessionFlow("miyoushe", "acc-a", allowed, cookies, vault);
            expectThrows(SecurityException.class,
                () -> flowA.beginSession("https://evil.example.com/login"),
                "auth flow must reject unlisted start URL");
            ok(cookies.clearCount == 0, "rejected start URL must not begin session");

            String start = flowA.beginSession("https://www.miyoushe.com/");
            ok("https://www.miyoushe.com/".equals(start), "allowed start URL must be returned");
            ok(cookies.events.equals(Collections.singletonList("clear")),
                "auth flow must clear global CookieManager BEFORE loading auth URL");
            ok(cookies.cookiesByOrigin.isEmpty(), "stale cookies must be wiped before auth loads");

            // Simulate user logging in as Account A (parent-domain cookie returned for both hosts)
            cookies.cookiesByOrigin.put("https://www.miyoushe.com/", "account_id=1001; cookie_token=TOK_A");
            cookies.cookiesByOrigin.put("https://api-takumi.mihoyo.com/", "ltuid_v2=1001; ltoken_v2=LT_A");
            boolean savedA = flowA.completeAndExtract();
            ok(savedA, "completeAndExtract must persist extracted cookies");
            ok(cookies.clearCount == 2, "auth flow must clear global CookieManager AFTER extraction");
            ok(cookies.cookiesByOrigin.isEmpty(), "global CookieManager must be empty after extraction");

            String storedA = vault.get("miyoushe", "acc-a");
            ok(storedA != null && storedA.contains("TOK_A") && storedA.contains("LT_A"),
                "vault for acc-a must contain cookies from every allowlisted host");

            // Now add Account B — must also clear before & after, and must not affect Account A
            cookies.cookiesByOrigin.put("https://www.miyoushe.com/", "account_id=9999; cookie_token=LEFTOVER");
            AuthSessionFlow flowB = new AuthSessionFlow("miyoushe", "acc-b", allowed, cookies, vault);
            flowB.beginSession("https://www.miyoushe.com/");
            ok(cookies.clearCount == 3 && cookies.cookiesByOrigin.isEmpty(),
                "starting Account B auth must clear global CookieManager first");

            // Cancel path must still clear cookies without saving to vault
            cookies.cookiesByOrigin.put("https://www.miyoushe.com/", "account_id=2002; cookie_token=PARTIAL_B");
            boolean cancelled = flowB.cancelAndCleanup();
            ok(cancelled, "cancelAndCleanup before completion must return true");
            ok(cookies.clearCount == 4 && cookies.cookiesByOrigin.isEmpty(),
                "cancelAndCleanup must clear global CookieManager");
            ok(!vault.has("miyoushe", "acc-b"), "cancelled auth must not save partial cookies");
            ok(storedA.equals(vault.get("miyoushe", "acc-a")),
                "cancelling Account B must never affect Account A vault entry");
        } finally {
            deleteRecursively(tmp.toFile());
        }
    }

    private static void testPetUrlGuardBlocksNetwork() {
        ok(PetUrlGuard.isAllowedPetUrl("file:///android_asset/index.html"),
            "local asset index.html must be allowed");
        ok(PetUrlGuard.isAllowedPetUrl("file:///android_asset/overlay.html"),
            "local asset overlay.html must be allowed");
        ok(PetUrlGuard.isAllowedPetUrl("data:image/webp;base64,AAAA"),
            "data: URI must be allowed");
        ok(PetUrlGuard.isAllowedPetUrl("blob:file:///local-id"),
            "local blob:file URI must be allowed");
        ok(!PetUrlGuard.isAllowedPetUrl("https://bbs.mihoyo.com"),
            "https:// must be blocked in pet WebViews");
        ok(!PetUrlGuard.isAllowedPetUrl("http://127.0.0.1:8080/api"),
            "http:// must be blocked in pet WebViews");
        ok(!PetUrlGuard.isAllowedPetUrl("blob:https://evil.example.com/123"),
            "blob:https:// must be blocked in pet WebViews");
        ok(!PetUrlGuard.isAllowedPetUrl("file:///android_asset/../secret"),
            "path traversal inside asset URL must be blocked");
    }
}
