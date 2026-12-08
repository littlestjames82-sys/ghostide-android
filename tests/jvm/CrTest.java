package com.ghostide.app;

import java.io.File;
import java.nio.file.Files;

/** JVM proof suite for v3.41.0: the crash catcher's
    pure decisions in CrashLog. Proves the report format
    (header facts + what-happened line + the trace), the
    bounded write (a report lands on disk byte-for-byte
    and can be claimed back), the consume decisions
    (present report reads and clears; missing and empty
    files answer null and clear), the anti-loop rule
    (a claimed report cannot be shown twice), the size
    cap, and the defensive paths (a null throwable and
    an unwritable directory never throw). */
public class CrTest {
    static int ok = 0, fail = 0;
    static void check(boolean c, String label) {
        if (c) { ok++; System.out.println("  PASS " + label); }
        else { fail++; System.out.println("  FAIL " + label); }
    }

    static Throwable sample() {
        try {
            throw new IllegalStateException("view not attached");
        } catch (Throwable t) {
            return t;
        }
    }

    public static void main(String[] args) throws Exception {
        File dir = Files.createTempDirectory("crtest")
            .toFile();

        /* ---- the what-happened line ---- */
        check("java.lang.IllegalStateException: view not attached"
                .equals(CrashLog.exceptionLine(sample())),
            "line: class and message");
        check("java.lang.NullPointerException".equals(
                CrashLog.exceptionLine(
                    new NullPointerException())),
            "line: a messageless exception is the class alone");
        check("Unknown error".equals(
                CrashLog.exceptionLine(null)),
            "line: null throwable is the honest fallback");

        /* ---- the report format ---- */
        String report = CrashLog.formatReport("main",
            sample(), 1796889600000L, "3.41.0", 240, 36,
            "16", "Google", "Pixel 8");
        check(report.startsWith("GhostIDE crash report\n"),
            "format: report header");
        check(report.contains("App: GhostIDE 3.41.0 (240)"),
            "format: app version and code");
        check(report.contains("Android: 16 (API 36)"),
            "format: android version and API");
        check(report.contains("Device: Google Pixel 8"),
            "format: device line");
        check(report.contains("Thread: main"),
            "format: thread name");
        check(report.contains("What happened: "
                + "java.lang.IllegalStateException: "
                + "view not attached"),
            "format: what-happened line");
        check(report.contains(
                "java.lang.IllegalStateException"),
            "format: the stack trace follows");
        check(report.contains("CrTest"),
            "format: trace carries real frames");

        /* ---- the size cap ---- */
        Throwable deep = sample();
        String huge = CrashLog.formatReport("main", deep,
            0L, "3.41.0", 240, 36, "16", "G", "P");
        check(huge.length() <= CrashLog.MAX_REPORT_CHARS + 64,
            "cap: an ordinary report is under the cap");
        /* Force the cap: a throwable whose trace text is
           enormous via a giant message chain. */
        StringBuilder big = new StringBuilder();
        for (int i = 0; i < 200000; i++) big.append("x");
        Throwable loud = new RuntimeException(big.toString(),
            sample());
        String capped = CrashLog.formatReport("main", loud,
            0L, "3.41.0", 240, 36, "16", "G", "P");
        check(capped.length() <= CrashLog.MAX_REPORT_CHARS + 64
                && capped.contains("[report truncated at"),
            "cap: an oversized report is cut with a note");

        /* ---- write / has / consume round trip ---- */
        check(!CrashLog.hasCrash(dir),
            "round trip: nothing waiting at first");
        check(CrashLog.writeReport(dir, "main", sample(),
                1796889600000L, "3.41.0", 240, 36, "16",
                "Google", "Pixel 8"),
            "round trip: the write lands");
        check(CrashLog.hasCrash(dir),
            "round trip: a report is waiting");
        String claimed = CrashLog.consume(dir);
        check(claimed != null && claimed.contains(
                "What happened: java.lang."
                + "IllegalStateException"),
            "round trip: consume returns the report");
        check(!CrashLog.hasCrash(dir),
            "anti-loop: the claimed report is gone");
        check(CrashLog.consume(dir) == null,
            "anti-loop: a second consume answers null - "
            + "the same report can never show twice");

        /* ---- consume decisions on edge files ---- */
        File empty = CrashLog.crashFile(dir);
        Files.write(empty.toPath(), new byte[0]);
        check(CrashLog.consume(dir) == null && !empty.exists(),
            "consume: an empty file answers null and clears");
        Files.write(empty.toPath(),
            "   \n  ".getBytes("UTF-8"));
        check(CrashLog.consume(dir) == null && !empty.exists(),
            "consume: a whitespace-only file answers null "
            + "and clears");

        /* ---- defensive paths never throw ---- */
        check(CrashLog.writeReport(dir, "main", null, 0L,
                "3.41.0", 240, 36, "16", "G", "P"),
            "defensive: a null throwable still writes "
            + "a header report");
        check(CrashLog.consume(dir) != null,
            "defensive: that report can be claimed");
        File nowhere = new File(dir, "missing/sub");
        check(!CrashLog.writeReport(nowhere, "main",
                sample(), 0L, "3.41.0", 240, 36, "16",
                "G", "P"),
            "defensive: an unwritable dir answers false, "
            + "never throws");
        check(CrashLog.consume(nowhere) == null,
            "defensive: consuming from a missing dir "
            + "answers null");

        System.out.println("CrTest: " + ok + " passed, "
            + fail + " failed");
        if (fail > 0) System.exit(1);
    }
}
