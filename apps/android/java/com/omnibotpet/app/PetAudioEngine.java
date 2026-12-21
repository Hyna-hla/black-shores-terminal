package com.omnibotpet.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.AssetFileDescriptor;
import android.database.Cursor;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.media.MediaMetadataRetriever;
import android.media.MediaPlayer;
import android.media.SoundPool;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Offline pet vocal playback engine shared by MainActivity and FloatingPetService.
 * Uses SoundPool for bundled WAV cues and short custom clips,
 * with a clean MediaPlayer fallback for longer valid custom clips (3-6s).
 */
final class PetAudioEngine {
    static final String PREFS = "pet_audio";
    private static final String KEY_ENABLED = "enabled";
    private static final String KEY_CUSTOM_FILE = "custom_file";
    private static final String KEY_CUSTOM_NAME = "custom_name";
    private static final String KEY_CUSTOM_DUR = "custom_dur_ms";
    private static final String KEY_CUSTOM_VER = "custom_ver";

    private static final long MAX_IMPORT_BYTES = 2L * 1024L * 1024L;
    private static final long MIN_DURATION_MS = 50L;
    private static final long MAX_DURATION_MS = 6000L;
    private static final long SOUNDPOOL_MAX_MS = 3000L;
    private static final long WATCHDOG_MS = 6200L;

    private static final Object STORAGE_LOCK = new Object();

    static final class ImportResult {
        final boolean ok;
        final String displayName;
        final String error;

        ImportResult(boolean ok, String displayName, String error) {
            this.ok = ok;
            this.displayName = displayName;
            this.error = error;
        }
    }

    private final Context appContext;
    private final AudioManager audioManager;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Map<String, Integer> builtinIds = new HashMap<>();
    private final Set<Integer> loadedIds = new HashSet<>();

    private SoundPool pool;
    private int customSoundId = 0;
    private String loadedCustomFile = "";
    private long loadedCustomDurMs = 0L;
    private int loadedCustomVer = -1;

    private int lastStreamId = 0;
    private long lastPlayMs = 0L;
    private MediaPlayer activePlayer;
    private Runnable playerWatchdog;
    private volatile boolean released = false;

    PetAudioEngine(Context context) {
        this.appContext = context.getApplicationContext();
        this.audioManager = (AudioManager) appContext.getSystemService(Context.AUDIO_SERVICE);
        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_GAME)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        this.pool = new SoundPool.Builder()
            .setMaxStreams(2)
            .setAudioAttributes(attrs)
            .build();
        this.pool.setOnLoadCompleteListener((soundPool, sampleId, status) -> {
            if (status == 0) {
                synchronized (loadedIds) {
                    loadedIds.add(sampleId);
                }
            }
        });
        loadBuiltin("tap", "vendor/sfx/riling_tap.wav");
        loadBuiltin("cheek", "vendor/sfx/riling_cheek.wav");
        loadBuiltin("double", "vendor/sfx/riling_double.wav");
        loadBuiltin("cuddle", "vendor/sfx/riling_cuddle.wav");
        loadBuiltin("snack", "vendor/sfx/riling_snack.wav");
        syncCustomState();
    }

    private void loadBuiltin(String cue, String assetPath) {
        if (pool == null) return;
        try (AssetFileDescriptor afd = appContext.getAssets().openFd(assetPath)) {
            int id = pool.load(afd, 1);
            if (id > 0) builtinIds.put(cue, id);
        } catch (Exception ignored) {
            // Gracefully stay silent if asset is missing in a partial test environment.
        }
    }

    private SharedPreferences prefs() {
        return appContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    boolean isEnabled() {
        return prefs().getBoolean(KEY_ENABLED, true);
    }

    void setEnabled(boolean enabled) {
        prefs().edit().putBoolean(KEY_ENABLED, enabled).apply();
        if (!enabled) stopAll();
    }

    String getCustomName() {
        synchronized (STORAGE_LOCK) {
            SharedPreferences p = prefs();
            String file = p.getString(KEY_CUSTOM_FILE, "");
            if (file == null || file.isEmpty()) return "";
            if (!new File(customDir(appContext), file).exists()) return "";
            String name = p.getString(KEY_CUSTOM_NAME, "");
            return name != null ? name : "";
        }
    }

    private static File customDir(Context ctx) {
        File dir = new File(ctx.getFilesDir(), "custom_audio");
        if (!dir.exists()) dir.mkdirs();
        return dir;
    }

    synchronized void syncCustomState() {
        if (released || pool == null) return;
        int ver;
        String fileName;
        long durMs;
        synchronized (STORAGE_LOCK) {
            SharedPreferences p = prefs();
            ver = p.getInt(KEY_CUSTOM_VER, 0);
            if (ver == loadedCustomVer) return;
            fileName = p.getString(KEY_CUSTOM_FILE, "");
            durMs = p.getLong(KEY_CUSTOM_DUR, 0L);
        }
        loadedCustomVer = ver;
        if (customSoundId != 0) {
            pool.unload(customSoundId);
            synchronized (loadedIds) {
                loadedIds.remove(customSoundId);
            }
            customSoundId = 0;
        }
        loadedCustomFile = "";
        loadedCustomDurMs = 0L;
        if (fileName == null || fileName.isEmpty()) return;
        File f = new File(customDir(appContext), fileName);
        if (!f.exists() || !f.isFile()) return;
        loadedCustomFile = fileName;
        loadedCustomDurMs = durMs;
        if (durMs > 0L && durMs <= SOUNDPOOL_MAX_MS) {
            customSoundId = pool.load(f.getAbsolutePath(), 1);
        }
    }

    private boolean isHeadphoneConnected() {
        if (audioManager == null) return false;
        AudioDeviceInfo[] outputs = audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS);
        for (AudioDeviceInfo dev : outputs) {
            int type = dev.getType();
            if (type == AudioDeviceInfo.TYPE_WIRED_HEADSET
                || type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES
                || type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP
                || type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO
                || type == AudioDeviceInfo.TYPE_USB_HEADSET
                || type == AudioDeviceInfo.TYPE_USB_DEVICE
                || type == 26 /* TYPE_BLE_HEADSET */
                || type == 27 /* TYPE_BLE_SPEAKER */) {
                return true;
            }
        }
        return false;
    }

    boolean isMutedBySystem() {
        if (isHeadphoneConnected()) return false;
        return audioManager != null && audioManager.getRingerMode() != AudioManager.RINGER_MODE_NORMAL;
    }

    synchronized void play(String cue) {
        if (released || !isEnabled() || isMutedBySystem()) return;
        String safeCue = cue == null ? "tap" : cue;
        long now = System.currentTimeMillis();
        long minGap = "double".equals(safeCue) ? 80L : 180L;
        if (now - lastPlayMs < minGap) return;
        lastPlayMs = now;
        playInternal(safeCue);
    }

    synchronized String preview(String cue) {
        if (released) return "error";
        if (isMutedBySystem()) return "silent";
        lastPlayMs = System.currentTimeMillis();
        return playInternal(cue == null ? "cuddle" : cue) ? "ok" : "error";
    }

    private boolean playInternal(String cue) {
        if (released || pool == null) return false;
        syncCustomState();
        stopActiveStream();

        if (!loadedCustomFile.isEmpty()) {
            File f = new File(customDir(appContext), loadedCustomFile);
            if (f.exists()) {
                boolean poolReady = false;
                if (customSoundId != 0 && loadedCustomDurMs <= SOUNDPOOL_MAX_MS) {
                    synchronized (loadedIds) {
                        poolReady = loadedIds.contains(customSoundId);
                    }
                }
                if (poolReady) {
                    lastStreamId = pool.play(customSoundId, 0.92f, 0.92f, 1, 0, 1.0f);
                    return lastStreamId != 0;
                }
                return playWithMediaPlayer(f);
            }
        }

        String builtinKey = builtinKeyForCue(cue);
        Integer sid = builtinIds.get(builtinKey);
        if (sid == null) sid = builtinIds.get("tap");
        if (sid == null) return false;
        boolean ready;
        synchronized (loadedIds) {
            ready = loadedIds.contains(sid);
        }
        if (!ready) return false;
        lastStreamId = pool.play(sid, 0.92f, 0.92f, 1, 0, 1.0f);
        return lastStreamId != 0;
    }

    private String builtinKeyForCue(String cue) {
        switch (cue) {
            case "cheek":
            case "dizzy":
                return "cheek";
            case "double":
                return "double";
            case "cuddle":
                return "cuddle";
            case "snack":
                return "snack";
            default:
                return "tap";
        }
    }

    private boolean playWithMediaPlayer(File file) {
        MediaPlayer mp = null;
        try {
            mp = new MediaPlayer();
            mp.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_GAME)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build());
            mp.setDataSource(file.getAbsolutePath());
            mp.setVolume(0.92f, 0.92f);
            mp.setOnCompletionListener(p -> stopMediaPlayer(p));
            mp.setOnErrorListener((p, what, extra) -> {
                stopMediaPlayer(p);
                return true;
            });
            mp.prepare();
            activePlayer = mp;
            final MediaPlayer target = mp;
            playerWatchdog = () -> stopMediaPlayer(target);
            mp.start();
            mainHandler.postDelayed(playerWatchdog, WATCHDOG_MS);
            return true;
        } catch (Exception e) {
            if (mp != null && activePlayer != mp) {
                try { mp.release(); } catch (Exception ignored) {}
            }
            stopMediaPlayer(mp);
            return false;
        }
    }

    private synchronized void stopActiveStream() {
        if (pool != null && lastStreamId != 0) {
            pool.stop(lastStreamId);
            lastStreamId = 0;
        }
        stopMediaPlayer(null);
    }

    private synchronized void stopMediaPlayer(MediaPlayer expected) {
        if (expected != null && activePlayer != expected) return;
        if (playerWatchdog != null) {
            mainHandler.removeCallbacks(playerWatchdog);
            playerWatchdog = null;
        }
        if (activePlayer != null) {
            try {
                if (activePlayer.isPlaying()) activePlayer.stop();
            } catch (Exception ignored) {}
            try {
                activePlayer.release();
            } catch (Exception ignored) {}
            activePlayer = null;
        }
    }

    synchronized void stopAll() {
        stopActiveStream();
    }

    synchronized void release() {
        released = true;
        stopActiveStream();
        if (pool != null) {
            pool.release();
            pool = null;
        }
        synchronized (loadedIds) {
            loadedIds.clear();
        }
        builtinIds.clear();
    }

    ImportResult importCustomAudio(Uri uri) {
        if (uri == null || !"content".equals(uri.getScheme())) {
            return new ImportResult(false, "", "仅支持从系统文件选择器导入音频");
        }
        String rawName = queryDisplayName(appContext, uri);
        String mime = null;
        try { mime = appContext.getContentResolver().getType(uri); } catch (Exception ignored) {}
        String ext = extractAudioExt(rawName, mime);
        File dir = customDir(appContext);
        File tmp = new File(dir, "cry_tmp_" + System.currentTimeMillis() + "." + ext);
        try (InputStream is = appContext.getContentResolver().openInputStream(uri)) {
            if (is == null) return new ImportResult(false, "", "无法读取选中的音频文件");
            long total = 0L;
            byte[] buf = new byte[16384];
            try (FileOutputStream fos = new FileOutputStream(tmp)) {
                int r;
                while ((r = is.read(buf)) != -1) {
                    total += r;
                    if (total > MAX_IMPORT_BYTES) {
                        throw new IllegalArgumentException("请选择 2 MB 以内的短音频");
                    }
                    fos.write(buf, 0, r);
                }
            }
            if (total < 64L) {
                return new ImportResult(false, "", "音频文件内容为空");
            }

            long durMs = probeAudioDuration(tmp);
            if (durMs < MIN_DURATION_MS) {
                return new ImportResult(false, "", "无法识别该纯音频格式，请选择常见 wav/ogg/mp3");
            }
            if (durMs > MAX_DURATION_MS) {
                return new ImportResult(false, "", "请选择 6 秒以内的短叫声音频");
            }

            String label = sanitizeDisplayName(rawName);
            synchronized (STORAGE_LOCK) {
                String finalName = "cry_" + System.currentTimeMillis() + "." + ext;
                File dest = new File(dir, finalName);
                if (!tmp.renameTo(dest)) {
                    return new ImportResult(false, "", "保存自定义音频失败");
                }
                File[] existing = dir.listFiles();
                if (existing != null) {
                    for (File old : existing) {
                        String n = old.getName();
                        if (!n.equals(finalName) && !n.startsWith("cry_tmp_")) old.delete();
                    }
                }
                SharedPreferences p = prefs();
                int nextVer = p.getInt(KEY_CUSTOM_VER, 0) + 1;
                p.edit()
                    .putString(KEY_CUSTOM_FILE, finalName)
                    .putString(KEY_CUSTOM_NAME, label)
                    .putLong(KEY_CUSTOM_DUR, durMs)
                    .putInt(KEY_CUSTOM_VER, nextVer)
                    .apply();
            }
            syncCustomState();
            return new ImportResult(true, label, "");
        } catch (IllegalArgumentException e) {
            return new ImportResult(false, "", e.getMessage());
        } catch (Exception e) {
            return new ImportResult(false, "", "导入失败：请选择有效的短音频文件");
        } finally {
            if (tmp.exists()) tmp.delete();
        }
    }

    void clearCustomAudio() {
        stopAll();
        synchronized (STORAGE_LOCK) {
            File[] existing = customDir(appContext).listFiles();
            if (existing != null) {
                for (File f : existing) {
                    if (!f.getName().startsWith("cry_tmp_")) f.delete();
                }
            }
            SharedPreferences p = prefs();
            int nextVer = p.getInt(KEY_CUSTOM_VER, 0) + 1;
            p.edit()
                .remove(KEY_CUSTOM_FILE)
                .remove(KEY_CUSTOM_NAME)
                .remove(KEY_CUSTOM_DUR)
                .putInt(KEY_CUSTOM_VER, nextVer)
                .apply();
        }
        syncCustomState();
    }

    private static long probeAudioDuration(File file) {
        MediaMetadataRetriever mmr = new MediaMetadataRetriever();
        try {
            mmr.setDataSource(file.getAbsolutePath());
            String hasAudio = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO);
            String hasVideo = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_VIDEO);
            String dur = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
            if (!"yes".equalsIgnoreCase(hasAudio) || hasVideo != null || dur == null) return -1L;
            return Long.parseLong(dur);
        } catch (Exception e) {
            return -1L;
        } finally {
            try {
                if (Build.VERSION.SDK_INT >= 29) mmr.close();
                else mmr.release();
            } catch (Exception ignored) {}
        }
    }

    private static String queryDisplayName(Context ctx, Uri uri) {
        try (Cursor c = ctx.getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String n = c.getString(0);
                if (n != null && !n.trim().isEmpty()) return n.trim();
            }
        } catch (Exception ignored) {}
        String seg = uri.getLastPathSegment();
        return seg != null ? seg : "custom.wav";
    }

    private static String extractAudioExt(String name, String mime) {
        if (name != null) {
            int dot = name.lastIndexOf('.');
            if (dot >= 0 && dot + 1 < name.length()) {
                String ext = name.substring(dot + 1).toLowerCase(Locale.ROOT);
                if (ext.equals("wav") || ext.equals("ogg") || ext.equals("mp3")
                    || ext.equals("m4a") || ext.equals("mp4") || ext.equals("aac")) {
                    return ext;
                }
            }
        }
        if (mime != null) {
            String m = mime.toLowerCase(Locale.ROOT);
            if (m.contains("mpeg") || m.contains("mp3")) return "mp3";
            if (m.contains("ogg")) return "ogg";
            if (m.contains("mp4") || m.contains("m4a")) return "m4a";
            if (m.contains("aac")) return "aac";
        }
        return "wav";
    }

    private static String sanitizeDisplayName(String raw) {
        if (raw == null || raw.trim().isEmpty()) return "自定义音频";
        String base = raw.trim();
        int slash = Math.max(base.lastIndexOf('/'), base.lastIndexOf(':'));
        if (slash >= 0 && slash + 1 < base.length()) base = base.substring(slash + 1);
        if (base.length() > 28) base = base.substring(0, 28) + "…";
        return base;
    }
}
