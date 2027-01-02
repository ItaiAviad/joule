package app.joule.tracker;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.widget.RemoteViews;
import java.text.NumberFormat;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The home screen widget: calories and macros of today, and the three shortcuts. The page sends the
 * numbers (`src/store/widget.ts`). It draws only when they change and at midnight.
 */
public class DayWidget extends AppWidgetProvider {
    private static final String PREF = "widget";
    private static final String NEW_DAY = "app.joule.tracker.NEW_DAY";
    private static final int[] MACRO_TEXT = { R.id.widget_protein, R.id.widget_carbs, R.id.widget_fat };
    private static final int[] MACRO_BAR = { R.id.widget_protein_bar, R.id.widget_carbs_bar, R.id.widget_fat_bar };

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("joule", Context.MODE_PRIVATE);
    }

    static void save(Context context, String data) {
        prefs(context).edit().putString(PREF, data).apply();
        drawAll(context);
    }

    private static void drawAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null) return;
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, DayWidget.class));
        for (int id : ids) manager.updateAppWidget(id, draw(context, manager.getAppWidgetOptions(id)));
        if (ids.length > 0) drawAtMidnight(context);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent.getAction();
        if (NEW_DAY.equals(action) || Intent.ACTION_TIME_CHANGED.equals(action) || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
            drawAll(context);
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        drawAll(context);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        manager.updateAppWidget(id, draw(context, options));
    }

    @Override
    public void onDisabled(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms != null) alarms.cancel(midnightIntent(context));
    }

    private static PendingIntent midnightIntent(Context context) {
        Intent intent = new Intent(context, DayWidget.class).setAction(NEW_DAY);
        return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** It does not wake the phone: when the screen goes on later, the alarm comes first. */
    private static void drawAtMidnight(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        Calendar midnight = Calendar.getInstance();
        midnight.add(Calendar.DATE, 1);
        midnight.set(Calendar.HOUR_OF_DAY, 0);
        midnight.set(Calendar.MINUTE, 0);
        midnight.set(Calendar.SECOND, 1);
        alarms.setWindow(AlarmManager.RTC, midnight.getTimeInMillis(), 10 * 60_000L, midnightIntent(context));
    }

    static RemoteViews draw(Context context, Bundle options) {
        // Portrait: the smallest width and the largest height
        int width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
        int height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        boolean card = height == 0 || height >= 126;
        // In one row the buttons stand beside the numbers, so those need more room
        boolean wide = width == 0 || width >= (card ? 230 : 320);
        boolean macros = wide && (height == 0 || height >= 166);

        RemoteViews views = new RemoteViews(context.getPackageName(), card ? R.layout.widget_card : R.layout.widget_row);
        fill(context, views, wide || width >= 280);
        views.setViewVisibility(R.id.widget_eaten, card && wide ? View.VISIBLE : View.GONE);
        if (card) views.setViewVisibility(R.id.widget_macros, macros ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.widget_barcode, card || wide || width >= 250 ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.widget_weigh_in, wide ? View.VISIBLE : View.GONE);
        Intent open = new Intent(context, MainActivity.class)
            .setAction(Intent.ACTION_MAIN)
            .addCategory(Intent.CATEGORY_LAUNCHER)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        views.setOnClickPendingIntent(android.R.id.background, activity(context, open));
        views.setOnClickPendingIntent(R.id.widget_add_food, shortcut(context, "add-food"));
        views.setOnClickPendingIntent(R.id.widget_barcode, shortcut(context, "barcode"));
        views.setOnClickPendingIntent(R.id.widget_weigh_in, shortcut(context, "weigh-in"));
        return views;
    }

    private static void fill(Context context, RemoteViews views, boolean longUnit) {
        int[] target = new int[4];
        int[] eaten = new int[4];
        String saved = prefs(context).getString(PREF, null);
        try {
            if (saved != null) {
                JSONObject data = new JSONObject(saved);
                read(data.getJSONArray("target"), target);
                String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
                JSONArray day = data.getJSONObject("days").optJSONArray(today);
                if (day != null) read(day, eaten);
            }
        } catch (JSONException e) {
            Log.w("Joule", "widget data not valid", e);
        }
        int left = target[0] - eaten[0];
        views.setTextViewText(R.id.widget_left, saved == null ? "–" : number(Math.abs(left)));
        views.setTextViewText(R.id.widget_left_unit, context.getString(left < 0 ? R.string.widget_over : R.string.widget_left, longUnit ? "kcal " : ""));
        views.setTextViewText(R.id.widget_eaten, saved == null ? "" : number(eaten[0]) + " / " + number(target[0]));
        views.setProgressBar(R.id.widget_bar, 1000, part(eaten[0], target[0]), false);
        // The layout with one row has no macros; there these calls do nothing
        for (int i = 0; i < 3; i++) {
            views.setTextViewText(MACRO_TEXT[i], number(eaten[i + 1]) + " / " + number(target[i + 1]));
            views.setProgressBar(MACRO_BAR[i], 1000, part(eaten[i + 1], target[i + 1]), false);
        }
    }

    private static void read(JSONArray from, int[] to) throws JSONException {
        for (int i = 0; i < to.length; i++) to[i] = from.getInt(i);
    }

    private static int part(int value, int target) {
        return target > 0 ? Math.min(1000, Math.round(value * 1000f / target)) : 0;
    }

    private static String number(int value) {
        return NumberFormat.getIntegerInstance(Locale.US).format(value);
    }

    private static PendingIntent shortcut(Context context, String name) {
        return activity(context, new Intent(context, ShortcutActivity.class)
            .setAction(Intent.ACTION_VIEW)
            .setData(Uri.parse("joule://shortcut/" + name))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }

    private static PendingIntent activity(Context context, Intent intent) {
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}
