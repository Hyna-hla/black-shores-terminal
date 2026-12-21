package com.omnibotpet.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.util.WeakHashMap;

/** Both local WebViews see a single revision. Never overwrite a concurrent harvest or timer. */
final class JourneyStore {
    private static final Object lock = new Object();
    private static final WeakHashMap<WebView,Boolean> listeners = new WeakHashMap<>();
    private final SharedPreferences prefs;
    private final WebView source;
    private final boolean main;

    JourneyStore(Context context, WebView view, boolean isMain) {
        prefs = context.getSharedPreferences("shore_journey", Context.MODE_PRIVATE);
        source = view;
        main = isMain;
        synchronized(lock) { listeners.put(view,true); }
    }
    @JavascriptInterface public String read() {
        synchronized(lock) { return prefs.getString("data", ""); }
    }
    @JavascriptInterface public String previous() {
        synchronized(lock) { return main ? prefs.getString("undo","") : ""; }
    }
    @JavascriptInterface public boolean hasPrevious() { return main && prefs.contains("undo"); }
    @JavascriptInterface public boolean save(String expected, String value, String backup) {
        synchronized(lock) {
            if (value == null || value.isEmpty() || !read().equals(expected)) return false;
            if (!main && (expected.isEmpty() || !backup.isEmpty())) return false;
            SharedPreferences.Editor edit = prefs.edit().putString("data",value);
            if (!backup.isEmpty()) edit.putString("undo",backup);
            edit.apply();
            FocusNotice.sync(source.getContext());
            for (WebView other : listeners.keySet()) {
                if (other != source && other != null) other.post(() -> {
                    if (other.isAttachedToWindow()) other.evaluateJavascript("window.shoreChanged?.()",null);
                });
            }
            return true;
        }
    }
}
