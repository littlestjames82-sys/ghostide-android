package com.ghostide.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

import java.io.File;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * v3.37.0: the home-screen widget.
 *
 * Shows the most recent project and the on-device model
 * status, and tapping it opens the app - into that
 * project when the project is a real workspace path
 * (the same shortcut intent GhostShortcuts publishes).
 *
 * Every fact comes from state the app already keeps:
 *   - Project name / path / last-opened time: the
 *     SharedPreferences GhostShortcuts maintains from
 *     the web layer's launcher reports and shortcut
 *     taps. Nothing is shown before the first report;
 *     the widget says "No project yet" instead.
 *   - Model status: Models itself - the selected
 *     variant, whether its file is fully on disk
 *     (ready), whether a partial download exists, or
 *     that nothing is downloaded. Read live at each
 *     update, never cached by the widget.
 *
 * Updates: the widget framework's periodic refresh
 * (updatePeriodMillis in res/xml/widget_ghost_info.xml,
 * 30 min - the smallest period the framework honours),
 * plus an explicit refresh from MainActivity on boot
 * and whenever the web layer reports new launcher
 * state. No background service, no new permission.
 * Framework-only (AppWidgetProvider + RemoteViews).
 */
public class GhostWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr,
            int[] appWidgetIds) {
        for (int id : appWidgetIds)
            mgr.updateAppWidget(id, buildViews(ctx));
    }

    /** Refresh every placed widget now (boot / new state). */
    public static void refreshAll(Context ctx) {
        try {
            AppWidgetManager mgr =
                AppWidgetManager.getInstance(ctx);
            int[] ids = mgr.getAppWidgetIds(new ComponentName(
                ctx, GhostWidgetProvider.class));
            if (ids.length > 0)
                mgr.updateAppWidget(ids, buildViews(ctx));
        } catch (Exception ignored) {
            /* No widget placed, or the manager is not
               ready yet: the periodic update will catch
               up. Never let the widget cost the app. */
        }
    }

    static RemoteViews buildViews(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(
            "ghostide", Context.MODE_PRIVATE);
        String name = prefs.getString(
            GhostShortcuts.KEY_WIDGET_PROJECT_NAME, "");
        String path = prefs.getString(
            GhostShortcuts.KEY_WIDGET_PROJECT_PATH, "");
        long opened = prefs.getLong(
            GhostShortcuts.KEY_WIDGET_LAST_OPENED, 0L);

        RemoteViews views = new RemoteViews(
            ctx.getPackageName(), R.layout.widget_ghost);
        if (name == null || name.isEmpty()) {
            views.setTextViewText(R.id.widget_project,
                "No project yet");
        } else if ("on-device".equals(name)) {
            views.setTextViewText(R.id.widget_project,
                "On-device workspace");
        } else {
            views.setTextViewText(R.id.widget_project, name);
        }
        if (opened > 0) {
            views.setTextViewText(R.id.widget_detail,
                "Last opened " + new SimpleDateFormat(
                    "MMM d, h:mm a", Locale.US)
                    .format(new Date(opened)));
        } else {
            views.setTextViewText(R.id.widget_detail,
                "Tap to open GhostIDE");
        }
        views.setTextViewText(R.id.widget_model, modelLine(ctx));

        Intent open = new Intent(ctx, MainActivity.class);
        if (path != null && !path.isEmpty()) {
            open.setAction(GhostShortcuts.ACTION_OPEN_WORKSPACE);
            open.putExtra(GhostShortcuts.EXTRA_WORKSPACE, path);
        } else {
            open.setAction(Intent.ACTION_MAIN);
        }
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK
            | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(ctx, 0,
            open, PendingIntent.FLAG_UPDATE_CURRENT
                | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_root, pi);
        return views;
    }

    /* The model line, from Models' own records only:
       the selected variant's label plus its honest
       on-disk state. */
    static String modelLine(Context ctx) {
        try {
            Models.Variant v = Models.selected(ctx);
            if (Models.ready(ctx, v))
                return "Model: " + v.label + " · ready";
            File part = Models.part(ctx, v);
            if (part != null && part.exists())
                return "Model: " + v.label
                    + " · still downloading";
            return "Model: " + v.label + " · not downloaded";
        } catch (Exception e) {
            return "Model: status unavailable";
        }
    }
}
