package com.omnibotpet.app.community;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Pattern;

/**
 * Isolated visible Activity for official login and human verification (zero CAPTCHA bypass).
 * Strictly separated from pet WebViews and enforces Android CookieManager singleton hygiene
 * via AuthSessionFlow before loading, after extraction, and on cancel/destroy.
 */
public class CommunityAuthActivity extends Activity {
    public static final String EXTRA_REQUEST_ID = "requestId";
    public static final String EXTRA_ADAPTER_ID = "adapterId";
    public static final String EXTRA_ACCOUNT_ID = "accountId";
    public static final String EXTRA_URL = "url";
    public static final String EXTRA_MODE = "mode";
    public static final String EXTRA_SUCCESS_REGEX = "successRegex";

    public static final String MODE_AUTH = "auth";
    public static final String MODE_HUMAN_VERIFY = "human_verify";

    public interface AuthCallback {
        void onFinished(boolean ok, boolean completed, boolean savedToVault, String error);
    }

    private static final ConcurrentHashMap<String, AuthCallback> CALLBACKS = new ConcurrentHashMap<>();

    static void registerCallback(String requestId, AuthCallback callback) {
        if (requestId != null && !requestId.isEmpty() && callback != null) {
            CALLBACKS.put(requestId, callback);
        }
    }

    static void removeCallback(String requestId) {
        if (requestId != null && !requestId.isEmpty()) {
            CALLBACKS.remove(requestId);
        }
    }

    private static final class AndroidCookieOps implements AuthSessionFlow.CookieOps {
        @Override
        public void clearAllCookiesAndStorage() {
            CookieManager cm = CookieManager.getInstance();
            cm.removeAllCookies(ignored -> cm.flush());
            cm.flush();
            WebStorage.getInstance().deleteAllData();
        }

        @Override
        public String getCookie(String url) {
            String value = CookieManager.getInstance().getCookie(url);
            return value != null ? value : "";
        }
    }

    private final AtomicBoolean settled = new AtomicBoolean(false);
    private WebView authWebView;
    private AuthSessionFlow flow;
    private String requestId = "";
    private String mode = MODE_AUTH;
    private Pattern successPattern;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        super.onCreate(savedInstanceState);

        Intent intent = getIntent();
        requestId = safeExtra(intent, EXTRA_REQUEST_ID);
        String adapterId = safeExtra(intent, EXTRA_ADAPTER_ID);
        String accountId = safeExtra(intent, EXTRA_ACCOUNT_ID);
        String startUrl = safeExtra(intent, EXTRA_URL);
        String requestedMode = safeExtra(intent, EXTRA_MODE);
        mode = MODE_HUMAN_VERIFY.equals(requestedMode) ? MODE_HUMAN_VERIFY : MODE_AUTH;

        String successRegex = safeExtra(intent, EXTRA_SUCCESS_REGEX);
        if (MODE_AUTH.equals(mode) && !successRegex.isEmpty()) {
            try {
                successPattern = Pattern.compile(successRegex);
            } catch (Exception ignored) {
                successPattern = null;
            }
        }

        List<String> allowedHosts = CommunityHttpBridge.getAllowedHosts(adapterId);
        if (allowedHosts.isEmpty()) {
            deliverResult(false, false, false, "HOST_NOT_ALLOWED");
            finish();
            return;
        }

        CredentialVault vault;
        try {
            vault = CommunityEngineHost.openDefaultVault(this);
        } catch (Exception e) {
            deliverResult(false, false, false, "KEYSTORE_UNAVAILABLE");
            finish();
            return;
        }

        final String safeStartUrl;
        try {
            flow = new AuthSessionFlow(adapterId, accountId, allowedHosts, new AndroidCookieOps(), vault);
            safeStartUrl = flow.beginSession(startUrl);
        } catch (Exception e) {
            deliverResult(false, false, false, "HOST_NOT_ALLOWED");
            finish();
            return;
        }

        buildUi(adapterId);

        // Wait for async CookieManager clear callback before issuing the first auth request
        // so Account A cookies can never leak into Account B's navigation.
        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.removeAllCookies(ignored -> {
            cm.flush();
            WebStorage.getInstance().deleteAllData();
            if (!isFinishing() && !isDestroyed() && authWebView != null) {
                authWebView.loadUrl(safeStartUrl);
            }
        });
    }

    private void buildUi(String adapterId) {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#0f172a"));

        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setBackgroundColor(Color.parseColor("#111b37"));
        int padH = dp(12);
        int padV = dp(8);
        header.setPadding(padH, padV, padH, padV);

        TextView title = new TextView(this);
        title.setText((MODE_HUMAN_VERIFY.equals(mode) ? "安全验证 · " : "官方登录 · ") + adapterId);
        title.setTextColor(Color.parseColor("#e8f4ff"));
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        header.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        Button doneBtn = new Button(this);
        doneBtn.setText(MODE_HUMAN_VERIFY.equals(mode) ? "已完成验证" : "完成登录");
        doneBtn.setOnClickListener(v -> finishWithCompletion());
        header.addView(doneBtn, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        Button cancelBtn = new Button(this);
        cancelBtn.setText("取消");
        cancelBtn.setOnClickListener(v -> finishWithCancel());
        header.addView(cancelBtn, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        root.addView(header, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        authWebView = new WebView(this);
        WebSettings ws = authWebView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setAllowFileAccess(false);
        ws.setAllowContentAccess(false);
        ws.setAllowFileAccessFromFileURLs(false);
        ws.setAllowUniversalAccessFromFileURLs(false);
        ws.setSupportMultipleWindows(false);
        ws.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        authWebView.setWebChromeClient(new WebChromeClient());
        authWebView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request != null ? request.getUrl() : null;
                String url = uri != null ? uri.toString() : null;
                return flow == null || !flow.isNavigationAllowed(url);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return flow == null || !flow.isNavigationAllowed(url);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (MODE_AUTH.equals(mode)
                    && successPattern != null
                    && url != null
                    && successPattern.matcher(url).find()) {
                    finishWithCompletion();
                }
            }
        });

        root.addView(authWebView, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        setContentView(root);
    }

    private void finishWithCompletion() {
        if (!settled.compareAndSet(false, true)) {
            return;
        }
        boolean saved = false;
        String error = null;
        boolean ok = true;
        try {
            if (flow != null) {
                saved = flow.completeAndExtract();
            }
        } catch (Exception e) {
            ok = false;
            error = "VAULT_WRITE_FAILED";
        }
        clearWebViewArtifacts();
        deliverResult(ok, true, saved, error);
        setResult(ok ? RESULT_OK : RESULT_CANCELED);
        finish();
    }

    private void finishWithCancel() {
        if (settled.compareAndSet(false, true)) {
            if (flow != null) {
                flow.cancelAndCleanup();
            }
            clearWebViewArtifacts();
            deliverResult(true, false, false, null);
        }
        setResult(RESULT_CANCELED);
        finish();
    }

    private void clearWebViewArtifacts() {
        if (authWebView != null) {
            authWebView.stopLoading();
            authWebView.clearHistory();
            authWebView.clearCache(true);
        }
    }

    private void deliverResult(boolean ok, boolean completed, boolean savedToVault, String error) {
        AuthCallback cb = !requestId.isEmpty() ? CALLBACKS.remove(requestId) : null;
        if (cb != null) {
            cb.onFinished(ok, completed, savedToVault, error);
        }
    }

    @Override
    public void onBackPressed() {
        finishWithCancel();
    }

    @Override
    protected void onDestroy() {
        if (settled.compareAndSet(false, true)) {
            if (flow != null) {
                flow.cancelAndCleanup();
            }
            deliverResult(true, false, false, null);
        } else {
            // Defensive double-clear on exit so singleton CookieManager stays empty.
            new AndroidCookieOps().clearAllCookiesAndStorage();
        }
        if (authWebView != null) {
            clearWebViewArtifacts();
            authWebView.destroy();
            authWebView = null;
        }
        super.onDestroy();
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value,
            getResources().getDisplayMetrics()
        ));
    }

    private static String safeExtra(Intent intent, String key) {
        if (intent == null) return "";
        String value = intent.getStringExtra(key);
        return value != null ? value.trim() : "";
    }
}
