package com.ghostide.app;

import android.app.Application;
import android.content.pm.PackageInfo;
import android.os.Build;

import java.util.concurrent.atomic.AtomicBoolean;

/**
 * v3.41.0: the Application class, existing for one job -
 * installing the Java-side crash catcher before anything
 * else in the app runs (the Ghost Browser pattern,
 * Nov 17 2026).
 *
 * The handler writes the dying exception's report to
 * files/last_crash.txt through CrashLog (a bounded,
 * fully defensive write: no network, no UI, no work
 * beyond the one small file), then CHAINS to the
 * previous default handler so the OS still terminates
 * the process exactly as it would have. It never
 * swallows a crash silently and never tries to keep the
 * process alive.
 *
 * The AtomicBoolean is the recursion guard: if writing
 * the report itself somehow throws into this handler
 * again, the second entry skips the write and chains at
 * once.
 *
 * On the next launch MainActivity claims the report
 * (CrashLog.consume) and shows the crash screen before
 * the IDE loads.
 */
public class GhostApp extends Application {

    private static final AtomicBoolean HANDLING =
        new AtomicBoolean(false);

    /** :ai_local gets minimal init: its Java crashes are
     *  recoverable (AiClient death callback), and writing
     *  the shared last_crash.txt would wrongly trigger
     *  MainActivity's crash screen. Native death is
     *  signalled by linkToDeath, not this handler. */
    static boolean isAiLocalProcess() {
        try {
            java.io.BufferedReader r =
                new java.io.BufferedReader(
                    new java.io.FileReader("/proc/self/cmdline"));
            String name = r.readLine();
            r.close();
            return name != null
                && name.contains(":ai_local");
        } catch (Throwable t) {
            return false;
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        if (isAiLocalProcess()) return;
        final Thread.UncaughtExceptionHandler previous =
            Thread.getDefaultUncaughtExceptionHandler();
        final Application app = this;
        Thread.setDefaultUncaughtExceptionHandler(
            new Thread.UncaughtExceptionHandler() {
                @Override
                public void uncaughtException(Thread thread,
                        Throwable error) {
                    if (HANDLING.compareAndSet(false, true)) {
                        try {
                            String version = "?";
                            int code = 0;
                            try {
                                PackageInfo pi = app
                                    .getPackageManager()
                                    .getPackageInfo(
                                        app.getPackageName(), 0);
                                version = pi.versionName;
                                code = pi.versionCode;
                            } catch (Throwable ignored) {}
                            CrashLog.writeReport(
                                app.getFilesDir(),
                                thread == null ? null
                                    : thread.getName(),
                                error,
                                System.currentTimeMillis(),
                                version, code,
                                Build.VERSION.SDK_INT,
                                Build.VERSION.RELEASE == null
                                    ? "?" : Build.VERSION.RELEASE,
                                Build.MANUFACTURER == null
                                    ? "?" : Build.MANUFACTURER,
                                Build.MODEL == null
                                    ? "?" : Build.MODEL);
                        } catch (Throwable ignored) {
                            /* The writer is already fully
                               defensive; this outer catch is
                               the belt to its braces - nothing
                               in the crash path may throw. */
                        }
                    }
                    if (previous != null) {
                        previous.uncaughtException(thread, error);
                    }
                }
            });
    }
}
