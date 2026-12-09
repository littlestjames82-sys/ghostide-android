package com.ghostide.app;

/**
 * v3.64.0: demo maker - the pure half of the phone
 * recording bridge.
 *
 * A demo session keeps ONE hidden WebView of the
 * on-device preview alive (the v3.60 snapshot
 * capture builds a fresh WebView per shot and
 * reloads the page, so a sequence of snapshots
 * would show the same post-load moment over and
 * over; a recording has to hold the page while it
 * evolves) and draws it to a PNG frame at a fixed
 * interval. The discipline is the snapshot bridge's:
 * a ticket up front, results pulled one at a time,
 * SnapshotSupport's URL/size/settle rules, a view
 * that is never attached to the window. Everything
 * decidable without a WebView lives here so DmTest
 * can pin it on a plain JVM: the session argument
 * rules, the interval/frame bounds, the total PNG
 * budget, and the frame/done JSON the page polls
 * for.
 *
 * The frame rate is a ceiling, not a promise: each
 * frame is a full draw + PNG encode on the UI
 * thread, so a large viewport can land frames late.
 * Every frame carries its REAL elapsed time and
 * the web layer builds the GIF delays from those
 * times - the clip never claims a rate it did not
 * achieve.
 */
final class DemoSupport {

    private DemoSupport() {}

    /** Fastest draw interval the session offers. */
    static final int MIN_INTERVAL_MS = 250;
    /** Slowest draw interval the session offers. */
    static final int MAX_INTERVAL_MS = 5000;
    static final int MIN_FRAMES = 2;
    static final int MAX_FRAMES = 120;
    /** Frames stop accumulating past this many PNG
     * bytes in total, so the frames ZIP the web
     * layer writes stays under the binary file
     * route's 8 MB cap with room for its README. */
    static final int MAX_TOTAL_PNG_BYTES = 7000000;

    /** Null when the session request is well-formed,
     * else the honest reason. URL/size/settle rules
     * are SnapshotSupport's, shared with v3.60. */
    static String validateSession(String url, int w,
                                  int h,
                                  int intervalMs,
                                  int maxFrames) {
        String bad = SnapshotSupport.validateArgs(
            url, w, h);
        if (bad != null) return bad;
        if (intervalMs < MIN_INTERVAL_MS
                || intervalMs > MAX_INTERVAL_MS)
            return "frame interval out of range ("
                + MIN_INTERVAL_MS + " to "
                + MAX_INTERVAL_MS + " ms)";
        if (maxFrames < MIN_FRAMES
                || maxFrames > MAX_FRAMES)
            return "frame count out of range ("
                + MIN_FRAMES + " to " + MAX_FRAMES
                + ")";
        return null;
    }

    /** True once the accumulated PNG bytes pass the
     * budget - the session finishes with the frames
     * it has rather than growing without bound. */
    static boolean budgetExceeded(long totalBytes) {
        return totalBytes > MAX_TOTAL_PNG_BYTES;
    }

    /** One frame, as the page pulls it: its index,
     * its real elapsed time since the first frame,
     * and the PNG as base64. */
    static String frameJson(int index, long elapsedMs,
                            String pngB64) {
        return "{\"frame\":" + index
            + ",\"t\":" + elapsedMs
            + ",\"png\":" + Json.quote(pngB64) + "}";
    }

    /** The terminal pull result: how many frames the
     * session holds in total, whether it ended early,
     * and the reason when there is one. Returned once
     * the frame queue is drained. */
    static String doneJson(int frames, boolean partial,
                           String error) {
        StringBuilder sb = new StringBuilder();
        sb.append("{\"done\":true,\"frames\":")
          .append(frames)
          .append(",\"partial\":").append(partial);
        if (error != null && !error.isEmpty())
            sb.append(",\"error\":")
              .append(Json.quote(error));
        sb.append("}");
        return sb.toString();
    }
}
