package com.ghostide.app;

/** JVM proof suite for v3.68 battery saver: the pure
    half of the phone's battery reporting
    (BatterySaver) - the profile's shared numbers,
    the bridge state string the page parses, and the
    auto-arm rule mirrored with the web layer's
    bsAutoShouldArm under the same fixtures. The
    sticky-intent reads themselves need a device and
    are not claimed here. Run via run.sh. */
public class BsTest {
    static int ok = 0, fail = 0;
    static void check(boolean c, String label) {
        if (c) { ok++; System.out.println("  PASS " + label); }
        else { fail++; System.out.println("  FAIL " + label); }
    }

    public static void main(String[] args) {
        // ---------- the profile's numbers ----------
        check(BatterySaver.MAX_REPLY_TOKENS == 512,
            "profile: the reply cap is 512 tokens");
        check(BatterySaver.TOKEN_CEILING == 2048,
            "profile: the length-setting ceiling is 2048");
        check(BatterySaver.AUTO_THRESHOLD_PCT == 20,
            "profile: the auto-arm threshold is 20%");

        // ---------- percent validity ----------
        check(BatterySaver.validPct(0),
            "pct: 0 is a real reading");
        check(BatterySaver.validPct(100),
            "pct: 100 is a real reading");
        check(!BatterySaver.validPct(-1),
            "pct: -1 (the unread answer) is not a reading");
        check(!BatterySaver.validPct(101),
            "pct: 101 is not a reading");

        // ---------- the bridge state string ----------
        check(BatterySaver.stateJson(37, false)
                .equals("{\"pct\":37,\"charging\":false}"),
            "state: 37% discharging formats exactly");
        check(BatterySaver.stateJson(100, true)
                .equals("{\"pct\":100,\"charging\":true}"),
            "state: full + charging formats exactly");
        check(BatterySaver.stateJson(-1, false)
                .equals(""),
            "state: an unread battery answers empty");
        check(BatterySaver.stateJson(101, true)
                .equals(""),
            "state: an impossible percent answers empty");

        // ---------- the auto-arm rule ----------
        check(BatterySaver.shouldAutoArm(19, false, false),
            "arm: 19% discharging arms");
        check(!BatterySaver.shouldAutoArm(19, true, false),
            "arm: 19% CHARGING does not arm");
        check(!BatterySaver.shouldAutoArm(25, false, false),
            "arm: 25% discharging does not arm");
        check(BatterySaver.shouldAutoArm(20, false, false),
            "arm: exactly 20% discharging arms");
        check(!BatterySaver.shouldAutoArm(21, false, false),
            "arm: 21% discharging does not arm");
        check(BatterySaver.shouldAutoArm(0, false, false),
            "arm: 0% discharging arms");
        check(!BatterySaver.shouldAutoArm(19, false, true),
            "arm: suppressed (user turned it off) never arms");
        check(!BatterySaver.shouldAutoArm(-1, false, false),
            "arm: an unread battery never arms");

        System.out.println("BsTest: " + ok + " passed, "
            + fail + " failed");
        if (fail > 0) System.exit(1);
    }
}
