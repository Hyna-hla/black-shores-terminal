package com.omnibotpet.app;

import android.app.Activity;
import android.content.Context;
import android.content.ContentValues;
import android.provider.MediaStore;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.AtomicFile;
import android.view.DisplayCutout;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;
import com.omnibotpet.app.community.CommunityEngineHost;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity implements SensorEventListener {
    private static final int REQ_IMPORT_PACK = 4101;
    private static final int VOICE_PERMISSION = 4102;
    private static final int REQ_IMPORT_AUDIO = 4103;
    private static final int REQ_OPEN_GACHA = 5101;
    private static final int REQ_READ_JOURNEY=5201, REQ_WRITE_JOURNEY=5202;
    private volatile byte[] journeyBytes;
    private volatile String journeyText="";
    private static final int REQ_SAVE_GACHA = 5102;

    private static volatile MainActivity foreground;
    private static final int FOCUS_PERMISSION = 5203;
    static boolean inForeground() { return foreground != null; }
    private void reportFocusNotice(boolean changed) {
        WebView wv = webView;
        if (wv != null) wv.evaluateJavascript("window.onFocusNotice?.("+FocusNotice.enabled(this)+","+changed+")",null);
    }
    private volatile String permissionHint = "";
    private boolean requestPending;

    static boolean openClock(Intent clock) {
        if (foreground == null) return false;
        foreground.startActivity(clock);
        return true;
    }

    static void voiceBubble(String text, boolean listening) {
        MainActivity current = foreground;
        WebView wv = current != null ? current.webView : null;
        if (wv != null) {
            final String js = "window.onVoiceReply?.(" + JSONObject.quote(text) + "," + listening + ")";
            wv.post(() -> {
                WebView cur = current.webView;
                if (cur != null) cur.evaluateJavascript(js, null);
            });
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
        if (code == FOCUS_PERMISSION) {
            FocusNotice.configure(this, results.length > 0 && results[0] == 0);
            reportFocusNotice(true);
            return;
        }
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

    private FrameLayout rootContainer;
    private volatile WebView webView;
    private CommunityEngineHost communityHost;
    private SensorManager sensorManager;
    private Sensor accelSensor;
    private volatile PetAudioEngine audioEngine;
    private final ExecutorService audioIo = Executors.newSingleThreadExecutor();
    private final ExecutorService archiveIo = Executors.newSingleThreadExecutor();
    private byte[] pendingExportBytes;
    private volatile String importedGacha;
    private volatile boolean gyroEnabled = false;
    private float smoothGx = 0f;
    private float smoothGy = 0f;
    private long lastSensorPushMs = 0L;
    private volatile float safeTopDp = 0f;
    private volatile float safeBottomDp = 0f;
    private volatile float safeLeftDp = 0f;
    private volatile float safeRightDp = 0f;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        super.onCreate(savedInstanceState);

        boolean light = getPreferences(MODE_PRIVATE).getBoolean("lightTheme", false);
        audioEngine = new PetAudioEngine(this);
        sensorManager = (SensorManager) getSystemService(Context.SENSOR_SERVICE);
        if (sensorManager != null) accelSensor = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);

        configureEdgeToEdgeWindow();

        rootContainer = new FrameLayout(this);
        WebView wv = new WebView(this);
        webView = wv;
        wv.setVerticalScrollBarEnabled(false);
        wv.setHorizontalScrollBarEnabled(false);
        wv.setOverScrollMode(View.OVER_SCROLL_NEVER);
        wv.setLayerType(View.LAYER_TYPE_HARDWARE, null);

        WebSettings ws = wv.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setAllowFileAccess(false);
        ws.setAllowContentAccess(false);
        ws.setAllowFileAccessFromFileURLs(false);
        ws.setAllowUniversalAccessFromFileURLs(false);
        ws.setMediaPlaybackRequiresUserGesture(false);

        wv.setWebViewClient(new LocalOnlyWebViewClient());
        wv.setWebChromeClient(new WebChromeClient());
        wv.addJavascriptInterface(new JourneyStore(this,wv,true), "AndroidJournal");
        wv.addJavascriptInterface(new Bridge(), "AndroidPet");
        wv.addJavascriptInterface(new Appearance(), "AndroidAppearance");
        wv.addJavascriptInterface(new Archive(), "AndroidArchive");
        communityHost = new CommunityEngineHost(this, wv);
        wv.addJavascriptInterface(communityHost, "OmniCommunityBridge");

        rootContainer.addView(wv, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ));
        setContentView(rootContainer);
        applyAppearance(light);
        installInsetsListener(rootContainer);
        wv.loadUrl("file:///android_asset/index.html");
    }

    private void configureEdgeToEdgeWindow() {
        Window win = getWindow();
        win.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS | WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION);
        win.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        win.setStatusBarColor(Color.TRANSPARENT);
        win.setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = win.getAttributes();
            lp.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30
                ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            win.setAttributes(lp);
        }
        if (Build.VERSION.SDK_INT >= 29) {
            win.setStatusBarContrastEnforced(false);
            win.setNavigationBarContrastEnforced(false);
        }
        if (Build.VERSION.SDK_INT >= 30) {
            win.setDecorFitsSystemWindows(false);
        }
    }

    private void installInsetsListener(View target) {
        target.setOnApplyWindowInsetsListener((v, insets) -> {
            float density = Math.max(1f, getResources().getDisplayMetrics().density);
            int topPx, bottomPx, leftPx, rightPx, imeBottomPx;
            if (Build.VERSION.SDK_INT >= 30) {
                Insets sys = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                Insets ime = insets.getInsets(WindowInsets.Type.ime());
                topPx = sys.top;
                bottomPx = sys.bottom;
                leftPx = sys.left;
                rightPx = sys.right;
                imeBottomPx = ime.bottom > sys.bottom ? ime.bottom : 0;
            } else {
                topPx = insets.getSystemWindowInsetTop();
                bottomPx = insets.getStableInsetBottom();
                leftPx = insets.getSystemWindowInsetLeft();
                rightPx = insets.getSystemWindowInsetRight();
                if (Build.VERSION.SDK_INT >= 28) {
                    DisplayCutout cutout = insets.getDisplayCutout();
                    if (cutout != null) {
                        topPx = Math.max(topPx, cutout.getSafeInsetTop());
                        bottomPx = Math.max(bottomPx, cutout.getSafeInsetBottom());
                        leftPx = Math.max(leftPx, cutout.getSafeInsetLeft());
                        rightPx = Math.max(rightPx, cutout.getSafeInsetRight());
                    }
                }
                int sysBottom = insets.getSystemWindowInsetBottom();
                imeBottomPx = sysBottom > bottomPx ? sysBottom : 0;
            }
            if (v.getPaddingBottom() != imeBottomPx) {
                v.setPadding(0, 0, 0, imeBottomPx);
            }
            safeTopDp = topPx / density;
            safeBottomDp = imeBottomPx > 0 ? 0f : (bottomPx / density);
            safeLeftDp = leftPx / density;
            safeRightDp = rightPx / density;
            pushSafeInsets();
            if (Build.VERSION.SDK_INT >= 30 && imeBottomPx > 0) {
                return insets.inset(0, 0, 0, imeBottomPx);
            }
            return insets;
        });
        target.requestApplyInsets();
    }

    protected final void pushSafeInsets() {
        final WebView wv = webView;
        if (wv == null) return;
        final String js = String.format(
            Locale.US,
            "window.__applySafeInsets?.(%.1f,%.1f,%.1f,%.1f)",
            safeTopDp, safeBottomDp, safeLeftDp, safeRightDp
        );
        wv.post(() -> {
            WebView cur = webView;
            if (cur != null) cur.evaluateJavascript(js, null);
        });
    }

    private boolean stageVisible = true;
    private boolean skyBright = false;
    private boolean lightAppearance;

    private void applyAppearance(boolean light) {
        lightAppearance = light;
        Window win = getWindow();
        int bg = light ? 0xfff6f4ef : 0xff10131c;
        if (rootContainer != null) rootContainer.setBackgroundColor(bg);
        WebView wv = webView;
        if (wv != null) wv.setBackgroundColor(bg);
        win.setStatusBarColor(Color.TRANSPARENT);
        win.setNavigationBarColor(Color.TRANSPARENT);

        boolean lightStatusIcons = light && (!stageVisible || skyBright);
        boolean lightNavIcons = light;

        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController ic = win.getInsetsController();
            if (ic != null) {
                int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                    | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                int val = (lightStatusIcons ? WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS : 0)
                    | (lightNavIcons ? WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS : 0);
                ic.setSystemBarsAppearance(val, mask);
            }
        } else {
            View decor = win.getDecorView();
            int base = View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
            int mask = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            int flags = (decor.getSystemUiVisibility() & ~mask) | base;
            if (lightStatusIcons) flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (lightNavIcons) flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            decor.setSystemUiVisibility(flags);
        }
    }

    public final class Appearance {
        @JavascriptInterface public void setStageVisible(boolean visible) {
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed() || stageVisible == visible) return;
                stageVisible = visible;
                applyAppearance(lightAppearance);
            });
        }

        @JavascriptInterface public void setSkyBright(boolean bright) {
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed() || skyBright == bright) return;
                skyBright = bright;
                applyAppearance(lightAppearance);
            });
        }

        @JavascriptInterface public String getSafeInsets() {
            return String.format(Locale.US, "%.1f,%.1f,%.1f,%.1f", safeTopDp, safeBottomDp, safeLeftDp, safeRightDp);
        }

        @JavascriptInterface public void useLightTheme(boolean light) {
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) return;
                applyAppearance(light);
                getPreferences(MODE_PRIVATE).edit().putBoolean("lightTheme", light).apply();
            });
        }
    }

    private AtomicFile gachaArchiveFile(boolean previous) {
        return new AtomicFile(new File(getFilesDir(), previous ? "gacha-before-import.json" : "gacha-archive.json"));
    }

    private void replaceAtomicFile(AtomicFile target, byte[] bytes) throws Exception {
        FileOutputStream out = target.startWrite();
        try {
            out.write(bytes);
            target.finishWrite(out);
        } catch (Exception e) {
            target.failWrite(out);
            throw e;
        }
    }

    private void notifyArchiveResult(String status) {
        final WebView wv = webView;
        if (wv == null) return;
        final String js = "window.archiveResult?.(" + JSONObject.quote(status) + ")";
        wv.post(() -> {
            WebView cur = webView;
            if (cur != null) cur.evaluateJavascript(js, null);
        });
    }

    /** Private gacha archive bridge attached exclusively to MainActivity (never exposed to FloatingPetService). */
    public final class Archive {
        @JavascriptInterface public synchronized String read(boolean previous) {
            AtomicFile target = gachaArchiveFile(previous);
            try {
                return new String(target.readFully(), StandardCharsets.UTF_8);
            } catch (java.io.FileNotFoundException e) {
                return target.getBaseFile().exists() ? "!" : "";
            } catch (Exception e) {
                return "!";
            }
        }

        @JavascriptInterface public synchronized boolean save(String json, boolean snapshot) {
            if (json == null || json.length() > 10 * 1024 * 1024) return false;
            try {
                byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
                if (bytes.length > 10 * 1024 * 1024) return false;
                AtomicFile current = gachaArchiveFile(false);
                if (snapshot) {
                    String before = read(false);
                    if ("!".equals(before)) return false;
                    if (!before.isEmpty()) replaceAtomicFile(gachaArchiveFile(true), before.getBytes(StandardCharsets.UTF_8));
                }
                replaceAtomicFile(current, bytes);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface public void choose() {
            runOnUiThread(() -> {
                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                pick.addCategory(Intent.CATEGORY_OPENABLE);
                pick.setType("*/*");
                try { startActivityForResult(pick, REQ_OPEN_GACHA); }
                catch (Exception e) { notifyArchiveResult("read-error"); }
            });
        }

        @JavascriptInterface public String takeImport() {
            String value = importedGacha;
            importedGacha = null;
            return value;
        }

        @JavascriptInterface public void exportLog(String json) {
            if (json == null) return;
            byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
            runOnUiThread(() -> {
                if (pendingExportBytes != null) return;
                pendingExportBytes = bytes;
                Intent pick = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                pick.addCategory(Intent.CATEGORY_OPENABLE);
                pick.setType("application/json");
                pick.putExtra(Intent.EXTRA_TITLE, "WuWa-Gacha-" + System.currentTimeMillis() + ".json");
                try { startActivityForResult(pick, REQ_SAVE_GACHA); }
                catch (Exception e) { pendingExportBytes = null; notifyArchiveResult("save-error"); }
            });
        }

        @JavascriptInterface public void signal(int code) {
            final String clip = code == 1 ? "cheer" : code == 2 ? "curious" : code == 3 ? "happy" : "nod";
            FloatingPetService.notifyPetEvent(clip, "");
        }
    }

    private void fileResult(String code) {
        runOnUiThread(() -> {
            if(webView!=null)webView.evaluateJavascript("window.onJourneyFile?.("+JSONObject.quote(code)+")",null);
        });
    }

    @Override
    public void onBackPressed() {
        WebView wv = webView;
        if (wv == null) { super.onBackPressed(); return; }
        wv.evaluateJavascript("window.dismissPanel?.() || false", result -> {
            if (!"true".equals(result) && !isFinishing()) moveTaskToBack(true);
        });
    }

    private void updateGyroRegistration() {
        if (sensorManager == null || accelSensor == null) return;
        sensorManager.unregisterListener(this);
        if (gyroEnabled && foreground == this) {
            sensorManager.registerListener(this, accelSensor, SensorManager.SENSOR_DELAY_UI);
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if(requestCode==REQ_READ_JOURNEY || requestCode==REQ_WRITE_JOURNEY){
            final Uri uri=data==null?null:data.getData();
            final byte[] bytes=journeyBytes;
            journeyBytes=null;
            if(resultCode!=RESULT_OK||uri==null){fileResult("cancel");return;}
            if(!"content".equals(uri.getScheme())){fileResult("error");return;}
            archiveIo.execute(()->{
                try {
                    if(requestCode==REQ_READ_JOURNEY) {
                        try(InputStream in=getContentResolver().openInputStream(uri)){journeyText=readUtf8(in);}
                        fileResult("read");
                    } else {
                        try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){
                            if(out==null||bytes==null)throw new java.io.IOException();
                            out.write(bytes);
                        }
                        fileResult("saved");
                    }
                } catch(Exception e){fileResult("error");}
            });
            return;
        }
        if (requestCode == REQ_IMPORT_AUDIO && resultCode == RESULT_OK && data != null && data.getData() != null) {
            final Uri uri = data.getData();
            audioIo.execute(() -> {
                PetAudioEngine eng = audioEngine;
                PetAudioEngine.ImportResult res = eng != null
                    ? eng.importCustomAudio(uri)
                    : new PetAudioEngine.ImportResult(false, "", "音频引擎未就绪");
                final String js = res.ok
                    ? "window.__onCustomAudioImported && window.__onCustomAudioImported(" + JSONObject.quote(res.displayName) + ")"
                    : "window.__onCustomAudioError && window.__onCustomAudioError(" + JSONObject.quote(res.error) + ")";
                final WebView wv = webView;
                if (wv != null) {
                    wv.post(() -> {
                        WebView cur = webView;
                        if (cur != null) cur.evaluateJavascript(js, null);
                    });
                }
            });
            return;
        }
        if (requestCode == REQ_OPEN_GACHA || requestCode == REQ_SAVE_GACHA) {
            final Uri uri = data == null ? null : data.getData();
            final byte[] payload = pendingExportBytes;
            if (requestCode == REQ_SAVE_GACHA) pendingExportBytes = null;
            if (resultCode != RESULT_OK || uri == null) return;
            if (!"content".equals(uri.getScheme())) { notifyArchiveResult("uri-error"); return; }
            archiveIo.execute(() -> {
                if (requestCode == REQ_OPEN_GACHA) {
                    try (InputStream in = getContentResolver().openInputStream(uri)) {
                        if (in == null) { notifyArchiveResult("read-error"); return; }
                        importedGacha = readUtf8(in);
                        notifyArchiveResult("read");
                    } catch (Exception e) { notifyArchiveResult("read-error"); }
                } else {
                    if (payload == null) { notifyArchiveResult("save-error"); return; }
                    try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                        if (out == null) { notifyArchiveResult("save-error"); return; }
                        out.write(payload);
                    } catch (Exception e) { notifyArchiveResult("save-error"); return; }
                    notifyArchiveResult("saved");
                }
            });
            return;
        }
        if (requestCode == REQ_IMPORT_PACK && resultCode == RESULT_OK && data != null && data.getData() != null) {
            final Uri uri = data.getData();
            if (!"content".equals(uri.getScheme())) {
                final WebView wv = webView;
                if (wv != null) {
                    wv.post(() -> { WebView cur = webView; if (cur != null) cur.evaluateJavascript("window.__onPackImportError && window.__onPackImportError()", null); });
                }
                return;
            }
            archiveIo.execute(() -> {
                try (InputStream is = getContentResolver().openInputStream(uri)) {
                    if (is == null) return;
                    String raw = readUtf8(is);
                    String seg = uri.getLastPathSegment();
                    String savedId = saveCustomPackToDisk(this, seg != null ? seg : "custom", raw);
                    final WebView wv = webView;
                    if (savedId != null && wv != null) {
                        final String js = "window.__onCustomPackImported && window.__onCustomPackImported(" + JSONObject.quote(savedId) + ")";
                        wv.post(() -> { WebView cur = webView; if (cur != null) cur.evaluateJavascript(js, null); });
                    } else if (wv != null) {
                        wv.post(() -> { WebView cur = webView; if (cur != null) cur.evaluateJavascript("window.__onPackImportError && window.__onPackImportError()", null); });
                    }
                } catch (Exception e) {
                    final WebView wv = webView;
                    if (wv != null) {
                        wv.post(() -> { WebView cur = webView; if (cur != null) cur.evaluateJavascript("window.__onPackImportError && window.__onPackImportError()", null); });
                    }
                }
            });
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        foreground = this;
        FocusNotice.sync(this);
        reportFocusNotice(false);
        FloatingPetService.setInApp(true);
        if (requestPending) { requestPending = false; enableVoice(); }
        WebView wv = webView;
        if (wv != null) {
            wv.onResume();
            pushSafeInsets();
            wv.evaluateJavascript("window.__onHostResume && window.__onHostResume()", null);
        }
        if (gyroEnabled) updateGyroRegistration();
    }

    @Override
    protected void onPause() {
        if (foreground == this) {foreground = null; FloatingPetService.setInApp(false);}
        if (sensorManager != null) sensorManager.unregisterListener(this);
        PetAudioEngine eng = audioEngine;
        if (eng != null) eng.stopAll();
        WebView wv = webView;
        if (wv != null) {
            wv.evaluateJavascript("window.shorePlayer?.send('stop')", null);
            wv.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (sensorManager != null) sensorManager.unregisterListener(this);
        audioIo.shutdown();
        archiveIo.shutdown();
        PetAudioEngine eng = audioEngine;
        audioEngine = null;
        if (eng != null) eng.release();
        if (communityHost != null) { communityHost.shutdown(); communityHost = null; }
        WebView wv = webView;
        webView = null;
        if (wv != null) wv.destroy();
        super.onDestroy();
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        WebView wv = webView;
        if (!gyroEnabled || wv == null || event.sensor.getType() != Sensor.TYPE_ACCELEROMETER) return;
        long now = System.currentTimeMillis();
        float rawX = Math.max(-1.2f, Math.min(1.2f, -event.values[0] / 5.5f));
        float rawY = Math.max(-1.2f, Math.min(1.2f, (event.values[1] - 5.2f) / 5.5f));
        smoothGx = smoothGx * 0.80f + rawX * 0.20f;
        smoothGy = smoothGy * 0.80f + rawY * 0.20f;
        if (now - lastSensorPushMs >= 32L) {
            lastSensorPushMs = now;
            final String js = "window.__onNativeTilt && window.__onNativeTilt(" + smoothGx + "," + smoothGy + ")";
            wv.post(() -> {
                WebView cur = webView;
                if (cur != null) cur.evaluateJavascript(js, null);
            });
        }
    }

    @Override public void onAccuracyChanged(Sensor sensor, int accuracy) {}

    // Publish a complete file in scoped storage. A failed write has no public entry.
    private void publishJourney(byte[] bytes, boolean image){
        Uri uri=null;
        try{
            ContentValues row=new ContentValues();
            row.put(MediaStore.MediaColumns.DISPLAY_NAME,"BlackShores-"+(image?"Postcard-":"Journey-")+System.currentTimeMillis()+(image?".png":".json"));
            row.put(MediaStore.MediaColumns.MIME_TYPE,image?"image/png":"application/json");
            row.put(MediaStore.MediaColumns.RELATIVE_PATH,(image?"Pictures":"Download")+"/BlackShores");
            row.put(MediaStore.MediaColumns.IS_PENDING,1);
            uri=getContentResolver().insert(image?MediaStore.Images.Media.EXTERNAL_CONTENT_URI:MediaStore.Downloads.EXTERNAL_CONTENT_URI,row);
            if(uri==null)throw new java.io.IOException();
            try(OutputStream out=getContentResolver().openOutputStream(uri,"w")){
                if(out==null)throw new java.io.IOException();
                out.write(bytes);
            }
            row.clear();
            row.put(MediaStore.MediaColumns.IS_PENDING,0);
            if(getContentResolver().update(uri,row,null,null)!=1)throw new java.io.IOException();
            fileResult(image?"picture":"download");
        }catch(Exception e){
            if(uri!=null)try{getContentResolver().delete(uri,null,null);}catch(Exception ignored){}
            fileResult("error");
        }
    }
    public final class Bridge {
        @JavascriptInterface public boolean focusNotices() {
            return FocusNotice.enabled(MainActivity.this);
        }
        @JavascriptInterface public void setFocusNotices(boolean enabled) {
            runOnUiThread(()->{
                if (enabled && Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != 0) {
                    requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, FOCUS_PERMISSION);
                    return;
                }
                FocusNotice.configure(MainActivity.this,enabled);
                reportFocusNotice(enabled);
            });
        }
        @JavascriptInterface public String takeJourney() {
            String t=journeyText;journeyText="";return t;
        }
        @JavascriptInterface public void journeyFile(String action,String data){
            boolean pick="pick".equals(action), image="card".equals(action);
            try{
                if(data==null||data.length()>8388608)throw new IllegalArgumentException();
                byte[] output=pick?null:image?android.util.Base64.decode(data,android.util.Base64.DEFAULT):data.getBytes(StandardCharsets.UTF_8);
                if(!pick&&Build.VERSION.SDK_INT>=29){
                    archiveIo.execute(()->publishJourney(output,image));
                    return;
                }
                journeyBytes=output;
                runOnUiThread(()->{
                    try{
                        Intent intent=new Intent(pick?Intent.ACTION_OPEN_DOCUMENT:Intent.ACTION_CREATE_DOCUMENT);
                        intent.addCategory(Intent.CATEGORY_OPENABLE);
                        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|(pick?0:Intent.FLAG_GRANT_WRITE_URI_PERMISSION));
                        intent.setType(pick?"*/*":image?"image/png":"application/json");
                        if(!pick)intent.putExtra(Intent.EXTRA_TITLE,"BlackShores-"+(image?"Postcard-":"Journey-")+System.currentTimeMillis()+(image?".png":".json"));
                        startActivityForResult(intent,pick?REQ_READ_JOURNEY:REQ_WRITE_JOURNEY);
                    }catch(Exception e){journeyBytes=null;fileResult("error");}
                });
            }catch(Exception e){fileResult("error");}
        }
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
        @JavascriptInterface public String homeMesh(String id) {
            if (id == null || !id.equals(sanitizeBuiltinId(MainActivity.this, id))) return "";
            try (InputStream in = getAssets().open("vendor/pier/residents/" + id + ".glb");
                 ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] buf = new byte[32768];
                int count;
                while ((count = in.read(buf)) != -1) {
                    if (out.size() + count > 4194304) return "";
                    out.write(buf, 0, count);
                }
                return android.util.Base64.encodeToString(out.toByteArray(), android.util.Base64.NO_WRAP);
            } catch (java.io.IOException ignored) {
                return "";
            }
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
            runOnUiThread(() -> {
                gyroEnabled = enabled;
                updateGyroRegistration();
            });
        }
        @JavascriptInterface public void notifyOverlay(String clip, String text) {
            FloatingPetService.notifyPetEvent(clip, text);
        }
        @JavascriptInterface public void haptic(String kind) {
            final int code;
            if ("tick".equals(kind)) {
                code = HapticFeedbackConstants.CLOCK_TICK;
            } else if ("confirm".equals(kind)) {
                code = Build.VERSION.SDK_INT >= 30 ? HapticFeedbackConstants.CONFIRM : HapticFeedbackConstants.VIRTUAL_KEY;
            } else if ("medium".equals(kind)) {
                code = HapticFeedbackConstants.LONG_PRESS;
            } else {
                code = HapticFeedbackConstants.KEYBOARD_TAP;
            }
            final WebView wv = webView;
            if (wv != null) {
                wv.post(() -> {
                    WebView cur = webView;
                    if (cur != null) cur.performHapticFeedback(code);
                });
            }
        }
        @JavascriptInterface public void playPetCry(String cue) {
            PetAudioEngine eng = audioEngine;
            if (eng != null) eng.play(cue);
        }
        @JavascriptInterface public String previewPetCry(String cue) {
            PetAudioEngine eng = audioEngine;
            return eng != null ? eng.preview(cue) : "error";
        }
        @JavascriptInterface public boolean canPlayUiSounds() {
            PetAudioEngine eng = audioEngine;
            return eng != null && !eng.isMutedBySystem();
        }
        @JavascriptInterface public boolean isPetSoundOn() {
            PetAudioEngine eng = audioEngine;
            return eng != null && eng.isEnabled();
        }
        @JavascriptInterface public void setPetSoundOn(boolean enabled) {
            PetAudioEngine eng = audioEngine;
            if (eng != null) eng.setEnabled(enabled);
        }
        @JavascriptInterface public String getCustomAudioName() {
            PetAudioEngine eng = audioEngine;
            return eng != null ? eng.getCustomName() : "";
        }
        @JavascriptInterface public void openAudioPicker() {
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("audio/*");
            intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{
                "audio/wav", "audio/x-wav", "audio/ogg", "audio/mpeg", "audio/mp4", "audio/aac"
            });
            runOnUiThread(() -> {
                try {
                    startActivityForResult(intent, REQ_IMPORT_AUDIO);
                } catch (Exception e) {
                    WebView cur = webView;
                    if (cur != null) {
                        cur.evaluateJavascript("window.__onCustomAudioError && window.__onCustomAudioError('无法打开系统音频选择器')", null);
                    }
                }
            });
        }
        @JavascriptInterface public void clearCustomAudio() {
            PetAudioEngine eng = audioEngine;
            if (eng != null) eng.clearCustomAudio();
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

    public static String readAssetText(Context ctx, String assetPath) {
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
