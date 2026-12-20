package com.omnibotpet.app;

/** Pure Java URL allowlist for Phase 1 local-only pet WebViews (no Android dependency). */
public final class PetUrlGuard {
    private static final String ASSET_PREFIX = "file:///android_asset/";

    private PetUrlGuard() {}

    public static boolean isAllowedPetUrl(String rawUrl) {
        if (rawUrl == null) return false;
        String url = rawUrl.trim();
        if (url.isEmpty()) return false;
        if (url.startsWith("data:") || url.startsWith("blob:")) return true;
        if (!url.startsWith(ASSET_PREFIX)) return false;
        if (url.contains("..") || url.contains("\\")) return false;
        return true;
    }
}
