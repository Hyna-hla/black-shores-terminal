package com.omnibotpet.app.community;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.ResultReceiver;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import com.omnibotpet.app.MainActivity;
import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Pattern;

/**
 * Isolated visible Activity for official login and human verification (zero CAPTCHA bypass).
 * Shared profiles are ephemeral. A dedicated Skland process can retain the official
 * site for its last saved local account without affecting other login windows.
 */
public class CommunityAuthActivity extends Activity {
    public static final String EXTRA_CALLBACK = "callback";
    public static final String EXTRA_ADAPTER_ID = "adapterId";
    public static final String EXTRA_ACCOUNT_ID = "accountId";
    public static final String EXTRA_URL = "url";
    public static final String EXTRA_MODE = "mode";
    public static final String EXTRA_FORCE_LOGIN = "forceLogin";
    public static final String EXTRA_SUCCESS_REGEX = "successRegex";

    public static final String MODE_AUTH = "auth";
    public static final String MODE_HUMAN_VERIFY = "human_verify";
    /** Desktop Chrome UA used for the official login WebView (see buildUi for rationale). */
    private static final String DESKTOP_UA =
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

    /** Android 9+ gives the login process a dedicated WebView storage directory.
     * Clearing a login can then never clear the controller's accounts and settings. */
    public static final class Isolated extends CommunityAuthActivity {
        private static boolean initialized;
        @Override protected void onCreate(Bundle state) {
            if (!initialized) {
                WebView.setDataDirectorySuffix("community_auth");
                initialized = true;
            }
            super.onCreate(state);
        }
    }

    public static final class Skland extends CommunityAuthActivity {
        private static boolean initialized;
        @Override protected void onCreate(Bundle state) {
            if (!initialized) {
                WebView.setDataDirectorySuffix("skland_auth");
                initialized = true;
            }
            super.onCreate(state);
        }
    }

    private SharedPreferences siteProfile;
    private String siteOwner;
    private boolean resuming;
    private static final AtomicLong SESSION_SEQ = new AtomicLong(0L);
    private static final AtomicLong ACTIVE_SESSION_ID = new AtomicLong(0L);
    private static final ExecutorService VAULT_EXECUTOR = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "omni-auth-vault");
        t.setDaemon(true);
        return t;
    });

    private static final class AndroidCookieOps implements AuthSessionFlow.CookieOps {
        @Override
        public void clearBeforeLoad(Runnable ready) {
            CookieManager cm = CookieManager.getInstance();
            WebStorage.getInstance().deleteAllData();
            cm.removeAllCookies(ignored -> {
                cm.flush();
                ready.run();
            });
        }

        @Override
        public void clearAllCookiesAndStorage() {
            clearBeforeLoad(() -> {});
        }

        @Override
        public String getCookie(String url) {
            String value = CookieManager.getInstance().getCookie(url);
            return value != null ? value : "";
        }
    }

    private final AtomicBoolean settled = new AtomicBoolean(false);
    private final Handler uiHandler = new Handler(Looper.getMainLooper());
    private Runnable pendingTimeout;
    private long sessionToken = 0L;
    private WebView authWebView;
    private Button doneBtn;
    private TextView hint;
    private boolean loadFailed;
    private AuthSessionFlow flow;
    private ResultReceiver callback;
    private String loginUrl;
    private String initialUrl;
    private String loginScript;
    private final List<String> navigationOnly = new ArrayList<>();
    private final Set<String> storageKeys = new LinkedHashSet<>();
    private final List<List<String>> required = new ArrayList<>();
    private String mode = MODE_AUTH;
    private Pattern successPattern;

    private boolean ownsActiveSession() {
        return sessionToken > 0L && ACTIVE_SESSION_ID.get() == sessionToken;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        super.onCreate(savedInstanceState);

        Intent intent = getIntent();
        callback = intent.getParcelableExtra(EXTRA_CALLBACK);
        final String adapterId = safeExtra(intent, EXTRA_ADAPTER_ID);
        final String accountId = safeExtra(intent, EXTRA_ACCOUNT_ID);
        final String startUrl = safeExtra(intent, EXTRA_URL);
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

        final List<String> allowedHosts = CommunityHttpBridge.getAllowedHosts(adapterId);
        if (allowedHosts.isEmpty() || !CommunityHttpBridge.isAllowedUrl(allowedHosts, startUrl)) {
            settled.set(true);
            deliverResult(false, false, false, "HOST_NOT_ALLOWED");
            finish();
            return;
        }
        try {
            CredentialVault.validateId(adapterId, "adapterId");
            CredentialVault.validateId(accountId, "accountId");
        } catch (Exception e) {
            settled.set(true);
            deliverResult(false, false, false, "HOST_NOT_ALLOWED");
            finish();
            return;
        }

        final String nameZh;
        try {
            JSONObject rules = new JSONObject(MainActivity.readAssetText(this, "vendor/login-rules.json")).getJSONObject(adapterId);
            nameZh = rules.getString("nameZh");
            loginUrl = rules.getString("loginUrl");
            initialUrl = startUrl.trim();
            JSONArray groups = rules.getJSONArray("required");
            for (int i = 0; i < groups.length(); i++) {
                List<String> group = strings(groups.getJSONArray(i));
                required.add(group);
                storageKeys.addAll(group);
            }
            storageKeys.addAll(strings(rules.getJSONArray("optional")));
            if (MODE_AUTH.equals(mode)) {
                navigationOnly.addAll(strings(rules.optJSONArray("navigationOnly")));
                if (initialUrl.equals(loginUrl)) loginScript = MainActivity.readAssetText(this, "vendor/official-login.js");
            }
        } catch (Exception invalidProfile) {
            settled.set(true);
            deliverResult(false, false, false, "INVALID_LOGIN_PROFILE");
            finish();
            return;
        }
        sessionToken = SESSION_SEQ.incrementAndGet();
        if (!ACTIVE_SESSION_ID.compareAndSet(0L, sessionToken)) {
            settled.set(true);
            deliverResult(false, false, false, "AUTH_BUSY");
            finish();
            return;
        }
        if (this instanceof Skland && "skland".equals(adapterId)) {
            siteOwner = accountId;
            siteProfile = getSharedPreferences("skland_web_profile", MODE_PRIVATE);
        }
        buildUi(nameZh);
        doneBtn.setEnabled(false);
        final Context appContext = getApplicationContext();
        VAULT_EXECUTOR.execute(() -> {
            final CredentialVault vault;
            try {
                vault = CommunityEngineHost.openDefaultVault(appContext);
            } catch (Exception e) {
                runOnUiThread(() -> {
                    if (settled.compareAndSet(false, true)) {
                        ACTIVE_SESSION_ID.compareAndSet(sessionToken, 0L);
                        deliverResult(false, false, false, "KEYSTORE_UNAVAILABLE");
                        finish();
                    }
                });
                return;
            }
            runOnUiThread(() -> {
                if (settled.get() || !ownsActiveSession() || isFinishing() || isDestroyed()) return;
                flow = new AuthSessionFlow(adapterId, accountId, allowedHosts, new AndroidCookieOps(), vault);
                CookieManager.getInstance().setAcceptCookie(true);
                Runnable begin = () -> {
                    if (ownsActiveSession() && !settled.get() && authWebView != null) authWebView.loadUrl(initialUrl);
                };
                resuming = siteProfile != null && !intent.getBooleanExtra(EXTRA_FORCE_LOGIN, false)
                    && flow.canResumeProfile(siteProfile.getString("owner", ""));
                if (resuming) begin.run();
                else {
                    if (siteProfile != null) siteProfile.edit().remove("owner").commit();
                    flow.beginSession(initialUrl, begin);
                }
            });
        });
    }

    private static List<String> strings(JSONArray array) throws Exception {
        List<String> values = new ArrayList<>();
        if (array != null) {
            for (int i = 0; i < array.length(); i++) values.add(array.getString(i));
        }
        return values;
    }

    private Button headerButton(String label, boolean primary) {
        Button button = new Button(this);
        button.setText(label);
        button.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        button.setTextColor(Color.parseColor(primary ? "#141b2e" : "#edf1fa"));
        button.setMinWidth(dp(52));
        button.setMinimumWidth(dp(52));
        button.setPadding(dp(13), 0, dp(13), 0);
        GradientDrawable background = new GradientDrawable();
        background.setColor(Color.parseColor(primary ? "#f5f1e9" : "#263149"));
        background.setCornerRadius(dp(22));
        button.setBackground(background);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(44));
        lp.leftMargin = dp(6);
        button.setLayoutParams(lp);
        return button;
    }

    private void buildUi(String communityName) {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#0f172a"));

        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setBackgroundColor(Color.parseColor("#0f172a"));
        int padH = dp(12);
        int padV = dp(8);
        header.setPadding(padH, padV, padH, padV);

        TextView title = new TextView(this);
        title.setText(communityName);
        title.setTextColor(Color.parseColor("#e8f4ff"));
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        header.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        Button cancelBtn = headerButton("取消", false);
        cancelBtn.setOnClickListener(v -> finishWithCancel());
        header.addView(cancelBtn);
        Button reload = headerButton("重载", false);
        reload.setOnClickListener(v -> {
            if (flow != null && pendingTimeout == null && !settled.get()) authWebView.loadUrl(initialUrl);
        });
        header.addView(reload);
        doneBtn = headerButton(MODE_HUMAN_VERIFY.equals(mode) ? "完成验证" : "完成登录", true);
        doneBtn.setOnClickListener(v -> finishWithCompletion());
        header.addView(doneBtn);

        root.addView(header, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        hint = new TextView(this);
        hint.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        hint.setTextColor(Color.parseColor("#c4dcf3"));
        hint.setPadding(padH, 0, padH, padV);
        hint.setText("正在连接官方页面…");
        root.addView(hint, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        ProgressBar progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        root.addView(progress, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(3)));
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
        // Community sites treat the default WebView UA (which carries the "wv" token) as an
        // in-app browser and show an "open/download the app" landing page instead of the
        // login form. Present a desktop Chrome UA so the passport login page renders normally.
        ws.setUserAgentString(DESKTOP_UA);
        ws.setUseWideViewPort(true);
        ws.setLoadWithOverviewMode(true);
        ws.setSupportZoom(true);
        ws.setBuiltInZoomControls(true);
        ws.setDisplayZoomControls(false);

        authWebView.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView view, int value) {
                progress.setProgress(value);
                progress.setAlpha(value < 100 ? 1f : 0f);
            }
        });
        authWebView.setWebViewClient(new WebViewClient() {
            private boolean block(String url) {
                return flow == null || !(flow.isNavigationAllowed(url)
                    || CommunityHttpBridge.isAllowedUrl(navigationOnly, url));
            }

            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return block(request.getUrl().toString());
            }

            @Override public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return block(url);
            }

            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                loadFailed = false;
                doneBtn.setEnabled(false);
                doneBtn.setAlpha(0.5f);
                hint.setText("正在连接官方页面…");
            }

            private void showFailure() {
                loadFailed = true;
                doneBtn.setEnabled(false);
                doneBtn.setAlpha(0.5f);
                hint.setText("登录页加载失败，请检查网络后点「重载」。");
            }

            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) showFailure();
            }

            @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
                if (request.isForMainFrame() && response.getStatusCode() >= 400) showFailure();
            }

            @Override public void onPageCommitVisible(WebView view, String url) {
                if (loadFailed || settled.get() || block(url)) return;
                boolean auth = MODE_AUTH.equals(mode);
                doneBtn.setEnabled(pendingTimeout == null && flow.isNavigationAllowed(url));
                doneBtn.setAlpha(doneBtn.isEnabled() ? 1f : 0.5f);
                String host = Uri.parse(url).getHost();
                if (!flow.isNavigationAllowed(url)) {
                    hint.setText(host + "  ·  登录后请等待返回" + communityName);
                } else {
                    hint.setText(host + (auth ? "  ·  登录后点「完成登录」" : "  ·  请在页面内完成验证"));
                }
                if (!resuming && loginScript != null && loginUrl.split("#", 2)[0].equals(url.split("#", 2)[0])) {
                    view.evaluateJavascript(loginScript, null);
                }
            }

            @Override public void onPageFinished(WebView view, String url) {
                if (!loadFailed && !settled.get() && flow != null && flow.isNavigationAllowed(url)) {
                    if (!doneBtn.isEnabled() && pendingTimeout == null) onPageCommitVisible(view, url);
                    if (MODE_AUTH.equals(mode) && successPattern != null && successPattern.matcher(url).find()) {
                        finishWithCompletion();
                    }
                }
            }
        });

        root.addView(authWebView, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        setContentView(root);
    }

    private String buildStorageSnapshotJs(String origin) {
        return "(function(){var out={};try{if(location.origin!=="
            + JSONObject.quote(origin) + ")return '{}';var ks=" + new JSONArray(storageKeys)
            + ";for(var i=0;i<ks.length;i++){var k=ks[i];var v=localStorage.getItem(k);"
            + "if(v&&String(v).trim())out[k]=String(v).trim();}}catch(e){}return JSON.stringify(out);})();";
    }

    private Map<String, String> parseStorageSnapshot(String rawEvalResult) {
        if (rawEvalResult == null || rawEvalResult.isEmpty() || "null".equals(rawEvalResult)) {
            return Collections.emptyMap();
        }
        try {
            // evaluateJavascript returns a JSON-encoded string literal for JS strings.
            String unwrapped = rawEvalResult.startsWith("\"")
                ? String.valueOf(CommunityHttpBridge.MiniJson.parse(rawEvalResult))
                : rawEvalResult;
            JSONObject obj = new JSONObject(unwrapped);
            Map<String, String> out = new LinkedHashMap<>();
            Iterator<String> it = obj.keys();
            while (it.hasNext()) {
                String k = it.next();
                String v = obj.optString(k, "").trim();
                if (storageKeys.contains(k) && !v.isEmpty()) {
                    out.put(k, v);
                }
            }
            return out;
        } catch (Exception ignored) {
            return Collections.emptyMap();
        }
    }

    private void finishWithCompletion() {
        if (settled.get() || pendingTimeout != null || !ownsActiveSession() || flow == null || authWebView == null) return;
        String url = authWebView.getUrl();
        if (loadFailed || !flow.isNavigationAllowed(url)) return;
        doneBtn.setEnabled(false);
        if (MODE_HUMAN_VERIFY.equals(mode)) {
            saveAndFinish(flow.snapshotCookies(), Collections.emptyMap());
            return;
        }

        // Each attempt has its own guard so a late JS reply cannot complete a later tap.
        AtomicBoolean answered = new AtomicBoolean();
        java.util.function.Consumer<Map<String, String>> accept = storage -> {
            if (!answered.compareAndSet(false, true) || settled.get() || !ownsActiveSession()) return;
            uiHandler.removeCallbacks(pendingTimeout);
            pendingTimeout = null;
            if (loadFailed || !flow.isNavigationAllowed(authWebView.getUrl())) return;
            Map<String, String> cookies = flow.snapshotCookies();
            String problem = flow.loginProblem(required, cookies, storage);
            if (problem != null) {
                hint.setText(problem);
                doneBtn.setEnabled(true);
                return;
            }
            saveAndFinish(cookies, storage);
        };
        pendingTimeout = () -> accept.accept(Collections.emptyMap());
        uiHandler.postDelayed(pendingTimeout, 1500L);
        try {
            String origin = "https://" + Uri.parse(url).getHost();
            authWebView.evaluateJavascript(buildStorageSnapshotJs(origin), value -> accept.accept(parseStorageSnapshot(value)));
        } catch (RuntimeException ignored) {
            accept.accept(Collections.emptyMap());
        }
    }

    private void saveAndFinish(Map<String, String> cookies, Map<String, String> storage) {
        if (!ownsActiveSession() || !settled.compareAndSet(false, true)) return;
        final AuthSessionFlow activeFlow = flow;
        if (siteProfile == null) activeFlow.clearSession();
        else CookieManager.getInstance().flush();
        clearWebViewArtifacts();
        hint.setText("正在保存…");
        VAULT_EXECUTOR.execute(() -> {
            boolean saved = false;
            String error = null;
            try {
                saved = activeFlow.persistSession(cookies, storage, MODE_AUTH.equals(mode));
                if (siteProfile != null && saved) {
                    siteProfile.edit().putString("owner", siteOwner).commit();
                }
            } catch (Exception e) {
                error = "VAULT_WRITE_FAILED";
            }
            final boolean finalSaved = saved;
            final String finalError = error;
            runOnUiThread(() -> {
                ACTIVE_SESSION_ID.compareAndSet(sessionToken, 0L);
                boolean completed = finalError == null && (finalSaved || MODE_HUMAN_VERIFY.equals(mode));
                deliverResult(finalError == null, completed, finalSaved, finalError);
                if (!isFinishing() && !isDestroyed()) {
                    setResult(completed ? RESULT_OK : RESULT_CANCELED);
                    finish();
                }
            });
        });
    }

    private void finishWithCancel() {
        if (settled.compareAndSet(false, true)) {
            if (ownsActiveSession()) {
                if (resuming) {
                    CookieManager.getInstance().flush();
                } else if (flow != null) {
                    flow.cancelAndCleanup();
                } else {
                    new AndroidCookieOps().clearAllCookiesAndStorage();
                }
                ACTIVE_SESSION_ID.compareAndSet(sessionToken, 0L);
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
            if (siteProfile == null) authWebView.clearCache(true);
        }
    }

    private void deliverResult(boolean ok, boolean completed, boolean savedToVault, String error) {
        if (callback == null) return;
        Bundle data = new Bundle();
        data.putBoolean("ok", ok);
        data.putBoolean("completed", completed);
        data.putBoolean("savedToVault", savedToVault);
        if (error != null) data.putString("code", error);
        callback.send(ok ? RESULT_OK : RESULT_CANCELED, data);
        callback = null;
    }

    @Override
    public void onBackPressed() {
        finishWithCancel();
    }

    @Override
    protected void onDestroy() {
        if (pendingTimeout != null) {
            uiHandler.removeCallbacks(pendingTimeout);
            pendingTimeout = null;
        }
        if (settled.compareAndSet(false, true)) {
            // Only clear global CookieManager if this instance still owns the active session;
            // never clobber a newer CommunityAuthActivity session.
            if (ownsActiveSession()) {
                if (resuming) {
                    CookieManager.getInstance().flush();
                } else if (flow != null) {
                    flow.cancelAndCleanup();
                } else {
                    new AndroidCookieOps().clearAllCookiesAndStorage();
                }
                ACTIVE_SESSION_ID.compareAndSet(sessionToken, 0L);
            }
            deliverResult(true, false, false, null);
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
