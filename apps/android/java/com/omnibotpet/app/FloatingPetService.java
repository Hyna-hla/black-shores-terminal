package com.omnibotpet.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;

import org.json.JSONObject;

public class FloatingPetService extends Service {
    public static final String ACTION_START_OR_UPDATE = "com.omnibotpet.app.START_OR_UPDATE";
    public static final String ACTION_NEXT_CHAR = "com.omnibotpet.app.NEXT_CHAR";
    public static final String ACTION_STOP = "com.omnibotpet.app.STOP";

    private static final String CHANNEL_ID = "omni_floating_pet";
    private static final int NOTIF_ID = 2501;
    private static volatile FloatingPetService active;

    private WindowManager windowManager;
    private WindowManager.LayoutParams layoutParams;
    private FrameLayout container;
    private WebView webView;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    private String currentCharacter = "shorekeeper";
    private int currentSizeDp = 150;
    private float density = 2.75f;
    private int touchSlop = 16;
    private int dockedSide = 0;

    private SensorManager sensorManager;
    private Sensor accelSensor;
    private ShakeListener shakeListener;
    private BroadcastReceiver screenReceiver;
    private boolean screenOn = true;
    private volatile PetAudioEngine audioEngine;

    private static boolean inApp;
    static void setInApp(boolean inside){
        inApp=inside;
        if(active!=null)active.syncVisibility();
    }
    private void syncVisibility(){
        if(container==null||webView==null)return;
        boolean visible=screenOn&&!inApp;
        container.setVisibility(visible?View.VISIBLE:View.GONE);
        if (!visible) closeCommands();
        webView.evaluateJavascript("window.__screen?.("+visible+")",null);
        if(visible)registerShakeIfScreenOn();
        else if(sensorManager!=null&&shakeListener!=null)sensorManager.unregisterListener(shakeListener);
    }

    public static boolean isRunning() { return active != null; }

    @Override
    public void onCreate() {
        super.onCreate();
        active = this;
        audioEngine = new PetAudioEngine(this);
        SharedPreferences prefs = getSharedPreferences("dock", MODE_PRIVATE);
        dockedSide = prefs.getInt("side", 0);
        currentSizeDp = prefs.getInt("size", 150);
        currentCharacter = MainActivity.sanitizeAnyId(this, prefs.getString("character", "shorekeeper"));
        density = getResources().getDisplayMetrics().density;
        touchSlop = ViewConfiguration.get(this).getScaledTouchSlop();
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
        startForegroundCompat();
        setupShakeAndScreenLifecycle();
    }

    private void setupShakeAndScreenLifecycle() {
        sensorManager = (SensorManager) getSystemService(SENSOR_SERVICE);
        if (sensorManager != null) {
            accelSensor = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
            shakeListener = new ShakeListener();
        }
        screenReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent == null) return;
                String action = intent.getAction();
                if (Intent.ACTION_SCREEN_OFF.equals(action)) {
                    screenOn = false;
                    if (sensorManager != null && shakeListener != null) sensorManager.unregisterListener(shakeListener);
                    PetAudioEngine eng = audioEngine;
                    if (eng != null) eng.stopAll();
                    syncVisibility();
                    if (webView != null) webView.onPause();
                } else if (Intent.ACTION_SCREEN_ON.equals(action)) {
                    screenOn = true;
                    if (webView != null) webView.onResume();
                    syncVisibility();
                }
            }
        };
        IntentFilter filter = new IntentFilter();
        filter.addAction(Intent.ACTION_SCREEN_OFF);
        filter.addAction(Intent.ACTION_SCREEN_ON);
        registerReceiver(screenReceiver, filter);
        registerShakeIfScreenOn();
    }

    private void registerShakeIfScreenOn() {
        if (!inApp && screenOn && sensorManager != null && accelSensor != null && shakeListener != null) {
            sensorManager.registerListener(shakeListener, accelSensor, SensorManager.SENSOR_DELAY_UI);
        }
    }

    private final class ShakeListener implements SensorEventListener {
        private final float[] gravity = new float[3];
        private boolean primed = false;
        private int burstCount = 0;
        private long burstStartMs = 0L;
        private long lastFireMs = 0L;

        @Override
        public void onSensorChanged(SensorEvent event) {
            if (event.sensor.getType() != Sensor.TYPE_ACCELEROMETER) return;
            final float alpha = 0.8f;
            for (int i = 0; i < 3; i++) gravity[i] = alpha * gravity[i] + (1 - alpha) * event.values[i];
            float lx = event.values[0] - gravity[0];
            float ly = event.values[1] - gravity[1];
            float lz = event.values[2] - gravity[2];
            float linear = (float) Math.sqrt(lx * lx + ly * ly + lz * lz);
            if (!primed) { primed = true; return; }
            long now = System.currentTimeMillis();
            if (linear <= 15.5f) return;
            if (burstCount == 0 || now - burstStartMs > 900L) {
                burstCount = 1;
                burstStartMs = now;
            } else {
                burstCount++;
            }
            if (burstCount >= 3 && now - lastFireMs > 2500L) {
                lastFireMs = now;
                burstCount = 0;
                mainHandler.post(() -> {
                    if (webView != null) webView.evaluateJavascript("window.__shakeDizzy && window.__shakeDizzy();", null);
                });
            }
        }

        @Override public void onAccuracyChanged(Sensor sensor, int accuracy) {}
    }

    private void startForegroundCompat() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm != null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "黑海岸终端悬浮窗", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("保持 2.5D 黑海岸终端桌宠悬浮于屏幕上方");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }

        Intent openApp = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (openApp == null) openApp = new Intent(this, MainActivity.class);
        PendingIntent piOpen = PendingIntent.getActivity(this, 1, openApp, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent piNext = PendingIntent.getService(this, 2, new Intent(this, FloatingPetService.class).setAction(ACTION_NEXT_CHAR), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent piStop = PendingIntent.getService(this, 3, new Intent(this, FloatingPetService.class).setAction(ACTION_STOP), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Notification.Builder nb = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O ? new Notification.Builder(this, CHANNEL_ID) : new Notification.Builder(this);
        Notification notif = nb
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("黑海岸终端运行中")
            .setContentText("轻点互动 · 长按松手打开菜单 · 双击换宠")
            .setContentIntent(piOpen)
            .setOngoing(true)
            .addAction(new Notification.Action.Builder(0, "下一角色", piNext).build())
            .addAction(new Notification.Action.Builder(0, "关闭悬浮", piStop).build())
            .build();

        if (Build.VERSION.SDK_INT >= 34) startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        else startForeground(NOTIF_ID, notif);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null) {
            String act = intent.getAction();
            if (ACTION_STOP.equals(act)) { stopSelf(); return START_NOT_STICKY; }
            if (ACTION_NEXT_CHAR.equals(act)) {
                if (webView != null) webView.evaluateJavascript("window.__nextCharacter && window.__nextCharacter()", null);
                return START_STICKY;
            }
            if (intent.hasExtra("character")) currentCharacter = MainActivity.sanitizeAnyId(this, intent.getStringExtra("character"));
            if (intent.hasExtra("sizeDp")) currentSizeDp = Math.max(100, Math.min(260, intent.getIntExtra("sizeDp", 150)));
        }
        if (!Settings.canDrawOverlays(this)) { stopSelf(); return START_NOT_STICKY; }
        ensureOverlayMounted();
        return START_STICKY;
    }

    private int dpToPx(float dp) { return Math.round(dp * density); }
    private int span() { return Math.min(getResources().getDisplayMetrics().widthPixels, dpToPx(currentSizeDp * 1.26f)); }
    private int centerX() {
        if (dockedSide != 0) return dockedSide < 0 ? 0 : getResources().getDisplayMetrics().widthPixels;
        return layoutParams.x + layoutParams.width / 2;
    }

    private void place(int cx, int y, int side, boolean save) {
        DisplayMetrics dm = getResources().getDisplayMetrics();
        int full = span();
        int w = side == 0 ? full : Math.round(full * 0.56f);
        layoutParams.width = w;
        layoutParams.height = full;
        layoutParams.x = side < 0 ? 0 : side > 0 ? dm.widthPixels - w : Math.max(0, Math.min(dm.widthPixels - full, cx - full / 2));
        layoutParams.y = Math.max(0, Math.min(dm.heightPixels - full, y));
        boolean changed = side != dockedSide;
        dockedSide = side;
        if (container != null) windowManager.updateViewLayout(container, layoutParams);
        if (changed && webView != null) webView.evaluateJavascript("window.__setEdgePeek?.(" + side + ")", null);
        if (save) getSharedPreferences("dock", MODE_PRIVATE).edit()
            .putInt("side", side).putInt("y", layoutParams.y).putInt("x", layoutParams.x)
            .putInt("size", currentSizeDp).putString("character", currentCharacter).apply();
    }

    @Override
    public void onConfigurationChanged(Configuration cfg) {
        super.onConfigurationChanged(cfg);
        closeCommands();
        density = getResources().getDisplayMetrics().density;
        if (layoutParams != null) place(centerX(), layoutParams.y, dockedSide, true);
    }

    static void respond(String text, boolean listening) {
        FloatingPetService service = active;
        if (service == null || service.webView == null || !service.screenOn) return;
        service.webView.evaluateJavascript("window.__voiceResponse?.(" + JSONObject.quote(text) + "," + listening + ")", null);
    }

    static void notifyPetEvent(String clip, String text) {
        FloatingPetService service = active;
        if (service == null || service.webView == null || !service.screenOn) return;
        String safeClip = clip != null ? clip : "cheer";
        String safeText = text != null ? text : "";
        service.mainHandler.post(() -> {
            if (service.webView != null) {
                service.webView.evaluateJavascript(
                    "window.__petCommunityReact?.(" + JSONObject.quote(safeClip) + "," + JSONObject.quote(safeText) + ")",
                    null
                );
            }
        });
    }

    private void configureOverlay() {
        webView.evaluateJavascript("window.__applyOverlayConfig?.(" + JSONObject.quote(currentCharacter) + "," + currentSizeDp + "," + dockedSide + ")", null);
    }

    private void ensureOverlayMounted() {
        int spanPx = span();
        if (container != null && webView != null) {
            closeCommands();
            place(centerX(), layoutParams.y, dockedSide, true);
            configureOverlay();
            return;
        }
        DisplayMetrics dm = getResources().getDisplayMetrics();
        layoutParams = new WindowManager.LayoutParams(
            spanPx,
            spanPx,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
            PixelFormat.TRANSLUCENT
        );
        layoutParams.gravity = Gravity.TOP | Gravity.LEFT;
        SharedPreferences prefs = getSharedPreferences("dock", MODE_PRIVATE);
        place(prefs.getInt("x", dm.widthPixels - spanPx - dpToPx(12)) + spanPx / 2,
            prefs.getInt("y", dm.heightPixels - spanPx - dpToPx(120)), dockedSide, true);

        container = new FrameLayout(this);
        container.setBackgroundColor(Color.TRANSPARENT);

        webView = new WebView(this);
        webView.setBackgroundColor(Color.TRANSPARENT);
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);

        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setAllowFileAccess(false);
        ws.setAllowContentAccess(false);
        ws.setAllowFileAccessFromFileURLs(false);
        ws.setAllowUniversalAccessFromFileURLs(false);

        webView.setWebViewClient(new LocalOnlyWebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                configureOverlay();
                syncVisibility();
            }
        });
        webView.addJavascriptInterface(new JourneyStore(this,webView,false), "AndroidJournal");
        webView.addJavascriptInterface(new OverlayBridge(), "AndroidOverlay");
        installTouchController(webView);

        container.addView(webView, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        if(inApp)container.setVisibility(View.GONE);
        windowManager.addView(container, layoutParams);
        webView.loadUrl("file:///android_asset/overlay.html");
    }

    private void installTouchController(View target) {
        target.setOnTouchListener(new View.OnTouchListener() {
            private int startWinX, startWinY, startSide;
            private float downRawX, downRawY;
            private boolean dragging = false;
            private long lastTapUpMs = 0L;
            private long lastLookEvalMs = 0L;
            private Runnable pendingSingleTap = null;

            @Override
            public boolean onTouch(View v, MotionEvent ev) {
                if(menuShowing)return false;
                if (container == null || layoutParams == null) return false;
                switch (ev.getActionMasked()) {
                    case MotionEvent.ACTION_DOWN:
                        startSide = dockedSide;
                        startWinX = startSide == 0 ? centerX() : startSide < 0 ? span() / 2 : getResources().getDisplayMetrics().widthPixels - span() / 2;
                        startWinY = layoutParams.y;
                        downRawX = ev.getRawX();
                        downRawY = ev.getRawY();
                        dragging = false;
                        return true;
                    case MotionEvent.ACTION_MOVE: {
                        float dx = ev.getRawX() - downRawX;
                        float dy = ev.getRawY() - downRawY;
                        if (!dragging && Math.hypot(dx, dy) > touchSlop) dragging = true;
                        if (dragging) {
                            int center = Math.round(startWinX + dx);
                            int y = Math.round(startWinY + dy);
                            boolean along = startSide != 0 && -startSide * dx < dpToPx(32);
                            place(center, y, along ? startSide : 0, false);
                            long now = System.currentTimeMillis();
                            if (webView != null && now - lastLookEvalMs >= 28L) {
                                lastLookEvalMs = now;
                                float gx = Math.max(-1.5f, Math.min(1.5f, dx / dpToPx(90)));
                                float gy = Math.max(-1.5f, Math.min(1.5f, dy / dpToPx(90)));
                                webView.evaluateJavascript("window.__onDragGaze && window.__onDragGaze(" + gx + "," + gy + ")", null);
                            }
                        }
                        return true;
                    }
                    case MotionEvent.ACTION_CANCEL:
                        dragging = false;
                        if (webView != null) webView.evaluateJavascript("window.__onDragEnd?.()", null);
                        return true;
                    case MotionEvent.ACTION_UP: {
                        if (dragging) {
                            if (webView != null) webView.evaluateJavascript("window.__onDragEnd && window.__onDragEnd()", null);
                            dragging = false;
                            int width = getResources().getDisplayMetrics().widthPixels;
                            int cx = Math.round(startWinX + ev.getRawX() - downRawX);
                            int edge = Math.min(width / 3, dpToPx(currentSizeDp * 0.50f + 16));
                            int side = dockedSide != 0 ? dockedSide : cx < edge ? -1 : cx > width - edge ? 1 : 0;
                            place(cx, layoutParams.y, side, true);
                            webView.evaluateJavascript("window.__setEdgePeek?.(" + side + ")", null);
                            return true;
                        }
                        if (dockedSide != 0) {
                            int width = getResources().getDisplayMetrics().widthPixels;
                            int cx = dockedSide < 0 ? span() / 2 + dpToPx(8) : width - span() / 2 - dpToPx(8);
                            place(cx, layoutParams.y, 0, true);
                            webView.evaluateJavascript("window.__tapReact?.()", null);
                            lastTapUpMs = 0;
                            return true;
                        }
                        if(ev.getEventTime()-ev.getDownTime()>=480L){
                            if(pendingSingleTap!=null){mainHandler.removeCallbacks(pendingSingleTap);pendingSingleTap=null;}
                            lastTapUpMs=0L;
                            openCommands();
                            return true;
                        }
                        long now = System.currentTimeMillis();
                        if (now - lastTapUpMs < 290L) {
                            if (pendingSingleTap != null) { mainHandler.removeCallbacks(pendingSingleTap); pendingSingleTap = null; }
                            lastTapUpMs = 0L;
                            if (webView != null) webView.evaluateJavascript("window.__nextCharacter && window.__nextCharacter()", null);
                        } else {
                            lastTapUpMs = now;
                            pendingSingleTap = () -> { if (webView != null) webView.evaluateJavascript("window.__tapReact && window.__tapReact()", null); };
                            mainHandler.postDelayed(pendingSingleTap, 300L);
                        }
                        return true;
                    }
                }
                return false;
            }
        });
    }

    // Temporarily make room for the command strip without changing the saved position.
    private boolean menuShowing;
    private int restX, restY, restWidth, restHeight;
    private final Runnable menuTimeout = this::closeCommands;
    private void openCommands() {
        if (menuShowing || webView == null || container == null || dockedSide != 0 || !screenOn || inApp) return;
        DisplayMetrics dm = getResources().getDisplayMetrics();
        restX = layoutParams.x;
        restY = layoutParams.y;
        restWidth = layoutParams.width;
        restHeight = layoutParams.height;
        int strip = dpToPx(72);
        int w = Math.min(dm.widthPixels, Math.max(restWidth, dpToPx(272)));
        int h = Math.min(dm.heightPixels, restHeight + strip);
        boolean above = restY + restHeight + strip > dm.heightPixels && restY >= strip;
        int x = Math.max(0, Math.min(dm.widthPixels - w, restX + (restWidth - w) / 2));
        int y = Math.max(0, Math.min(dm.heightPixels - h, restY - (above ? strip : 0)));
        int offset = Math.round((restX + restWidth / 2f - x) / density);
        layoutParams.x = x;
        layoutParams.y = y;
        layoutParams.width = w;
        layoutParams.height = h;
        menuShowing = true;
        windowManager.updateViewLayout(container, layoutParams);
        webView.evaluateJavascript("window.__menu?.(" + above + "," + offset + ")", null);
        mainHandler.postDelayed(menuTimeout, 10000L);
    }

    private void closeCommands() {
        if (!menuShowing) return;
        mainHandler.removeCallbacks(menuTimeout);
        menuShowing = false;
        if (webView == null || container == null || layoutParams == null) return;
        layoutParams.x = restX;
        layoutParams.y = restY;
        layoutParams.width = restWidth;
        layoutParams.height = restHeight;
        webView.evaluateJavascript("window.__closeMenu?.()", null);
        windowManager.updateViewLayout(container, layoutParams);
    }

    public final class OverlayBridge {
        @JavascriptInterface public void closeMenu(){ mainHandler.post(FloatingPetService.this::closeCommands); }
        @JavascriptInterface public String readRoster() { return MainActivity.readAssetText(FloatingPetService.this, "vendor/roster.json"); }
        @JavascriptInterface public String loadPack(String id) { return MainActivity.readPackJson(FloatingPetService.this, id); }
        @JavascriptInterface public String listCustomPacks() { return MainActivity.listCustomPacksJson(FloatingPetService.this); }
        @JavascriptInterface public void selectCharacter(String id) {
            String safe = MainActivity.sanitizeAnyId(FloatingPetService.this, id);
            mainHandler.post(() -> {
                currentCharacter = safe;
                getSharedPreferences("dock", MODE_PRIVATE).edit().putString("character", safe).apply();
                VoiceService.followCharacter(FloatingPetService.this, safe);
            });
        }
        @JavascriptInterface public void playCry(String cue) {
            PetAudioEngine eng = audioEngine;
            if (eng != null) eng.play(cue);
        }
        @JavascriptInterface public void closeOverlay() { mainHandler.post(FloatingPetService.this::stopSelf); }
    }

    @Override
    public void onDestroy() {
        menuShowing = false;
        mainHandler.removeCallbacks(menuTimeout);
        if (active == this) active = null;
        mainHandler.removeCallbacksAndMessages(null);
        PetAudioEngine eng = audioEngine;
        audioEngine = null;
        if (eng != null) eng.release();
        if (sensorManager != null && shakeListener != null) sensorManager.unregisterListener(shakeListener);
        if (screenReceiver != null) {
            try { unregisterReceiver(screenReceiver); } catch (Exception ignored) {}
            screenReceiver = null;
        }
        if (container != null && windowManager != null) {
            try { windowManager.removeView(container); } catch (Exception ignored) {}
            container = null;
        }
        if (webView != null) { webView.destroy(); webView = null; }
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
