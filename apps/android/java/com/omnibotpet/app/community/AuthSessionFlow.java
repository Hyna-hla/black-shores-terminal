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
 * 1) Validate start URL and clear all cookies & WebStorage BEFORE loading auth page.
 * 2) Extract cookies across every allowlisted host (preserving parent-domain cookies).
 * 3) Persist encrypted payload directly into CredentialVault (never returned to JS).
 * 4) Clear all cookies & WebStorage AFTER extraction and on cancel/destroy.
 */
public final class AuthSessionFlow {
    public interface CookieOps {
        void clearAllCookiesAndStorage();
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
        if (!CommunityHttpBridge.isAllowedUrl(allowedHosts, startUrl)) {
            throw new SecurityException("Auth start URL is not allowed for adapter \"" + adapterId + "\"");
        }
        cookieOps.clearAllCookiesAndStorage();
        return startUrl.trim();
    }

    /**
     * Extracts per-host cookies and immediately clears singleton CookieManager/WebStorage
     * on the caller's thread (UI thread on Android).
     */
    public Map<String, String> extractCookiesAndClear() {
        try {
            Map<String, String> cookiesByHost = new LinkedHashMap<>();
            for (String host : allowedHosts) {
                String raw = cookieOps.getCookie("https://" + host + "/");
                if (raw == null || raw.trim().isEmpty()) {
                    continue;
                }
                cookiesByHost.put(host, raw.trim());
            }
            completed = true;
            return cookiesByHost;
        } finally {
            cookieOps.clearAllCookiesAndStorage();
        }
    }

    /**
     * Persists strictly host-scoped cookiesByHost into CredentialVault (no merged flat cookie field).
     * Safe to invoke on a background executor off the UI thread.
     */
    public boolean persistCookies(Map<String, String> cookiesByHost) throws Exception {
        if (cookiesByHost == null || cookiesByHost.isEmpty()) {
            return false;
        }
        Map<String, Object> secret = new LinkedHashMap<>();
        secret.put("cookiesByHost", new LinkedHashMap<>(cookiesByHost));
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
        completed = true;
        cookieOps.clearAllCookiesAndStorage();
        return wasOpen;
    }
}
