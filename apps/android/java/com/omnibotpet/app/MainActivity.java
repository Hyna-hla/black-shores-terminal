package com.omnibotpet.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.omnibotpet.app.community.CommunityEngineHost;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity implements SensorEventListener {
    private static final int REQ_IMPORT_PACK = 4101;
    private static final int VOICE_PERMISSION = 4102;
    private static MainActivity foreground;
    private volatile String permissionHint = "";
    private boolean requestPending;

    static boolean openClock(Intent clock) {
        if (foreground == null) return false;
        foreground.startActivity(clock);
        return true;
    }

    static void voiceBubble(String text, boolean listening) {
        MainActivity current = foreground;
        if (current != null && current.webView != null) {
            current.webView.evaluateJavascript(
                "window.onVoiceReply?.(" + JSONObject.quote(text) + "," + listening + ")",
                null
            );
        }
    }

    private void enableVoice() {
        if (foreground != this || VoiceService.running()) return;
        permissionHint = "";
        boolean record = checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == 0;
        boolean notifications = Build.VERSION.SDK_INT < 33 || checkSelfPermission("android.permission.POST_NOTIFICATIONS") == 0;
        if (!record || !notifications) {
            requestPermissions(Build.VERSION.SDK_INT >= 33
                ? new String[]{android.Manifest.permission.RECORD_AUDIO, "android.permission.POST_NOTIFICATIONS"}
                : new String[]{android.Manifest.permission.RECORD_AUDIO}, VOICE_PERMISSION);
            return;
        }
        try { startForegroundService(new Intent(this, VoiceService.class)); }
        catch (RuntimeException e) { permissionHint = "请在应用前台开启语音"; }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        if (code != VOICE_PERMISSION) return;
        if (results.length == 0) { permissionHint = "已取消授权"; return; }
        for (int grant : results) {
            if (grant != 0) {
                permissionHint = "请在系统设置允许麦克风与通知，以便随时关闭监听。";
                return;
            }
        }
        requestPending = true;
        if (foreground == this) { requestPending = false; enableVoice(); }
    }

    private WebView webView;
    private CommunityEngineHost communityHost;
    private SensorManager sensorManager;
    private Sensor accelSensor;
    private boolean gyroEnabled = false;
    private float smoothGx = 0f;
    private float smoothGy = 0f;
    private long lastSensorPushMs = 0L;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        super.onCreate(savedInstanceState);

        boolean light = getPreferences(MODE_PRIVATE).getBoolean("lightTheme", false);
        sensorManager = (SensorManager) getSystemService(Context.SENSOR_SERVICE);
        if (sensorManager != null) accelSensor = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);

        webView = new WebView(this);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        applyAppearance(light);
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);

        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setAllowFileAccess(false);
        ws.setAllowContentAccess(false);
        ws.setAllowFileAccessFromFileURLs(false);
        ws.setAllowUniversalAccessFromFileURLs(false);
        ws.setMediaPlaybackRequiresUserGesture(false);

        webView.setWebViewClient(new LocalOnlyWebViewClient());
        webView.setWebChromeClient(new WebChromeClient());
        webView.addJavascriptInterface(new Bridge(), "AndroidPet");
        webView.addJavascriptInterface(new Appearance(), "AndroidAppearance");
        communityHost = new CommunityEngineHost(this, webView);
        webView.addJavascriptInterface(communityHost, "OmniCommunityBridge");

        setContentView(webView);
        webView.loadUrl("file:///android_asset/index.html");
    }

    private boolean stageVisible = true;
    private boolean lightAppearance;

    private void applyAppearance(boolean light) {
        lightAppearance = light;
        Window win = getWindow();
        int color = stageVisible ? (light ? 0xffe9f0fd : 0xff111629) : (light ? 0xfff2f5fc : 0xff131828);
        webView.setBackgroundColor(color);
        win.setStatusBarColor(stageVisible ? 0xff111b37 : color);
        win.setNavigationBarColor(color);
        View decor = win.getDecorView();
        int mask = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        int flags = decor.getSystemUiVisibility() & ~mask;
        if (light) flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        if (light && !stageVisible) flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        decor.setSystemUiVisibility(flags);
    }

    public final class Appearance {
        @JavascriptInterface public void setStageVisible(boolean visible) {
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed() || stageVisible == visible) return;
                stageVisible = visible;
                applyAppearance(lightAppearance);
            });
        }

        @JavascriptInterface public void useLightTheme(boolean light) {
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) return;
                applyAppearance(light);
                getPreferences(MODE_PRIVATE).edit().putBoolean("lightTheme", light).apply();
            });
        }
    }

    @Override
    public void onBackPressed() {
        if (webView == null) { super.onBackPressed(); return; }
        webView.evaluateJavascript("window.dismissPanel?.() || false", result -> {
            if (!"true".equals(result) && !isFinishing()) moveTaskToBack(true);
        });
    }

    private void updateGyroRegistration() {
        if (sensorManager == null || accelSensor == null) return;
        sensorManager.unregisterListener(this);
        if (gyroEnabled) sensorManager.registerListener(this, accelSensor, SensorManager.SENSOR_DELAY_GAME);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_IMPORT_PACK && resultCode == RESULT_OK && data != null && data.getData() != null) {
            Uri uri = data.getData();
            try (InputStream is = getContentResolver().openInputStream(uri)) {
                if (is == null) return;
                String raw = readUtf8(is);
                String seg = uri.getLastPathSegment();
                String savedId = saveCustomPackToDisk(this, seg != null ? seg : "custom", raw);
                if (savedId != null && webView != null) {
                    final String js = "window.__onCustomPackImported && window.__onCustomPackImported(" + JSONObject.quote(savedId) + ")";
                    webView.post(() -> { if (webView != null) webView.evaluateJavascript(js, null); });
                } else if (webView != null) {
                    webView.post(() -> { if (webView != null) webView.evaluateJavascript("window.__onPackImportError && window.__onPackImportError()", null); });
                }
            } catch (Exception e) {
                if (webView != null) {
                    webView.post(() -> { if (webView != null) webView.evaluateJavascript("window.__onPackImportError && window.__onPackImportError()", null); });
                }
            }
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        foreground = this;
        if (requestPending) { requestPending = false; enableVoice(); }
        if (webView != null) {
            webView.onResume();
            webView.evaluateJavascript("window.__onHostResume && window.__onHostResume()", null);
        }
        if (gyroEnabled) updateGyroRegistration();
    }

    @Override
    protected void onPause() {
        if (foreground == this) foreground = null;
        if (sensorManager != null) sensorManager.unregisterListener(this);
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (sensorManager != null) sensorManager.unregisterListener(this);
        if (communityHost != null) { communityHost.shutdown(); communityHost = null; }
        if (webView != null) { webView.destroy(); webView = null; }
        super.onDestroy();
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (!gyroEnabled || webView == null || event.sensor.getType() != Sensor.TYPE_ACCELEROMETER) return;
        long now = System.currentTimeMillis();
        float rawX = Math.max(-1.2f, Math.min(1.2f, -event.values[0] / 5.5f));
        float rawY = Math.max(-1.2f, Math.min(1.2f, (event.values[1] - 5.2f) / 5.5f));
        smoothGx = smoothGx * 0.80f + rawX * 0.20f;
        smoothGy = smoothGy * 0.80f + rawY * 0.20f;
        if (now - lastSensorPushMs >= 32L) {
            lastSensorPushMs = now;
            final String js = "window.__onNativeTilt && window.__onNativeTilt(" + smoothGx + "," + smoothGy + ")";
            webView.post(() -> { if (webView != null) webView.evaluateJavascript(js, null); });
        }
    }

    @Override public void onAccuracyChanged(Sensor sensor, int accuracy) {}

    public final class Bridge {
        @JavascriptInterface public void toggleVoice(boolean enable) {
            runOnUiThread(() -> {
                if (enable) enableVoice();
                else { permissionHint = ""; stopService(new Intent(MainActivity.this, VoiceService.class)); }
            });
        }
        @JavascriptInterface public boolean voiceOn() { return VoiceService.running(); }
        @JavascriptInterface public String voiceStatus() {
            return !permissionHint.isEmpty() && !VoiceService.running() ? permissionHint : VoiceService.status();
        }
        @JavascriptInterface public String voiceName() {
            return getSharedPreferences("voice", MODE_PRIVATE).getString("wake", "");
        }
        @JavascriptInterface public String effectiveName() { return VoiceService.wake(MainActivity.this); }
        @JavascriptInterface public void voiceNameChoice(String name) {
            if (name != null && (name.isEmpty() || VoiceCommands.validName(name))) {
                getSharedPreferences("voice", MODE_PRIVATE).edit().putString("wake", name).apply();
                VoiceService.refreshName(MainActivity.this);
            }
        }
        @JavascriptInterface public void characterChanged(String id) {
            VoiceService.followCharacter(MainActivity.this, sanitizeAnyId(MainActivity.this, id));
        }
        @JavascriptInterface public String floatingCharacter() {
            return getSharedPreferences("dock", MODE_PRIVATE).getString("character", "");
        }
        @JavascriptInterface public String readRoster() {
            return readAssetText(MainActivity.this, "vendor/roster.json");
        }
        @JavascriptInterface public String readThumbs() {
            return readAssetText(MainActivity.this, "vendor/thumbs/index.json");
        }
        @JavascriptInterface public String loadPack(String id) {
            return readPackJson(MainActivity.this, id);
        }
        @JavascriptInterface public String listCustomPacks() {
            return listCustomPacksJson(MainActivity.this);
        }
        @JavascriptInterface public void openPackPicker() {
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("*/*");
            runOnUiThread(() -> startActivityForResult(intent, REQ_IMPORT_PACK));
        }
        @JavascriptInterface public String saveCustomPack(String fileName, String rawJson) {
            String id = saveCustomPackToDisk(MainActivity.this, fileName, rawJson);
            return id != null ? id : "";
        }
        @JavascriptInterface public boolean deleteCustomPack(String id) {
            if (id == null || !id.startsWith("custom-")) return false;
            File f = new File(customPacksDir(MainActivity.this), sanitizeCustomId(id) + ".json");
            return f.exists() && f.delete();
        }
        @JavascriptInterface public String saveSanitizedBackup(String json) {
            try {
                File out = new File(getExternalFilesDir(null) != null ? getExternalFilesDir(null) : getFilesDir(), "omnibotpet-backup.json");
                try (FileOutputStream fos = new FileOutputStream(out)) {
                    fos.write((json == null ? "{}" : json).getBytes(StandardCharsets.UTF_8));
                }
                return out.getAbsolutePath();
            } catch (Exception e) {
                return "";
            }
        }
        @JavascriptInterface public boolean canDrawOverlays() { return Settings.canDrawOverlays(MainActivity.this); }
        @JavascriptInterface public void requestOverlayPermission() {
            Intent intent = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        }
        @JavascriptInterface public boolean isFloatingRunning() { return FloatingPetService.isRunning(); }
        @JavascriptInterface public void startFloatingPet(String characterId, int sizeDp, boolean goHome) {
            if (!Settings.canDrawOverlays(MainActivity.this)) { requestOverlayPermission(); return; }
            Intent svc = new Intent(MainActivity.this, FloatingPetService.class);
            svc.setAction(FloatingPetService.ACTION_START_OR_UPDATE);
            svc.putExtra("character", sanitizeAnyId(MainActivity.this, characterId));
            svc.putExtra("sizeDp", Math.max(100, Math.min(260, sizeDp)));
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(svc);
            else startService(svc);
            if (goHome) runOnUiThread(() -> moveTaskToBack(true));
        }
        @JavascriptInterface public void stopFloatingPet() {
            stopService(new Intent(MainActivity.this, FloatingPetService.class));
        }
        @JavascriptInterface public void setGyro(boolean enabled) {
            gyroEnabled = enabled;
            runOnUiThread(MainActivity.this::updateGyroRegistration);
        }
    }

    static File customPacksDir(Context ctx) {
        File dir = new File(ctx.getFilesDir(), "custom_packs");
        if (!dir.exists()) dir.mkdirs();
        return dir;
    }

    static String sanitizeCustomId(String raw) {
        String cleaned = raw.replaceAll("\\.json$", "").replaceAll("[^a-zA-Z0-9_\\-\\u4e00-\\u9fa5]", "-");
        if (cleaned.isEmpty()) cleaned = "pack";
        if (cleaned.length() > 36) cleaned = cleaned.substring(0, 36);
        return cleaned.startsWith("custom-") ? cleaned : ("custom-" + cleaned);
    }

    static String saveCustomPackToDisk(Context ctx, String fileName, String rawJson) {
        if (rawJson == null || !rawJson.contains("\"rig\"") || !rawJson.contains("\"face\"")) return null;
        String baseName = fileName != null ? fileName : "pack";
        int slash = Math.max(baseName.lastIndexOf('/'), baseName.lastIndexOf(':'));
        if (slash >= 0 && slash + 1 < baseName.length()) baseName = baseName.substring(slash + 1);
        String id = sanitizeCustomId(baseName);
        File out = new File(customPacksDir(ctx), id + ".json");
        try (FileOutputStream fos = new FileOutputStream(out)) {
            fos.write(rawJson.getBytes(StandardCharsets.UTF_8));
            return id;
        } catch (Exception e) {
            return null;
        }
    }

    static String listCustomPacksJson(Context ctx) {
        File[] files = customPacksDir(ctx).listFiles();
        if (files == null || files.length == 0) return "[]";
        StringBuilder sb = new StringBuilder("[");
        boolean first = true;
        for (File f : files) {
            String fn = f.getName();
            if (!fn.endsWith(".json")) continue;
            String id = fn.substring(0, fn.length() - 5);
            String label = id.replaceFirst("^custom-", "");
            if (!first) sb.append(',');
            first = false;
            sb.append("{\"id\":").append(JSONObject.quote(id))
              .append(",\"name\":").append(JSONObject.quote("★ " + label)).append("}");
        }
        sb.append(']');
        return sb.toString();
    }

    static String readUtf8(InputStream is) throws Exception {
        try (ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[16384];
            int r;
            while ((r = is.read(buf)) != -1) {
                if (bos.size() + r > 12 * 1024 * 1024) throw new java.io.IOException("Oversized file");
                bos.write(buf, 0, r);
            }
            return new String(bos.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    static String readAssetText(Context ctx, String assetPath) {
        try (InputStream is = ctx.getAssets().open(assetPath)) {
            return readUtf8(is);
        } catch (Exception e) {
            return "";
        }
    }

    static String sanitizeBuiltinId(Context ctx, String id) {
        String fallback = "shorekeeper";
        if (id != null && id.matches("^[a-z0-9][a-z0-9_-]{0,40}$")) {
            String json = readAssetText(ctx, "vendor/roster.json");
            if (!json.isEmpty()) {
                try {
                    JSONArray chars = new JSONObject(json).optJSONArray("characters");
                    if (chars != null) {
                        for (int i = 0; i < chars.length(); i++) {
                            JSONObject item = chars.optJSONObject(i);
                            if (item != null && id.equals(item.optString("id"))) return id;
                        }
                        if (chars.length() > 0) fallback = chars.optJSONObject(0).optString("id", fallback);
                    }
                } catch (Exception ignored) {}
            }
        }
        return fallback;
    }

    static String sanitizeAnyId(Context ctx, String id) {
        if (id != null && id.startsWith("custom-")) {
            String cid = sanitizeCustomId(id);
            if (new File(customPacksDir(ctx), cid + ".json").exists()) return cid;
        }
        return sanitizeBuiltinId(ctx, id);
    }

    static String readPackJson(Context ctx, String id) {
        if (id != null && id.startsWith("custom-")) {
            File f = new File(customPacksDir(ctx), sanitizeCustomId(id) + ".json");
            if (f.exists()) {
                try (InputStream is = new FileInputStream(f)) { return readUtf8(is); }
                catch (Exception ignored) {}
            }
        }
        String safe = sanitizeBuiltinId(ctx, id);
        return readAssetText(ctx, "vendor/avatars/" + safe + ".json");
    }
}
