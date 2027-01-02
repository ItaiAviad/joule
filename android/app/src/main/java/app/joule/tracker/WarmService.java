package app.joule.tracker;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.util.Log;
import android.webkit.WebView;

/**
 * "Fast start": keeps the app's process in memory, so a shortcut opens a page that is already
 * loaded. It does no work, holds no wake lock and uses no network. More -> Fast start turns it off.
 */
public class WarmService extends Service {
    private static final String CHANNEL = "warm";
    private static final String PREF = "fastStart";
    /** An engine without a page, for a start while the app's own page does not exist */
    private WebView spare;

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("joule", MODE_PRIVATE);
    }

    /** The Google Play version comes without this service */
    static boolean exists(Context context) {
        try {
            context.getPackageManager().getServiceInfo(new ComponentName(context, WarmService.class), 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    static boolean enabled(Context context) {
        return prefs(context).getBoolean(PREF, true);
    }

    static void setEnabled(Context context, boolean on) {
        prefs(context).edit().putBoolean(PREF, on).apply();
        sync(context);
    }

    /** Starts or stops the service, as the setting says. */
    static void sync(Context context) {
        if (!exists(context)) return;
        Intent intent = new Intent(context, WarmService.class);
        if (!enabled(context)) {
            context.stopService(intent);
            return;
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(intent);
            else context.startService(intent);
        } catch (Exception e) {
            Log.w("Joule", "Fast start not available", e);
        }
    }

    public static class Receiver extends BroadcastReceiver {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (enabled(context)) sync(context);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                startForeground(1, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            } else {
                startForeground(1, notification());
            }
        } catch (Exception e) {
            Log.w("Joule", "Fast start not available", e);
            stopSelf();
            return START_NOT_STICKY;
        }
        new Handler(Looper.getMainLooper()).postDelayed(this::warmEngine, 1500);
        return START_STICKY;
    }

    private void warmEngine() {
        if (spare != null) return;
        try {
            spare = new WebView(getApplicationContext());
            spare.loadUrl("about:blank");
        } catch (Exception e) {
            Log.w("Joule", "No spare engine", e);
        }
    }

    private Notification notification() {
        Notification.Builder builder;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel =
                new NotificationChannel(CHANNEL, "Fast start", NotificationManager.IMPORTANCE_MIN);
            channel.setShowBadge(false);
            getSystemService(NotificationManager.class).createNotificationChannel(channel);
            builder = new Notification.Builder(this, CHANNEL);
        } else {
            builder = new Notification.Builder(this).setPriority(Notification.PRIORITY_MIN);
        }
        return builder
            .setSmallIcon(R.drawable.ic_shortcut_add_food_fg)
            .setContentTitle("Fast start")
            .setContentIntent(PendingIntent.getActivity(
                this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE))
            .build();
    }

    @Override
    public void onDestroy() {
        if (spare != null) spare.destroy();
        spare = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
