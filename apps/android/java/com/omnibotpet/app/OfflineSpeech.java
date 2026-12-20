package com.omnibotpet.app;

import android.content.Context;
import android.content.res.AssetManager;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.SystemClock;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Calendar;
import org.json.JSONObject;

final class OfflineSpeech {
    private static native long open(String path);
    private static native void close(long handle);
    private static native int accept(long handle, short[] data, int count);
    private static native String result(long handle, boolean partial);
    private static native void reset(long handle);

    private static void unpack(AssetManager assets, String source, File target) throws IOException {
        String[] children = assets.list(source);
        if (children != null && children.length > 0) {
            if (!target.isDirectory() && !target.mkdirs()) throw new IOException();
            for (String child : children) unpack(assets, source + "/" + child, new File(target, child));
        } else {
            try (InputStream input = assets.open(source); FileOutputStream out = new FileOutputStream(target)) {
                byte[] buf = new byte[65536];
                int n;
                while ((n = input.read(buf)) != -1) out.write(buf, 0, n);
            }
        }
    }

    private static synchronized File prepare(Context ctx) throws IOException {
        File root = new File(ctx.getNoBackupFilesDir(), "vosk-cn-022");
        File done = new File(root, ".installed");
        if (!done.exists()) {
            unpack(ctx.getAssets(), "voice", root);
            if (!done.createNewFile()) throw new IOException();
        }
        return root;
    }

    private static final int RATE = 16000;
    volatile boolean stopped;
    volatile long mutedUntil;
    volatile String name;
    private final VoiceService owner;

    OfflineSpeech(VoiceService owner, String name) {
        this.owner = owner;
        this.name = name;
    }

    void run() {
        long recognizer = 0;
        AudioRecord mic = null;
        try {
            System.loadLibrary("vosk");
            System.loadLibrary("omnivoice");
            File root = prepare(owner);
            if (stopped) return;
            recognizer = open(root.getAbsolutePath());
            if (recognizer == 0) throw new IOException();
            if (stopped) return;
            int min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
            if (min <= 0) throw new IOException();
            mic = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT, Math.max(min, RATE * 2));
            if (mic.getState() != AudioRecord.STATE_INITIALIZED) throw new IOException();
            mic.startRecording();
            if (mic.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING) throw new IOException();
            owner.ready();
            String activeName = name;
            VoiceCommands dialog = new VoiceCommands(activeName);
            short[] samples = new short[1600];
            long checked = 0, lastVoice = 0, idleAt = 0;
            boolean wasMuted = false, noticed = false;
            short[][] pre = new short[3][samples.length];
            int head = 0, buffered = 0;
            while (!stopped) {
                int n = mic.read(samples, 0, samples.length, AudioRecord.READ_BLOCKING);
                if (n <= 0) throw new IOException();
                if (stopped) break;
                long now = SystemClock.elapsedRealtime();
                if (!activeName.equals(name)) {
                    activeName = name;
                    dialog.setName(activeName);
                    reset(recognizer);
                    buffered = 0;
                    noticed = false;
                    idleAt = 0;
                }
                if (now < mutedUntil) {
                    if (!wasMuted) reset(recognizer);
                    wasMuted = true;
                    buffered = 0;
                    continue;
                }
                wasMuted = false;
                if (idleAt != 0 && now > idleAt) {
                    idleAt = 0;
                    noticed = false;
                    owner.ready();
                }
                long sum = 0;
                for (int i = 0; i < n; i++) sum += Math.abs((int) samples[i]);
                if (sum > n * 75L) lastVoice = now;
                if (now - lastVoice > 1800 && !dialog.awake(now)) {
                    System.arraycopy(samples, 0, pre[head], 0, n);
                    head = (head + 1) % 3;
                    buffered = Math.min(3, buffered + 1);
                    continue;
                }
                while (buffered > 0) {
                    short[] before = pre[(head + 3 - buffered--) % 3];
                    accept(recognizer, before, before.length);
                }
                int status = accept(recognizer, samples, n);
                if (status < 0) throw new IOException();
                if (status == 0) {
                    if (!noticed && now - checked >= 250) {
                        checked = now;
                        String fragment = new JSONObject(result(recognizer, true)).optString("partial");
                        if (dialog.partialWake(fragment, now)) {
                            noticed = true;
                            idleAt = now + 6000;
                            owner.heard();
                        }
                    }
                    continue;
                }
                noticed = false;
                String s = new JSONObject(result(recognizer, false)).optString("text");
                VoiceCommands.Reply reply = dialog.accept(s, now, Calendar.getInstance());
                if (reply != null) {
                    idleAt = now + 13000;
                    mutedUntil = now + 1400;
                    owner.reply(reply);
                }
            }
        } catch (Exception | LinkageError error) {
            if (!stopped) owner.failure();
        } finally {
            if (mic != null) {
                try { mic.stop(); } catch (Exception ignored) {}
                mic.release();
            }
            if (recognizer != 0) close(recognizer);
        }
    }
}
