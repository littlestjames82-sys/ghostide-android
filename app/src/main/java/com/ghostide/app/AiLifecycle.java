package com.ghostide.app;

/** Pure-logic state machine for :ai_local (Phase 1). No Android deps.
 *  Phase 1 runs in-process; decisions here drive Phase 2/3. */
public final class AiLifecycle {
    public enum State { ABSENT, BOUND_IDLE, LOADING, LOADED, GENERATING }
    public static final long DEFAULT_IDLE_MS = 60000L;
    public static final int MAX_DEATHS = 3;
    public static final long DEATH_WINDOW_MS = 300000L;

    private State state = State.ABSENT;
    private int pins = 0;
    private long lastUsedMs = 0;
    private final long[] deaths = new long[MAX_DEATHS];
    private int deathCount = 0;

    public synchronized State state() { return state; }
    public synchronized void bound() { if (state == State.ABSENT) state = State.BOUND_IDLE; }
    public synchronized void loading() { state = State.LOADING; }
    public synchronized void loaded(long now) { state = State.LOADED; lastUsedMs = now; }
    public synchronized void generating() { state = State.GENERATING; }
    public synchronized void generated(long now) { state = State.LOADED; lastUsedMs = now; }
    public synchronized void freed() { state = State.BOUND_IDLE; }
    public synchronized void absent() { state = State.ABSENT; }
    public synchronized void pin() { pins++; }
    public synchronized void unpin() { if (pins > 0) pins--; }
    public synchronized int pins() { return pins; }

    public synchronized long lastUsedMs() { return lastUsedMs; }

    /** Settings pref aiLocalIdleSeconds -> ms. 0/negative =
     *  never; positive clamped 10s..1h so a bad pref cannot
     *  thrash reloads or pin memory forever. Default 60. */
    public static long idleMsForSeconds(int seconds) {
        if (seconds <= 0) return 0;
        if (seconds < 10) seconds = 10;
        if (seconds > 3600) seconds = 3600;
        return seconds * 1000L;
    }

    /** Ms until idle check should fire, or -1 = do not
     *  schedule (never / not loaded). Pinned: recheck after
     *  a full idle window (unpin also reschedules). */
    public synchronized long idleCheckDelayMs(long now,
            long idleMs) {
        if (idleMs <= 0 || state != State.LOADED) return -1;
        if (pins > 0) return idleMs;
        long left = lastUsedMs + idleMs - now;
        return left > 0 ? left : 0;
    }

    /* ComponentCallbacks2 levels, mirrored pure-logic. */
    public static final int TRIM_RUNNING_CRITICAL = 15;
    public static final int TRIM_BACKGROUND = 40;

    /** Trim unload: critical/background pressure, never
     *  mid-generation (that request owns the model). */
    public static boolean shouldTrimUnload(int level,
            boolean generating) {
        return !generating && (level == TRIM_BACKGROUND
            || level >= TRIM_RUNNING_CRITICAL);
    }

    /** Idle unload due? Only loaded, unpinned, past timeout. */
    public synchronized boolean idleDue(long now, long idleMs) {
        return state == State.LOADED && pins == 0 && idleMs > 0
            && now - lastUsedMs >= idleMs;
    }

    /** Record process death; returns true if crash-loop guard trips
     *  (stop auto-retry). Death while idle does not count. */
    public synchronized boolean recordDeath(long now, boolean wasActive) {
        state = State.ABSENT;
        if (!wasActive) return false;
        if (deathCount < MAX_DEATHS) deaths[deathCount++] = now;
        else { System.arraycopy(deaths, 1, deaths, 0, MAX_DEATHS - 1);
               deaths[MAX_DEATHS - 1] = now; }
        return deathCount >= MAX_DEATHS
            && now - deaths[0] <= DEATH_WINDOW_MS;
    }
}
