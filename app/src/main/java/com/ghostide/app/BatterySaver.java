package com.ghostide.app;

/**
 * Battery-saver generation profile (v3.68.0): the
 * pure half of the phone's battery reporting for the
 * web layer's saver rules.
 *
 * The profile itself lives in the web layer (the
 * @@BATTERYSAVER@@ block), because every generation
 * request is built there, on the phone and the
 * desktop alike. What the shell owns is the battery
 * READ: MainActivity's sticky-intent reads (the same
 * ones the M6 phone guard's warnings use). This
 * class holds the shared numbers and the state
 * string the GhostNative bridge hands to the page,
 * so the JVM suite can pin the exact shape the page
 * parses - and the auto-arm rule is stated here as
 * the mirror of the web layer's bsAutoShouldArm,
 * driven by the same fixtures in both suites.
 *
 * The numbers are the profile: the reply cap and
 * the auto-arm threshold change only by code change,
 * never by a hidden setting.
 */
public final class BatterySaver {

    /** Reply token cap while the saver is on. */
    public static final int MAX_REPLY_TOKENS = 512;

    /** The most any length setting can ask for
        today (the ceiling the cap bites into). */
    public static final int TOKEN_CEILING = 2048;

    /** Auto-arm at or below this battery percent,
        while not charging. */
    public static final int AUTO_THRESHOLD_PCT = 20;

    private BatterySaver() {}

    /** A percent the shell actually read: the sticky
        intent answers -1 for level/scale failures,
        and a percent outside 0..100 is not a reading
        the saver may act on. */
    public static boolean validPct(int pct) {
        return pct >= 0 && pct <= 100;
    }

    /**
     * The bridge's state string: a small JSON object
     * the page parses, or "" when the percent could
     * not be read (the page treats "" as no signal -
     * auto-arm never fires on an unread battery).
     */
    public static String stateJson(int pct,
            boolean charging) {
        if (!validPct(pct)) return "";
        return "{\"pct\":" + pct
            + ",\"charging\":" + charging + "}";
    }

    /**
     * The auto-arm rule, mirrored in the web layer's
     * bsAutoShouldArm and driven by the same fixtures
     * in both suites: arm only at or under the
     * threshold, only while not charging, and never
     * after the user turned the saver off by hand
     * (suppressed) until the battery recovers.
     */
    public static boolean shouldAutoArm(int pct,
            boolean charging, boolean suppressed) {
        return validPct(pct)
            && pct <= AUTO_THRESHOLD_PCT
            && !charging && !suppressed;
    }
}
