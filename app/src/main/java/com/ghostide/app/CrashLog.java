package com.ghostide.app;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * v3.41.0: the Java-side crash catcher (the Ghost Browser
 * pattern, Nov 17 2026): an uncaught Java exception is
 * written to files/last_crash.txt by GhostApp's handler,
 * and the next launch shows a crash screen with the
 * report before the IDE loads.
 *
 * This class is the pure half - report formatting, the
 * bounded file write, and the show / consume decisions -
 * with no Android imports, so the JVM suite (CrTest) can
 * pin every behaviour. GhostApp and MainActivity are the
 * thin Android shells around it.
 *
 * Privacy rule: the report is written only to the app's
 * private files dir, and it leaves the phone only when
 * the user taps Share or Copy on the crash screen and
 * chooses the destination. Nothing here transmits
 * anything; there is no network code in the crash path.
 *
 * Anti-loop rule: the crash file is CLAIMED ON DISPLAY.
 * MainActivity reads it through consume() - which
 * deletes the file as the content is loaded into the
 * crash screen - so if the crash screen itself, or the
 * IDE boot behind it, crashes again, the next launch
 * shows that NEW crash's report, never the same one
 * twice, and can never spin showing a stale report
 * forever. The in-memory copy is what Share / Copy /
 * Dismiss act on; Dismiss simply proceeds to the IDE
 * with the file already cleared.
 *
 * Honest limit: this catches Java exceptions only. A
 * native fault that kills the process without a Java
 * exception (a segfault inside a bundled .so, e.g.
 * llama.cpp) leaves no trace for a Java handler to
 * write; KNOWN_ISSUES.md says so plainly.
 */
public final class CrashLog {

    /** The crash file's name inside the files dir. */
    public static final String FILE_NAME = "last_crash.txt";

    /* A stack-overflow trace can run to tens of
       thousands of frames; the report is capped so the
       crash write stays small and fast on a dying
       process. The head (the exception and its first
       frames) is what matters and is never cut. */
    public static final int MAX_REPORT_CHARS = 65536;

    private CrashLog() {}

    public static File crashFile(File filesDir) {
        return new File(filesDir, FILE_NAME);
    }

    /** True when a crash report is waiting to be shown. */
    public static boolean hasCrash(File filesDir) {
        try {
            File f = crashFile(filesDir);
            return f.isFile() && f.length() > 0;
        } catch (Exception e) {
            return false;
        }
    }

    /**
     * The one-line "what happened": the exception's
     * class and message, e.g.
     * "java.lang.IllegalStateException: view not attached".
     * Never null, never empty.
     */
    public static String exceptionLine(Throwable t) {
        if (t == null) return "Unknown error";
        String msg = t.getMessage();
        String name = t.getClass().getName();
        if (msg == null || msg.trim().isEmpty()) return name;
        return name + ": " + msg.trim();
    }

    /**
     * The full report text: header facts (when, which
     * thread, app version, Android version, device), the
     * plain-language what-happened line, then the stack
     * trace. Capped at MAX_REPORT_CHARS with an explicit
     * truncation note when cut.
     */
    public static String formatReport(String threadName,
            Throwable t, long whenMillis, String appVersion,
            int versionCode, int sdkInt, String release,
            String manufacturer, String model) {
        StringBuilder sb = new StringBuilder();
        sb.append("GhostIDE crash report\n");
        sb.append("When: ").append(new SimpleDateFormat(
            "yyyy-MM-dd HH:mm:ss Z", Locale.US)
            .format(new Date(whenMillis))).append('\n');
        sb.append("App: GhostIDE ").append(appVersion)
          .append(" (").append(versionCode).append(")\n");
        sb.append("Android: ").append(release)
          .append(" (API ").append(sdkInt).append(")\n");
        sb.append("Device: ").append(manufacturer)
          .append(' ').append(model).append('\n');
        sb.append("Thread: ")
          .append(threadName == null ? "?" : threadName)
          .append('\n');
        sb.append("What happened: ")
          .append(exceptionLine(t)).append('\n');
        sb.append('\n');
        if (t != null) {
            StringWriter sw = new StringWriter();
            PrintWriter pw = new PrintWriter(sw);
            t.printStackTrace(pw);
            pw.flush();
            sb.append(sw.toString());
        }
        String out = sb.toString();
        if (out.length() > MAX_REPORT_CHARS) {
            out = out.substring(0, MAX_REPORT_CHARS)
                + "\n[report truncated at "
                + MAX_REPORT_CHARS + " characters]\n";
        }
        return out;
    }

    /**
     * Write the report for a dying process: a single
     * small file write, fully defensive - any failure is
     * swallowed so the writer can never recurse into the
     * handler or delay process death. Returns true when
     * the report landed.
     */
    public static boolean writeReport(File filesDir,
            String threadName, Throwable t, long whenMillis,
            String appVersion, int versionCode, int sdkInt,
            String release, String manufacturer,
            String model) {
        try {
            String text = formatReport(threadName, t,
                whenMillis, appVersion, versionCode, sdkInt,
                release, manufacturer, model);
            File f = crashFile(filesDir);
            FileOutputStream out = new FileOutputStream(f);
            try {
                out.write(text.getBytes("UTF-8"));
                out.flush();
            } finally {
                try { out.close(); } catch (Exception ignored) {}
            }
            return f.isFile() && f.length() > 0;
        } catch (Throwable ignored) {
            return false;
        }
    }

    /**
     * Claim the waiting report for display: read it and
     * delete the file (the anti-loop rule above). Returns
     * the report text, or null when there is nothing
     * worth showing - no file, an empty file, or a read
     * failure (the file is still cleared then, so a
     * corrupt report cannot loop either).
     */
    public static String consume(File filesDir) {
        try {
            File f = crashFile(filesDir);
            if (!f.isFile() || f.length() == 0) {
                if (f.exists()) f.delete();
                return null;
            }
            String text = null;
            FileInputStream in = new FileInputStream(f);
            try {
                byte[] buf = new byte[(int) Math.min(
                    f.length(), MAX_REPORT_CHARS + 4096)];
                int n = in.read(buf);
                if (n > 0) text = new String(buf, 0, n, "UTF-8");
            } finally {
                try { in.close(); } catch (Exception ignored) {}
            }
            f.delete();
            if (text == null || text.trim().isEmpty())
                return null;
            return text;
        } catch (Throwable ignored) {
            try { crashFile(filesDir).delete(); }
            catch (Throwable ignored2) {}
            return null;
        }
    }
}
