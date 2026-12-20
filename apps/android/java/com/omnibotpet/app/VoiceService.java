package com.omnibotpet.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.AlarmClock;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class VoiceService extends Service {
    private static final int NOTIF = 2901, CLOCK = 2902;
    private static final String CHANNEL = "omni_pet_mic", NEXT = "omni_pet_clock", STOP = "stop_voice";
    private static volatile VoiceService current;
    private static volatile String status = "语音唤醒已关闭";
    private static final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());
    private OfflineSpeech speech;
    private TextToSpeech tts;
    private boolean voiceReady, failed;
    private NotificationManager manager;

    static String status() { return status; }
    static boolean running() { return current != null; }

    static String wake(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences("voice", MODE_PRIVATE);
        String fixed = prefs.getString("wake", "");
        return fixed.isEmpty() ? VoiceCommands.forCharacter(prefs.getString("pet", "shorekeeper")) : fixed;
    }

    static void followCharacter(Context ctx, String id) {
        ctx.getSharedPreferences("voice", MODE_PRIVATE).edit().putString("pet", id).apply();
        refreshName(ctx);
    }

    static void refreshName(Context ctx) {
        VoiceService service = current;
        if (service != null && service.speech != null) {
            service.speech.name = wake(ctx);
            service.ready();
        }
    }

    private PendingIntent home() {
        Intent intent = getPackageManager().getLaunchIntentForPackage(getPackageName());
        return PendingIntent.getActivity(this, 0, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private Notification ongoing() {
        Intent stop = new Intent(this, VoiceService.class).setAction(STOP);
        PendingIntent off = PendingIntent.getService(this, 3, stop, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new Notification.Builder(this, CHANNEL).setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("语音唤醒 · 嗨，" + wake(this)).setContentText("本机麦克风使用中 · 点此返回应用")
            .setOngoing(true).setOnlyAlertOnce(true).setContentIntent(home())
            .addAction(new Notification.Action.Builder(0, "关闭监听", off).build()).build();
    }

    @Override public void onCreate() {
        super.onCreate();
        manager = getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL, "语音监听", NotificationManager.IMPORTANCE_LOW));
        manager.createNotificationChannel(new NotificationChannel(NEXT, "时钟操作", NotificationManager.IMPORTANCE_DEFAULT));
    }

    @Override public int onStartCommand(Intent intent, int flags, int id) {
        if (intent == null || STOP.equals(intent.getAction())) { stopSelf(); return START_NOT_STICKY; }
        if (current == this) return START_NOT_STICKY;
        try {
            if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                failureAndStop();
                return START_NOT_STICKY;
            }
            if (Build.VERSION.SDK_INT >= 30) startForeground(NOTIF, ongoing(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE);
            else startForeground(NOTIF, ongoing());
            current = this;
            status = "正在加载离线语音模型…";
            speech = new OfflineSpeech(this, wake(this));
            worker.execute(speech::run);
            initSpeechOutput();
        } catch (RuntimeException err) { failureAndStop(); }
        return START_NOT_STICKY;
    }

    private void initSpeechOutput() {
        try {
            tts = new TextToSpeech(this, code -> main.post(() -> {
                if (tts == null || code != TextToSpeech.SUCCESS || current != this) return;
                java.util.Set<android.speech.tts.Voice> voices = tts.getVoices();
                if (voices == null) return;
                for (android.speech.tts.Voice v : voices) {
                    if (!v.isNetworkConnectionRequired() && "zh".equals(v.getLocale().getLanguage()) &&
                        (v.getFeatures() == null || !v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) &&
                        tts.setVoice(v) == TextToSpeech.SUCCESS) {
                        voiceReady = true;
                        if (status.startsWith("等待唤醒")) ready();
                        break;
                    }
                }
            }));
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                public void onStart(String id) {}
                public void onDone(String id) { unmute(); }
                public void onError(String id) { unmute(); }
            });
        } catch (RuntimeException ignored) { voiceReady = false; }
    }

    private void unmute() {
        if (speech != null) speech.mutedUntil = SystemClock.elapsedRealtime() + 330;
    }

    private void show(String text, boolean listening) {
        status = text;
        FloatingPetService.respond(text, listening);
        MainActivity.voiceBubble(text, listening);
    }

    void ready() {
        main.post(() -> {
            if (current != this) return;
            status = "等待唤醒 · 嗨，" + speech.name + (voiceReady ? "" : " · 暂用文字回复");
            manager.notify(NOTIF, ongoing());
        });
    }

    void heard() { main.post(() -> { if (current == this) show("在听，请说…", true); }); }

    void reply(VoiceCommands.Reply answer) {
        main.post(() -> {
            if (current != this) return;
            if (answer.kind == VoiceCommands.STOP) { stopSelf(); return; }
            String text = answer.text;
            if (answer.kind == VoiceCommands.ALARM || answer.kind == VoiceCommands.TIMER) text = handoff(answer);
            show(text, false);
            if (voiceReady && tts != null) {
                speech.mutedUntil = SystemClock.elapsedRealtime() + 8500;
                if (tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "reply") != TextToSpeech.SUCCESS) unmute();
            } else unmute();
        });
    }

    private String handoff(VoiceCommands.Reply r) {
        boolean timer = r.kind == VoiceCommands.TIMER;
        Intent clock = new Intent(timer ? AlarmClock.ACTION_SET_TIMER : AlarmClock.ACTION_SET_ALARM)
            .putExtra(AlarmClock.EXTRA_MESSAGE, "桌宠 · " + wake(this))
            .putExtra(AlarmClock.EXTRA_SKIP_UI, false);
        if (timer) clock.putExtra(AlarmClock.EXTRA_LENGTH, r.seconds);
        else clock.putExtra(AlarmClock.EXTRA_HOUR, r.hour).putExtra(AlarmClock.EXTRA_MINUTES, r.minute);
        String label = r.text + (timer ? "" : " 闹钟");
        try {
            if (clock.resolveActivity(getPackageManager()) == null) return "未找到支持此操作的系统时钟。";
            if (MainActivity.openClock(clock)) return "请在时钟里核对" + label + "。";
            PendingIntent launch = PendingIntent.getActivity(this, CLOCK, clock,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            manager.notify(CLOCK, new Notification.Builder(this, NEXT).setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle("点击交给系统时钟 · " + label).setContentText("请在时钟内核对时间和日期")
                .setContentIntent(launch).setAutoCancel(true).setTimeoutAfter(120000).build());
            return "请点击通知，将" + label + "交给时钟。";
        } catch (RuntimeException e) { return "无法打开时钟，请手动设置。"; }
    }

    void failure() { main.post(() -> { if (current == this) failureAndStop(); }); }

    private void failureAndStop() {
        failed = true;
        show("语音启动失败，请检查麦克风权限、占用和剩余空间。", false);
        stopSelf();
    }

    @Override public void onDestroy() {
        if (speech != null) speech.stopped = true;
        if (current == this) current = null;
        if (tts != null) { tts.stop(); tts.shutdown(); tts = null; }
        if (!failed) status = "语音唤醒已关闭";
        main.removeCallbacksAndMessages(null);
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
