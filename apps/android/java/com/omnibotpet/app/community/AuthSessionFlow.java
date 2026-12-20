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

    public boolean completeAndExtract() throws Exception {
        boolean saved = false;
        try {
            Map<String, String> cookiesByHost = new LinkedHashMap<>();
            Map<String, String> mergedPairs = new LinkedHashMap<>();
            for (String host : allowedHosts) {
                String raw = cookieOps.getCookie("https://" + host + "/");
                if (raw == null || raw.trim().isEmpty()) {
                    continue;
                }
                String trimmed = raw.trim();
                cookiesByHost.put(host, trimmed);
                for (String part : trimmed.split(";")) {
                    String pair = part.trim();
                    int eq = pair.indexOf('=');
                    if (eq > 0) {
                        mergedPairs.put(pair.substring(0, eq).trim(), pair);
                    }
                }
            }
            if (!cookiesByHost.isEmpty()) {
                Map<String, Object> secret = new LinkedHashMap<>();
                secret.put("cookiesByHost", cookiesByHost);
                if (!mergedPairs.isEmpty()) {
                    StringBuilder joined = new StringBuilder();
                    boolean first = true;
                    for (String pair : mergedPairs.values()) {
                        if (!first) joined.append("; ");
                        first = false;
                        joined.append(pair);
                    }
                    secret.put("cookie", joined.toString());
                }
                secret.put("capturedAt", System.currentTimeMillis());
                vault.set(adapterId, accountId, CommunityHttpBridge.MiniJson.stringify(secret));
                saved = true;
            }
            completed = true;
            return saved;
        } finally {
            cookieOps.clearAllCookiesAndStorage();
        }
    }

    public boolean cancelAndCleanup() {
        boolean wasOpen = !completed;
        completed = true;
        cookieOps.clearAllCookiesAndStorage();
        return wasOpen;
    }
}
