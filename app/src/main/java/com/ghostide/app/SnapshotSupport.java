package com.ghostide.app;

/**
 * v3.60.0: visual regression snapshots - the pure half
 * of the phone capture bridge.
 *
 * Capture on the phone renders the previewed page in a
 * hidden WebView (a real Chromium render, driven from
 * MainActivity's NativeBridge) and draws it to a PNG.
 * Everything decidable without a WebView lives here so
 * SnTest can pin it on a plain JVM: the argument rules,
 * the loopback-only URL guard (the bridge must never
 * become a load-any-URL oracle), the settle clamp, the
 * capture scale math, the PNG size cap and the result
 * JSON the page polls for.
 *
 * Scale rule: the capture view is measured at exactly
 * the requested pixel size, and the initial scale is
 * set to 100/density percent so one CSS pixel lands on
 * (approximately) one image pixel - the rounding of
 * the percent is the only approximation, and it is the
 * same on every capture from the same device, which is
 * what a regression baseline needs.
 */
final class SnapshotSupport {

    private SnapshotSupport() {}

    static final int MIN_DIM = 16;
    static final int MAX_DIM = 4096;
    /** 3840 x 2160 - a hard ceiling on capture area. */
    static final long MAX_AREA = 8294400L;
    static final int MAX_SETTLE_MS = 10000;
    static final int LOAD_TIMEOUT_MS = 20000;
    /** A PNG larger than this is refused, not shipped
     * back through the bridge as base64. */
    static final int MAX_PNG_BYTES = 3 * 1024 * 1024;

    /** The capture WebView may only ever load the
     * on-device preview server: loopback HTTP, nothing
     * else. */
    static boolean urlAllowed(String url) {
        if (url == null) return false;
        return url.startsWith("http://127.0.0.1/")
            || url.startsWith("http://127.0.0.1:")
            || url.startsWith("http://localhost/")
            || url.startsWith("http://localhost:");
    }

    /** Null when the request is well-formed, else the
     * honest reason. */
    static String validateArgs(String url, int w,
                               int h) {
        if (!urlAllowed(url))
            return "capture URL must be the on-device "
                + "preview (loopback)";
        if (w < MIN_DIM || w > MAX_DIM
                || h < MIN_DIM || h > MAX_DIM)
            return "capture size out of range ("
                + MIN_DIM + " to " + MAX_DIM + " px)";
        if ((long) w * (long) h > MAX_AREA)
            return "capture area too large";
        return null;
    }

    static int clampSettle(int ms) {
        if (ms < 0) return 0;
        if (ms > MAX_SETTLE_MS) return MAX_SETTLE_MS;
        return ms;
    }

    /** Initial-scale percent making one CSS pixel land
     * on about one image pixel at the given density. */
    static int scalePercent(float density) {
        if (density <= 0) return 100;
        int p = Math.round(100f / density);
        return p < 1 ? 1 : p;
    }

    static boolean pngSizeOk(int n) {
        return n > 0 && n <= MAX_PNG_BYTES;
    }

    /** The result JSON the page polls for. */
    static String resultOk(String pngB64) {
        return "{\"ok\":true,\"png\":"
            + Json.quote(pngB64) + "}";
    }

    static String resultError(String message) {
        return "{\"ok\":false,\"error\":"
            + Json.quote(message == null
                ? "capture failed" : message) + "}";
    }
}
