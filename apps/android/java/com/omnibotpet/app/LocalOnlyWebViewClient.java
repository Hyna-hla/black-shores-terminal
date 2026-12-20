package com.omnibotpet.app;

import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.util.Collections;

/** Hard WebView firewall blocking every non-asset/non-local request in pet views. */
public class LocalOnlyWebViewClient extends WebViewClient {
    public static boolean isAllowedPetUrl(String url) {
        return PetUrlGuard.isAllowedPetUrl(url);
    }

    private static WebResourceResponse blockedResponse() {
        return new WebResourceResponse(
            "text/plain",
            "utf-8",
            403,
            "Forbidden",
            Collections.emptyMap(),
            new ByteArrayInputStream(new byte[0])
        );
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
        return isAllowedPetUrl(url) ? null : blockedResponse();
    }

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, String url) {
        return isAllowedPetUrl(url) ? null : blockedResponse();
    }
}
