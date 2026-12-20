package com.omnibotpet.app;

import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;

/** Hard WebView firewall blocking every non-asset/non-local request in pet views. */
public class LocalOnlyWebViewClient extends WebViewClient {
    public static boolean isAllowedPetUrl(String url) {
        return PetUrlGuard.isAllowedPetUrl(url);
    }

    @Override
    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        Uri uri = request != null ? request.getUrl() : null;
        return !isAllowedPetUrl(uri != null ? uri.toString() : null);
    }

    @Override
    public boolean shouldOverrideUrlLoading(WebView view, String url) {
        return !isAllowedPetUrl(url);
    }

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        Uri uri = request != null ? request.getUrl() : null;
        String url = uri != null ? uri.toString() : null;
        if (isAllowedPetUrl(url)) {
            return null;
        }
        return new WebResourceResponse(
            "text/plain",
            "utf-8",
            403,
            "Blocked",
            null,
            new ByteArrayInputStream("Blocked by OmniBotPet local-only guard".getBytes(StandardCharsets.UTF_8))
        );
    }
}
