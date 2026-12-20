package com.omnibotpet.app.community;

import android.content.Context;
import android.content.Intent;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.security.Key;
import java.security.KeyStore;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;

/**
 * Android L3 community engine host attached as window.OmniCommunityBridge on the
 * Control Drawer WebView only (never attached to FloatingPetService overlay WebView).
 *
 * - Credentials live exclusively in AndroidKeyStore AES-256-GCM encrypted storage.
 * - HTTPS calls run on a bounded in-process ExecutorService (active-runtime only; no background daemons).
 * - Auth / human verification always launch the isolated visible CommunityAuthActivity.
 */
public final class CommunityEngineHost {
    private static final String VAULT_DIR_NAME = "community_vault";
    private static final Object KEY_LOCK = new Object();
    private static final Map<String, String> DEFAULT_LOGIN_URLS = createDefaultLoginUrls();

    private static Map<String, String> createDefaultLoginUrls() {
        Map<String, String> map = new LinkedHashMap<>();
        map.put("miyoushe", "https://www.miyoushe.com/");
        map.put("kurobbs", "https://www.kurobbs.com/");
        map.put("skland", "https://www.skland.com/");
        map.put("nte", "https://nte.wanmei.com/");
        map.put("silver-palace", "https://www.silverpalace.cn/");
        return Collections.unmodifiableMap(map);
    }

    private final Context appContext;
    private volatile WebView webView;
    private final ExecutorService executor;
    private CredentialVault vault;
    private CommunityHttpBridge httpBridge;

    public CommunityEngineHost(Context context, WebView webView) {
        this.appContext = context.getApplicationContext();
        this.webView = webView;
        this.executor = Executors.newFixedThreadPool(2, r -> {
            Thread t = new Thread(r, "omni-community-http");
            t.setDaemon(true);
            return t;
        });
    }

    static SecretKey loadOrCreateAndroidVaultKey() throws Exception {
        synchronized (KEY_LOCK) {
            KeyStore ks = KeyStore.getInstance(CredentialVault.ANDROID_KEYSTORE);
            ks.load(null);
            Key existing = ks.getKey(CredentialVault.KEY_ALIAS, null);
            if (existing instanceof SecretKey) {
                return (SecretKey) existing;
            }
            KeyGenerator kg = KeyGenerator.getInstance(
                KeyProperties.KEY_ALGORITHM_AES,
                CredentialVault.ANDROID_KEYSTORE
            );
            kg.init(
                new KeyGenParameterSpec.Builder(
                    CredentialVault.KEY_ALIAS,
                    KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
                )
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256)
                    .setRandomizedEncryptionRequired(true)
                    .build()
            );
            return kg.generateKey();
        }
    }

    static CredentialVault openDefaultVault(Context context) throws Exception {
        File dir = new File(context.getNoBackupFilesDir(), VAULT_DIR_NAME);
        return new CredentialVault(dir, loadOrCreateAndroidVaultKey());
    }

    private synchronized CredentialVault requireVault() throws Exception {
        if (vault == null) {
            vault = openDefaultVault(appContext);
        }
        return vault;
    }

    private synchronized CommunityHttpBridge requireHttpBridge() throws Exception {
        if (httpBridge == null) {
            httpBridge = new CommunityHttpBridge(requireVault());
        }
        return httpBridge;
    }

    @JavascriptInterface
    public String getBridgeInfo() {
        try {
            JSONObject adapters = new JSONObject();
            for (Map.Entry<String, List<String>> entry : CommunityHttpBridge.getDefaultAdapterHosts().entrySet()) {
                JSONArray hosts = new JSONArray();
                for (String host : entry.getValue()) {
                    hosts.put(host);
                }
                adapters.put(entry.getKey(), hosts);
            }
            JSONObject info = new JSONObject();
            info.put("platform", "android");
            info.put("bridgeName", "OmniCommunityBridge");
            info.put("vaultBackend", "AndroidKeyStore-AES-256-GCM");
            info.put("maxRedirectHops", CommunityHttpBridge.MAX_REDIRECT_HOPS);
            info.put("adapters", adapters);
            return info.toString();
        } catch (Exception e) {
            return "{\"platform\":\"android\",\"bridgeName\":\"OmniCommunityBridge\"}";
        }
    }

    @JavascriptInterface
    public boolean vaultHas(String adapterId, String accountId) {
        try {
            return requireVault().has(adapterId, accountId);
        } catch (Exception e) {
            return false;
        }
    }

    /** Returns sanitized credential presence only; raw secrets never cross into JS. */
    @JavascriptInterface
    public String vaultGet(String adapterId, String accountId) {
        try {
            boolean present = requireVault().has(adapterId, accountId);
            return new JSONObject().put("ok", true).put("hasCredential", present).toString();
        } catch (Exception e) {
            return "{\"ok\":false,\"hasCredential\":false,\"code\":\"VAULT_ERROR\"}";
        }
    }

    @JavascriptInterface
    public boolean vaultSet(String adapterId, String accountId, String secretJson) {
        try {
            requireVault().set(adapterId, accountId, secretJson);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @JavascriptInterface
    public boolean vaultDelete(String adapterId, String accountId) {
        try {
            return requireVault().delete(adapterId, accountId);
        } catch (Exception e) {
            return false;
        }
    }

    @JavascriptInterface
    public void httpRequest(String requestId, String reqJson) {
        executor.execute(() -> {
            String responseJson;
            try {
                responseJson = requireHttpBridge().requestJson(reqJson);
            } catch (Exception e) {
                responseJson = "{\"ok\":false,\"status\":0,\"code\":\"KEYSTORE_UNAVAILABLE\",\"error\":\"Keystore unavailable\",\"headers\":{},\"text\":\"\",\"url\":\"\"}";
            }
            dispatchCallback(requestId, responseJson);
        });
    }

    @JavascriptInterface
    public void openAuth(String requestId, String optsJson) {
        launchInteractiveActivity(requestId, optsJson, CommunityAuthActivity.MODE_AUTH);
    }

    @JavascriptInterface
    public void openHumanVerify(String requestId, String optsJson) {
        launchInteractiveActivity(requestId, optsJson, CommunityAuthActivity.MODE_HUMAN_VERIFY);
    }

    private void launchInteractiveActivity(String requestId, String optsJson, String mode) {
        String adapterId;
        String accountId;
        String startUrl;
        String successRegex;
        try {
            JSONObject opts = new JSONObject(optsJson != null ? optsJson : "{}");
            adapterId = CredentialVault.validateId(opts.optString("adapterId", ""), "adapterId");
            accountId = CredentialVault.validateId(opts.optString("accountId", ""), "accountId");
            List<String> allowedHosts = CommunityHttpBridge.getAllowedHosts(adapterId);
            if (allowedHosts.isEmpty()) {
                dispatchAuthError(requestId, mode, adapterId, accountId, "HOST_NOT_ALLOWED", "Adapter not registered");
                return;
            }
            String requestedUrl = opts.optString("url", "").trim();
            startUrl = requestedUrl.isEmpty() ? DEFAULT_LOGIN_URLS.get(adapterId) : requestedUrl;
            if (!CommunityHttpBridge.isAllowedUrl(allowedHosts, startUrl)) {
                dispatchAuthError(requestId, mode, adapterId, accountId, "HOST_NOT_ALLOWED", "Start URL is not allowlisted");
                return;
            }
            successRegex = opts.optString("successRegex", "").trim();
        } catch (Exception e) {
            dispatchAuthError(requestId, mode, "", "", "INVALID_REQUEST", "Invalid auth request");
            return;
        }

        final String safeAdapterId = adapterId;
        final String safeAccountId = accountId;
        CommunityAuthActivity.registerCallback(requestId, (ok, completed, savedToVault, error) -> {
            try {
                JSONObject res = new JSONObject();
                res.put("ok", ok);
                res.put("completed", completed);
                res.put("savedToVault", savedToVault);
                res.put("mode", mode);
                res.put("adapterId", safeAdapterId);
                res.put("accountId", safeAccountId);
                if (error != null) {
                    res.put("code", error);
                }
                dispatchCallback(requestId, res.toString());
            } catch (Exception ignored) {
                dispatchAuthError(requestId, mode, safeAdapterId, safeAccountId, "CALLBACK_ERROR", "Callback serialization failed");
            }
        });

        try {
            Intent intent = new Intent(appContext, CommunityAuthActivity.class);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            intent.putExtra(CommunityAuthActivity.EXTRA_REQUEST_ID, requestId);
            intent.putExtra(CommunityAuthActivity.EXTRA_ADAPTER_ID, safeAdapterId);
            intent.putExtra(CommunityAuthActivity.EXTRA_ACCOUNT_ID, safeAccountId);
            intent.putExtra(CommunityAuthActivity.EXTRA_URL, startUrl);
            intent.putExtra(CommunityAuthActivity.EXTRA_MODE, mode);
            if (!successRegex.isEmpty()) {
                intent.putExtra(CommunityAuthActivity.EXTRA_SUCCESS_REGEX, successRegex);
            }
            appContext.startActivity(intent);
        } catch (Exception e) {
            CommunityAuthActivity.removeCallback(requestId);
            dispatchAuthError(requestId, mode, safeAdapterId, safeAccountId, "LAUNCH_FAILED", "Unable to open auth activity");
        }
    }

    private void dispatchAuthError(
        String requestId,
        String mode,
        String adapterId,
        String accountId,
        String code,
        String message
    ) {
        try {
            JSONObject out = new JSONObject();
            out.put("ok", false);
            out.put("completed", false);
            out.put("savedToVault", false);
            out.put("mode", mode);
            out.put("adapterId", adapterId);
            out.put("accountId", accountId);
            out.put("code", code);
            out.put("error", message);
            dispatchCallback(requestId, out.toString());
        } catch (Exception ignored) {}
    }

    private void dispatchCallback(String requestId, String jsonPayload) {
        WebView view = this.webView;
        if (view == null || requestId == null || requestId.isEmpty()) {
            return;
        }
        String safeJson = jsonPayload.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029");
        String js = "window.__onOmniCommunityCallback && window.__onOmniCommunityCallback("
            + JSONObject.quote(requestId)
            + ","
            + safeJson
            + ")";
        view.post(() -> {
            WebView active = this.webView;
            if (active != null) {
                active.evaluateJavascript(js, null);
            }
        });
    }

    public void shutdown() {
        webView = null;
        executor.shutdownNow();
    }
}
