package com.ghostide.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.drawable.Icon;
import android.os.Build;

import java.util.ArrayList;
import java.util.List;

/**
 * v3.37.0: home-screen app shortcuts + the widget's
 * project state.
 *
 * The web layer owns the recent-workspaces list (its
 * localStorage "ghostide-recent-workspaces"); it pushes
 * the list plus the current workspace to the shell
 * through GhostNative.updateLauncherState, and this
 * class turns that into:
 *
 *   - DYNAMIC launcher shortcuts (long-press the icon):
 *     up to MAX_DYNAMIC most recent projects, each an
 *     explicit intent back into MainActivity carrying
 *     the workspace path. The static "New file" shortcut
 *     lives in res/xml/shortcuts.xml beside them.
 *   - The widget state SharedPreferences below: the
 *     project the widget names, its path (the widget's
 *     tap target) and when it was last reported open.
 *     GhostWidgetProvider reads exactly these keys, so
 *     the widget never invents state of its own.
 *
 * No permission is involved: app shortcuts and widgets
 * need none. Framework-only, like the rest of the shell.
 * Dynamic shortcuts exist on API 25+; on API 24 the
 * publish call is a no-op and the static shortcut (which
 * is also 25+ by platform design) simply never appears.
 */
public final class GhostShortcuts {

    public static final String ACTION_OPEN_WORKSPACE =
        "com.ghostide.app.action.OPEN_WORKSPACE";
    public static final String ACTION_NEW_FILE =
        "com.ghostide.app.action.NEW_FILE";
    public static final String EXTRA_WORKSPACE =
        "ghostide.shortcut.workspace";

    public static final int MAX_DYNAMIC = 4;

    private static final String PREFS = "ghostide";
    public static final String KEY_WIDGET_PROJECT_NAME =
        "widgetProjectName";
    public static final String KEY_WIDGET_PROJECT_PATH =
        "widgetProjectPath";
    public static final String KEY_WIDGET_LAST_OPENED =
        "widgetLastOpened";

    private GhostShortcuts() {}

    /** Last path segment, for labels: "/home/u/proj" -> "proj". */
    public static String baseName(String path) {
        if (path == null) return "";
        String p = path.trim();
        while (p.endsWith("/") && p.length() > 1)
            p = p.substring(0, p.length() - 1);
        int slash = p.lastIndexOf('/');
        String name = slash >= 0 ? p.substring(slash + 1) : p;
        return name.isEmpty() ? p : name;
    }

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS,
            Context.MODE_PRIVATE);
    }

    /**
     * Record that a workspace was just opened (shortcut
     * tap): it becomes the widget's project, stamped now.
     */
    public static void noteOpened(Context ctx, String path) {
        if (path == null || path.isEmpty()) return;
        prefs(ctx).edit()
            .putString(KEY_WIDGET_PROJECT_NAME, baseName(path))
            .putString(KEY_WIDGET_PROJECT_PATH, path)
            .putLong(KEY_WIDGET_LAST_OPENED,
                System.currentTimeMillis())
            .apply();
    }

    /**
     * The web layer's launcher report: the recent
     * workspaces (most recent first) and the workspace
     * open right now. Publishes the dynamic shortcuts
     * and refreshes the widget state.
     *
     * Widget project choice, honestly: the current
     * workspace when it is a real path; the phone's own
     * fixed workspace is reported as the literal
     * "on-device" by IdeServer, and is shown as such
     * rather than dressed up as a project. With no real
     * current path, the most recent project stands in.
     * The last-opened stamp moves on every report: the
     * app reporting its state IS the app being open.
     */
    public static void publish(Context ctx,
            List<String> recents, String current) {
        String cur = current == null ? "" : current.trim();
        boolean curIsPath = !cur.isEmpty()
            && !"on-device".equals(cur);
        String projectPath = "";
        String projectName = "";
        if (curIsPath) {
            projectPath = cur;
            projectName = baseName(cur);
        } else if (recents != null && !recents.isEmpty()) {
            projectPath = recents.get(0);
            projectName = baseName(projectPath);
        } else if (!cur.isEmpty()) {
            projectName = cur;   // "on-device", shown as-is
        }
        prefs(ctx).edit()
            .putString(KEY_WIDGET_PROJECT_NAME, projectName)
            .putString(KEY_WIDGET_PROJECT_PATH, projectPath)
            .putLong(KEY_WIDGET_LAST_OPENED,
                System.currentTimeMillis())
            .apply();
        publishDynamic(ctx, recents);
    }

    private static void publishDynamic(Context ctx,
            List<String> recents) {
        if (Build.VERSION.SDK_INT < 25) return;
        try {
            ShortcutManager sm = (ShortcutManager)
                ctx.getSystemService(Context.SHORTCUT_SERVICE);
            if (sm == null) return;
            List<ShortcutInfo> out = new ArrayList<>();
            if (recents != null) {
                int n = Math.min(recents.size(), MAX_DYNAMIC);
                for (int i = 0; i < n; i++) {
                    String path = recents.get(i);
                    if (path == null || path.isEmpty())
                        continue;
                    String name = baseName(path);
                    Intent intent = new Intent(ctx,
                        MainActivity.class);
                    intent.setAction(ACTION_OPEN_WORKSPACE);
                    intent.putExtra(EXTRA_WORKSPACE, path);
                    // A shortcut intent must carry an
                    // action; the flags keep the launch
                    // a fresh task entry like the
                    // launcher's own.
                    intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                        | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                    ShortcutInfo info =
                        new ShortcutInfo.Builder(ctx, "ws" + i)
                        .setShortLabel(shortLabel(name))
                        .setLongLabel("Open " + name)
                        .setIcon(Icon.createWithResource(ctx,
                            R.mipmap.ic_launcher))
                        .setIntent(intent)
                        .build();
                    out.add(info);
                }
            }
            // setDynamicShortcuts replaces the whole
            // dynamic set, so a project that fell off the
            // recents (or was pruned as stale by the web
            // layer) loses its shortcut on the next report.
            sm.setDynamicShortcuts(out);
        } catch (Exception ignored) {
            /* Shortcuts are a convenience; a launcher
               that refuses them must never cost the app
               its boot. The widget state above is already
               saved either way. */
        }
    }

    /* ShortcutInfo short labels are expected to stay
       near 25 chars; longer project names are cut with
       an ellipsis rather than left to the launcher. */
    private static String shortLabel(String name) {
        if (name.length() <= 25) return name;
        return name.substring(0, 24) + "…";
    }
}
