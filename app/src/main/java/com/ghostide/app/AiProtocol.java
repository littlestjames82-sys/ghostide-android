package com.ghostide.app;

/** Pure-logic Binder protocol constants for :ai_local (Phase 2).
 *  No Android deps so AiTest can pin them on the JVM.
 *  Hand-written Binder/Parcel, no AIDL. */
public final class AiProtocol {
    private AiProtocol() {}

    public static final String DESCRIPTOR =
        "com.ghostide.app.AiService";
    public static final String CALLBACK_DESCRIPTOR =
        "com.ghostide.app.AiCallback";
    public static final int VERSION = 1;

    /* Client -> AiService transaction codes. */
    public static final int TX_LOAD = 1;     // oneway, async result
    public static final int TX_GENERATE = 2; // oneway, streamed
    public static final int TX_STOP = 3;     // sync ack
    public static final int TX_FREE = 4;     // sync ack
    public static final int TX_STATUS = 5;   // sync reply
    public static final int TX_PING = 6;     // sync reply: VERSION

    /* AiService -> client callback codes (all oneway). */
    public static final int CB_ON_PIECE = 1;
    public static final int CB_ON_DONE = 2;
    public static final int CB_ON_LOAD = 3;

    /** Hard prompt cap: Parcel shares a ~1MB binder buffer.
     *  262144 chars worst-case ~512KB UTF-16 in parcel, safe.
     *  Phone prompts are budget-capped ~11k chars upstream;
     *  this only stops pathological payloads, plainly. */
    public static final int MAX_PROMPT_CHARS = 262144;

    /** Pieces larger than this are split service-side before
     *  the callback transact. */
    public static final int MAX_PIECE_CHARS = 32768;

    public static final String ERR_BUSY =
        "model is busy with another request";
    public static final String ERR_DIED =
        "model process died (likely out of memory) - retry";
    public static final String ERR_CRASH_LOOP =
        "model process died repeatedly - switch model or "
        + "reopen the app";
    public static final String ERR_NOT_BOUND =
        "model process could not be started";

    /** Null if prompt may cross IPC, else the plain error. */
    public static String promptError(String prompt) {
        if (prompt == null) return "empty prompt";
        if (prompt.length() > MAX_PROMPT_CHARS)
            return "prompt too large for on-device model ("
                + prompt.length() + " chars, cap "
                + MAX_PROMPT_CHARS + ")";
        return null;
    }

    /** Number of callback pieces a piece of this length
     *  splits into (never zero: empty piece still sends). */
    public static int pieceChunks(int len) {
        if (len <= MAX_PIECE_CHARS) return 1;
        return (len + MAX_PIECE_CHARS - 1) / MAX_PIECE_CHARS;
    }
}
