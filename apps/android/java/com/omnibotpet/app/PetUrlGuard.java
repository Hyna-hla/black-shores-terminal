package com.omnibotpet.app;

/** Pure Java URL allowlist for local-only pet WebViews (no Android dependency). */
public final class PetUrlGuard {
    private static final String ASSET_PREFIX = "file:///android_asset/";

    private PetUrlGuard() {}

    public static boolean isAllowedPetUrl(String rawUrl) {
        if (rawUrl == null) return false;
        String url = rawUrl.trim();
        if (url.isEmpty()) return false;
        if (url.startsWith("data:")) return true;
        if (url.startsWith("blob:")) {
            return url.startsWith("blob:file:///") || url.startsWith("blob:null/");
        }
        if (!url.startsWith(ASSET_PREFIX)) return false;
        if (url.contains("..") || url.contains("\\")) return false;
        return true;
    }
}
