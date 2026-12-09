package com.ghostide.app;

/** JVM proof suite for v3.64 demo maker: the pure
    half of the recording bridge (DemoSupport) - the
    session argument rules riding SnapshotSupport's
    URL/size guards, the interval and frame bounds,
    the total PNG budget, and the frame/done JSON
    the page polls for. The WebView recording itself
    needs a device and is not claimed here. Run via
    run.sh. */
public class DmTest {
    static int ok = 0, fail = 0;
    static void check(boolean c, String label) {
        if (c) { ok++; System.out.println("  PASS " + label); }
        else { fail++; System.out.println("  FAIL " + label); }
    }

    static final String URL =
        "http://127.0.0.1:8765/preview/index.html";

    public static void main(String[] args) {
        // ---------- session validation ----------
        check(DemoSupport.validateSession(
                URL, 360, 640, 250, 30) == null,
            "session: phone viewport at 250 ms validates");
        check(DemoSupport.validateSession(
                URL, 1280, 800, 5000, 120) == null,
            "session: slowest interval + max frames validates");
        check(DemoSupport.validateSession(
                URL, 360, 640, 1000, 2) == null,
            "session: the minimum frame count validates");
        check(DemoSupport.validateSession(
                "http://example.com/", 360, 640, 1000, 30)
                != null,
            "session: a foreign URL is refused with a reason");
        check(DemoSupport.validateSession(
                "http://192.168.1.20:8765/preview/",
                360, 640, 1000, 30) != null,
            "session: a LAN address is refused");
        check(DemoSupport.validateSession(
                "https://127.0.0.1:8765/preview/",
                360, 640, 1000, 30) != null,
            "session: the https scheme is refused");
        check(DemoSupport.validateSession(
                URL, 8, 640, 1000, 30) != null,
            "session: below the minimum dimension refused");
        check(DemoSupport.validateSession(
                URL, 360, 640, 249, 30) != null,
            "session: an interval under 250 ms refused");
        check(DemoSupport.validateSession(
                URL, 360, 640, 5001, 30) != null,
            "session: an interval over 5000 ms refused");
        check(DemoSupport.validateSession(
                URL, 360, 640, 1000, 1) != null,
            "session: a single frame is not a clip");
        check(DemoSupport.validateSession(
                URL, 360, 640, 1000, 121) != null,
            "session: over the frame maximum refused");

        // ---------- the stated bounds ----------
        check(DemoSupport.MIN_INTERVAL_MS == 250
                && DemoSupport.MAX_INTERVAL_MS == 5000
                && DemoSupport.MIN_FRAMES == 2
                && DemoSupport.MAX_FRAMES == 120
                && DemoSupport.MAX_TOTAL_PNG_BYTES
                    == 7000000,
            "bounds: 250-5000 ms, 2-120 frames, 7 MB of PNG");

        // ---------- the PNG budget ----------
        check(!DemoSupport.budgetExceeded(7000000L),
            "budget: exactly 7 MB still fits");
        check(DemoSupport.budgetExceeded(7000001L),
            "budget: one byte over stops the session");
        check(!DemoSupport.budgetExceeded(0L),
            "budget: an empty session is nowhere near");

        // ---------- the wire JSON ----------
        check(DemoSupport.frameJson(3, 1250, "QUJD")
                .equals("{\"frame\":3,\"t\":1250,"
                    + "\"png\":\"QUJD\"}"),
            "frame json: index, real elapsed ms, base64 png");
        check(DemoSupport.frameJson(0, 0, "")
                .equals("{\"frame\":0,\"t\":0,"
                    + "\"png\":\"\"}"),
            "frame json: the first frame sits at t=0");
        check(DemoSupport.doneJson(30, false, null)
                .equals("{\"done\":true,\"frames\":30,"
                    + "\"partial\":false}"),
            "done json: a complete session");
        check(DemoSupport.doneJson(5, true, null)
                .equals("{\"done\":true,\"frames\":5,"
                    + "\"partial\":true}"),
            "done json: a stopped session is partial, no error");
        check(DemoSupport.doneJson(5, true, "boom")
                .equals("{\"done\":true,\"frames\":5,"
                    + "\"partial\":true,"
                    + "\"error\":\"boom\"}"),
            "done json: an early end carries its reason");
        check(DemoSupport.doneJson(0, true, "")
                .equals("{\"done\":true,\"frames\":0,"
                    + "\"partial\":true}"),
            "done json: an empty reason is omitted, not quoted");
        check(DemoSupport.doneJson(1, true,
                "say \"hi\"").contains("\\\"hi\\\""),
            "done json: quotes in a reason are escaped");

        System.out.println("DmTest: " + ok + " passed, "
            + fail + " failed");
        if (fail > 0) System.exit(1);
    }
}
