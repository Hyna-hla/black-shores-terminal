package com.omnibotpet.app.community;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Pure-Java lifecycle controller enforcing strict Android CookieManager singleton hygiene:
 * 1) Validate the URL. Only an isolated profile owned by the same account may resume.
 * 2) Extract cookies across every allowlisted host (preserving parent-domain cookies).
 * 3) Persist encrypted payload directly into CredentialVault (never returned to JS).
 * 4) Clear all cookies & WebStorage AFTER extraction and on cancel/destroy.
 */
public final class AuthSessionFlow {
    public interface CookieOps {
        void clearAllCookiesAndStorage();
        default void clearBeforeLoad(Runnable ready) {
            clearAllCookiesAndStorage();
            ready.run();
        }
        String getCookie(String url);
    }

    private final String adapterId;
    private final String accountId;
    private final List<String> allowedHosts;
    private final CookieOps cookieOps;
    private final CredentialVault vault;
    private boolean completed;

    public AuthSessionFlow(
        String adapterId,
        String accountId,
        List<String> allowedHosts,
        CookieOps cookieOps,
        CredentialVault vault
    ) {
        this.adapterId = CredentialVault.validateId(adapterId, "adapterId");
        this.accountId = CredentialVault.validateId(accountId, "accountId");
        if (allowedHosts == null || allowedHosts.isEmpty()) {
            throw new IllegalArgumentException("allowedHosts must not be empty");
        }
        if (cookieOps == null) {
            throw new IllegalArgumentException("cookieOps is required");
        }
        if (vault == null) {
            throw new IllegalArgumentException("vault is required");
        }
        Set<String> normalized = new LinkedHashSet<>();
        for (String h : allowedHosts) {
            if (h != null && !h.trim().isEmpty()) {
                normalized.add(h.trim().toLowerCase(Locale.ROOT));
            }
        }
        if (normalized.isEmpty()) {
            throw new IllegalArgumentException("allowedHosts must contain valid hostnames");
        }
        this.allowedHosts = Collections.unmodifiableList(new ArrayList<>(normalized));
        this.cookieOps = cookieOps;
        this.vault = vault;
    }

    public List<String> getAllowedHosts() {
        return allowedHosts;
    }

    public boolean isNavigationAllowed(String url) {
        return CommunityHttpBridge.isAllowedUrl(allowedHosts, url);
    }

    public String beginSession(String startUrl) {
        return beginSession(startUrl, () -> {});
    }

    public String beginSession(String startUrl, Runnable ready) {
        if (!CommunityHttpBridge.isAllowedUrl(allowedHosts, startUrl)) {
            throw new SecurityException("Auth start URL is not allowed for adapter \"" + adapterId + "\"");
        }
        cookieOps.clearBeforeLoad(ready);
        return startUrl.trim();
    }

    boolean canResumeProfile(String owner) {
        return "skland".equals(adapterId) && accountId.equals(owner) && vault.has(adapterId, accountId);
    }

    /**
     * Extracts per-host cookies and immediately clears singleton CookieManager/WebStorage
     * on the caller's thread (UI thread on Android).
     */
    public Map<String, String> extractCookiesAndClear() {
        try {
            return snapshotCookies();
        } finally {
            clearSession();
        }
    }

    void clearSession() {
        completed = true;
        cookieOps.clearAllCookiesAndStorage();
    }

    // An early tap on "完成登录" must leave the page and SMS challenge intact.
    Map<String, String> snapshotCookies() {
        Map<String, String> result = new LinkedHashMap<>();
        for (String host : allowedHosts) {
            String raw = cookieOps.getCookie("https://" + host + "/");
            if (raw != null && !raw.trim().isEmpty()) result.put(host, raw.trim());
        }
        return result;
    }

    static boolean hasLoginCredentials(List<List<String>> groups, Map<String, String> cookies, Map<String, String> storage) {
        Set<String> fields = new LinkedHashSet<>();
        for (Map.Entry<String, String> item : storage.entrySet()) {
            if (hasValue(item.getValue())) fields.add(item.getKey());
        }
        for (String header : cookies.values()) {
            for (String part : header.split(";")) {
                int i = part.indexOf('=');
                if (i > 0 && hasValue(part.substring(i + 1))) fields.add(part.substring(0, i).trim());
            }
        }
        for (List<String> group : groups) {
            if (!group.isEmpty() && fields.containsAll(group)) return true;
        }
        return false;
    }

    private static boolean hasValue(String raw) {
        if (raw == null) return false;
        String value = raw.trim();
        if (value.startsWith("\"")) {
            try {
                Object decoded = CommunityHttpBridge.MiniJson.parse(value);
                if (!(decoded instanceof String)) return false;
                value = ((String) decoded).trim();
            } catch (IllegalArgumentException invalid) {
                return false;
            }
        }
        return !value.isEmpty() && !"null".equalsIgnoreCase(value) && !"undefined".equalsIgnoreCase(value)
            && !"false".equalsIgnoreCase(value) && !value.startsWith("{") && !value.startsWith("[");
    }

    // A forum-only sign-in cannot start game attendance. Keep the official page
    // open and leave any working game login in the vault untouched.
    String loginProblem(List<List<String>> groups, Map<String, String> cookies, Map<String, String> storage) {
        if (!hasLoginCredentials(groups, cookies, storage)) {
            return "尚未检测到登录信息，请在官网完成登录后再试。";
        }
        if ("miyoushe".equals(adapterId)) {
            List<List<String>> gameGroups = new ArrayList<>();
            for (List<String> group : groups) {
                if (!group.contains("stoken") && !group.contains("stoken_v2")) gameGroups.add(group);
            }
            if (!hasLoginCredentials(gameGroups, cookies, storage)) {
                return "仅检测到社区登录，缺少游戏签到授权。请确认官网账号已登录。";
            }
        }
        return null;
    }

    /**
     * Persists strictly host-scoped cookiesByHost into CredentialVault (no merged flat cookie field).
     * Safe to invoke on a background executor off the UI thread.
     */
    public boolean persistCookies(Map<String, String> cookiesByHost) throws Exception {
        return persistSession(cookiesByHost, null);
    }

    private static void copyNonEmptyStrings(Map<?, ?> src, Map<String, String> dst) {
        if (src == null) return;
        for (Map.Entry<?, ?> entry : src.entrySet()) {
            if (entry.getKey() == null || entry.getValue() == null) continue;
            String k = String.valueOf(entry.getKey()).trim();
            String v = String.valueOf(entry.getValue()).trim();
            if (!k.isEmpty() && !v.isEmpty()) {
                dst.put(k, v);
            }
        }
    }

    /**
     * Persists strictly host-scoped cookiesByHost and optional safe localStorage snapshot
     * into CredentialVault. Only an incremental verification may merge with the prior identity.
     * Strictly omits any merged flat "cookie" field.
     * Safe to invoke on a background executor off the UI thread.
     */
    public boolean persistSession(
        Map<String, String> cookiesByHost,
        Map<String, String> localStorage
    ) throws Exception {
        return persistSession(cookiesByHost, localStorage, false);
    }

    boolean persistSession(
        Map<String, String> cookiesByHost,
        Map<String, String> localStorage,
        boolean freshLogin
    ) throws Exception {
        Map<String, String> incomingCookies = new LinkedHashMap<>();
        Map<String, String> incomingStorage = new LinkedHashMap<>();
        copyNonEmptyStrings(cookiesByHost, incomingCookies);
        copyNonEmptyStrings(localStorage, incomingStorage);
        if (incomingCookies.isEmpty() && incomingStorage.isEmpty()) {
            return false;
        }

        Map<String, Object> secret = new LinkedHashMap<>();
        Map<String, String> mergedCookies = new LinkedHashMap<>();
        Map<String, String> mergedStorage = new LinkedHashMap<>();
        String existingRaw = null;
        try {
            // A full sign-in replaces the previous identity. Human verification is incremental.
            if (!freshLogin) {
                existingRaw = vault.get(adapterId, accountId);
            }
        } catch (Exception ignored) {
            existingRaw = null;
        }
        if (existingRaw != null && !existingRaw.trim().isEmpty()) {
            try {
                Object parsed = CommunityHttpBridge.MiniJson.parse(existingRaw);
                if (parsed instanceof Map) {
                    Map<?, ?> existing = (Map<?, ?>) parsed;
                    for (Map.Entry<?, ?> entry : existing.entrySet()) {
                        if (entry.getKey() == null) continue;
                        String key = String.valueOf(entry.getKey());
                        if ("capturedAt".equals(key)
                            || "cookie".equals(key)
                            || "cookiesByHost".equals(key)
                            || "localStorage".equals(key)) {
                            continue;
                        }
                        secret.put(key, entry.getValue());
                    }
                    if (existing.get("cookiesByHost") instanceof Map) {
                        copyNonEmptyStrings((Map<?, ?>) existing.get("cookiesByHost"), mergedCookies);
                    }
                    if (existing.get("localStorage") instanceof Map) {
                        copyNonEmptyStrings((Map<?, ?>) existing.get("localStorage"), mergedStorage);
                    }
                }
            } catch (Exception ignored) {
                // Replace unreadable legacy blob cleanly when fresh credentials are captured.
            }
        }

        mergedCookies.putAll(incomingCookies);
        mergedStorage.putAll(incomingStorage);

        if (!mergedCookies.isEmpty()) {
            secret.put("cookiesByHost", mergedCookies);
        }
        if (!mergedStorage.isEmpty()) {
            secret.put("localStorage", mergedStorage);
        }
        secret.put("capturedAt", System.currentTimeMillis());
        vault.set(adapterId, accountId, CommunityHttpBridge.MiniJson.stringify(secret));
        return true;
    }

    public boolean completeAndExtract() throws Exception {
        Map<String, String> cookiesByHost = extractCookiesAndClear();
        return persistCookies(cookiesByHost);
    }

    public boolean cancelAndCleanup() {
        boolean wasOpen = !completed;
        clearSession();
        return wasOpen;
    }
}
