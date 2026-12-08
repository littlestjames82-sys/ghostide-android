package com.ghostide.app;

/** JVM proof suite for v3.60 visual regression
    snapshots: the pure half of the capture bridge
    (SnapshotSupport) - the loopback-only URL guard,
    the size/settle/scale rules, the PNG cap and the
    result JSON - plus the preview's snapshot-path
    refusal decision (PreviewSupport.isSnapshotPath),
    mirrored in server.py. The WebView render itself
    needs a device and is not claimed here. Run via
    run.sh. */
public class SnTest {
    static int ok = 0, fail = 0;
    static void check(boolean c, String label) {
        if (c) { ok++; System.out.println("  PASS " + label); }
        else { fail++; System.out.println("  FAIL " + label); }
    }

    public static void main(String[] args) {
        // ---------- the URL guard ----------
        check(SnapshotSupport.urlAllowed(
                "http://127.0.0.1:8765/preview/index.html"),
            "url: loopback preview URL allowed");
        check(SnapshotSupport.urlAllowed(
                "http://localhost:8765/preview/"),
            "url: localhost preview URL allowed");
        check(!SnapshotSupport.urlAllowed(
                "http://192.168.1.20:8765/preview/"),
            "url: LAN address refused");
        check(!SnapshotSupport.urlAllowed(
                "https://127.0.0.1:8765/preview/"),
            "url: https scheme refused");
        check(!SnapshotSupport.urlAllowed(
                "http://127.0.0.1.evil.example/preview/"),
            "url: lookalike host refused");
        check(!SnapshotSupport.urlAllowed(null),
            "url: null refused");
        check(!SnapshotSupport.urlAllowed(""),
            "url: empty refused");

        // ---------- argument validation ----------
        check(SnapshotSupport.validateArgs(
                "http://127.0.0.1:8765/preview/", 360, 640)
                == null,
            "args: a phone viewport validates");
        check(SnapshotSupport.validateArgs(
                "http://127.0.0.1:8765/preview/", 1280, 800)
                == null,
            "args: a desktop viewport validates");
        check(SnapshotSupport.validateArgs(
                "http://example.com/", 360, 640) != null,
            "args: a foreign URL is refused with a reason");
        check(SnapshotSupport.validateArgs(
                "http://127.0.0.1:8765/preview/", 8, 640)
                != null,
            "args: below the minimum dimension refused");
        check(SnapshotSupport.validateArgs(
                "http://127.0.0.1:8765/preview/", 5000, 640)
                != null,
            "args: above the maximum dimension refused");
        check(SnapshotSupport.validateArgs(
                "http://127.0.0.1:8765/preview/", 4096, 4096)
                != null,
            "args: an over-area capture refused");

        // ---------- settle clamp ----------
        check(SnapshotSupport.clampSettle(-50) == 0,
            "settle: negative clamps to 0");
        check(SnapshotSupport.clampSettle(500) == 500,
            "settle: an in-range value passes through");
        check(SnapshotSupport.clampSettle(999999)
                == SnapshotSupport.MAX_SETTLE_MS,
            "settle: a huge value clamps to the cap");

        // ---------- scale math ----------
        check(SnapshotSupport.scalePercent(1.0f) == 100,
            "scale: density 1.0 -> 100%");
        check(SnapshotSupport.scalePercent(2.0f) == 50,
            "scale: density 2.0 -> 50%");
        check(SnapshotSupport.scalePercent(3.0f) == 33,
            "scale: density 3.0 -> 33%");
        check(SnapshotSupport.scalePercent(0f) == 100,
            "scale: an unknown density falls back to 100%");
        check(SnapshotSupport.scalePercent(2.625f) == 38,
            "scale: density 2.625 -> 38%");

        // ---------- PNG cap ----------
        check(SnapshotSupport.pngSizeOk(1024),
            "png: a small capture passes");
        check(SnapshotSupport.pngSizeOk(
                SnapshotSupport.MAX_PNG_BYTES),
            "png: exactly at the cap passes");
        check(!SnapshotSupport.pngSizeOk(
                SnapshotSupport.MAX_PNG_BYTES + 1),
            "png: one byte over the cap refuses");
        check(!SnapshotSupport.pngSizeOk(0),
            "png: an empty capture refuses");

        // ---------- result JSON ----------
        check(SnapshotSupport.resultOk("QUJD").equals(
                "{\"ok\":true,\"png\":\"QUJD\"}"),
            "result: the ok shape is exact");
        check(SnapshotSupport.resultError("no \"net\"")
                .equals("{\"ok\":false,\"error\":"
                    + "\"no \\\"net\\\"\"}"),
            "result: the error shape escapes quotes");
        check(SnapshotSupport.resultError(null).equals(
                "{\"ok\":false,\"error\":"
                    + "\"capture failed\"}"),
            "result: a null error gets the plain fallback");

        // ---------- the preview refusal ----------
        check(PreviewSupport.isSnapshotPath(
                "ghostide-snapshots"),
            "refusal: the folder itself");
        check(PreviewSupport.isSnapshotPath(
                "ghostide-snapshots/manifest.json"),
            "refusal: a file inside the folder");
        check(PreviewSupport.isSnapshotPath(
                "ghostide-snapshots\\index__360x640.png"),
            "refusal: backslash separators count too");
        check(!PreviewSupport.isSnapshotPath(
                "ghostide-snapshots-old/index.html"),
            "refusal: a lookalike prefix is served");
        check(!PreviewSupport.isSnapshotPath(
                "pages/ghostide-snapshots/x.png"),
            "refusal: a nested namesake is served");
        check(!PreviewSupport.isSnapshotPath("index.html"),
            "refusal: an ordinary page is served");
        check(!PreviewSupport.isSnapshotPath(null),
            "refusal: null is served (other gates refuse it)");

        System.out.println("SnTest: " + ok + " passed, "
            + fail + " failed");
        if (fail > 0) System.exit(1);
    }
}
