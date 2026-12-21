package com.omnibotpet.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import org.json.JSONObject;

/** Per-device opt-in. The shared JS clock remains the sole writer of earned time. */
public final class FocusNotice extends BroadcastReceiver {
    private static final String CHANNEL = "pet_focus";
    private static final int ID = 2517;
    private static final Handler main = new Handler(Looper.getMainLooper());
    private static Runnable callback;
    private static long armed;
    private static SharedPreferences store(Context c) {
        return c.getSharedPreferences("shore_journey", Context.MODE_PRIVATE);
    }
    static boolean enabled(Context c) {
        return store(c).getBoolean("focus_alert",false) &&
            c.getSystemService(NotificationManager.class).areNotificationsEnabled();
    }
    static synchronized void configure(Context c, boolean on) {
        store(c).edit().putBoolean("focus_alert",on).apply();
        if (!on) c.getSystemService(NotificationManager.class).cancel(ID);
        sync(c);
    }
    private static long deadline(SharedPreferences prefs) {
        try {
            JSONObject j = new JSONObject(prefs.getString("data","")).optJSONObject("journey");
            if (j == null) return 0;
            JSONObject clock = j.optJSONObject("timer");
            return clock == null ? 0 : clock.optLong("end",0);
        } catch (Exception invalid) { return 0; }
    }
    private static PendingIntent alarm(Context c) {
        return PendingIntent.getBroadcast(c, ID, new Intent(c, FocusNotice.class), PendingIntent.FLAG_IMMUTABLE);
    }
    static synchronized void sync(Context host) {
        Context c = host.getApplicationContext();
        SharedPreferences prefs = store(c);
        boolean on = prefs.getBoolean("focus_alert",false);
        long previous = prefs.getLong("notice_end",0);
        if (!on && previous == 0 && armed == 0) return;
        long next = on ? deadline(prefs) : 0;
        if (next == previous && armed == next) return;
        AlarmManager alarms = c.getSystemService(AlarmManager.class);
        if (callback != null) main.removeCallbacks(callback);
        callback = null;
        armed = 0;
        if (previous > 0) {
            alarms.cancel(alarm(c));
            if (on && next == 0 && previous <= System.currentTimeMillis()) deliver(c,previous);
        }
        prefs.edit().putLong("notice_end",next).apply();
        if (next == 0) return;
        if (next <= System.currentTimeMillis()) { deliver(c,next); return; }
        armed = next;
        // Normal process timer plus an inexact OS fallback. No special alarm permission.
        callback = () -> fire(c,next);
        main.postDelayed(callback, Math.max(1,next-System.currentTimeMillis()));
        try { alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next,alarm(c)); }
        catch (RuntimeException unavailable) { /* Keep the in-process callback. */ }
    }
    private static synchronized void fire(Context c, long end) {
        SharedPreferences prefs = store(c);
        if (end <= 0 || prefs.getLong("notice_end",0) != end || deadline(prefs) != end) return;
        if (end > System.currentTimeMillis()) { armed=0; sync(c); return; }
        deliver(c,end);
    }
    private static void deliver(Context c, long end) {
        SharedPreferences prefs = store(c);
        if (prefs.getLong("notice_shown",0) == end) return;
        prefs.edit().putLong("notice_shown",end).apply();
        if (MainActivity.inForeground() || !enabled(c) || System.currentTimeMillis()-end > 3600000L) return;
        try {
            NotificationManager manager = c.getSystemService(NotificationManager.class);
            manager.createNotificationChannel(new NotificationChannel(CHANNEL,"专注完成",NotificationManager.IMPORTANCE_DEFAULT));
            Intent open = new Intent(c,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent tap = PendingIntent.getActivity(c,ID,open,PendingIntent.FLAG_IMMUTABLE);
            manager.notify(ID,new Notification.Builder(c,CHANNEL)
                .setSmallIcon(R.mipmap.ic_launcher).setAutoCancel(true).setContentIntent(tap)
                .setCategory(Notification.CATEGORY_REMINDER).setContentTitle("这段专注完成了")
                .setContentText("休息一下，看看远处吧。").build());
        } catch (RuntimeException denied) { /* Notification policy is independent of the journal. */ }
    }
    @Override public void onReceive(Context c, Intent intent) {
        fire(c,store(c).getLong("notice_end",0));
    }
}
