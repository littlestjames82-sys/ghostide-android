package com.ghostide.app;

import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.regex.Pattern;

/**
 * v3.55.0: scheduled encrypted backups - the pure
 * logic, mirrored exactly from server.py's SCHED
 * section and the web @@SCHEDBACKUP@@ block (the three
 * implementations share fixtures in their suites).
 *
 * A schedule config is (freq, weekday, hour, minute,
 * keep, onChargeOnly): freq OFF/DAILY/WEEKLY, weekday
 * ISO (0 = Monday .. 6 = Sunday), times local
 * wall-clock, epochs in SECONDS (the store file and
 * the API use seconds on both builds). Slots ignore
 * DST transitions, like the other two mirrors: a slot
 * is a local date at hour:minute.
 *
 * The state machine: a slot that comes due while the
 * scheduler is running RUNs; the newest unaccounted
 * slot from before the scheduler started is MISSED -
 * never run late, never back-dated; Run now is a
 * separate, user-stamped action.
 *
 * No Android types here: the JVM suites drive this
 * class directly.
 */
final class BackupSchedule {
    static final int OFF = 0, DAILY = 1, WEEKLY = 2;
    static final int ACT_NONE = 0, ACT_RUN = 1,
        ACT_MISSED = 2;
    static final int KEEP_DEFAULT = 7, KEEP_MAX = 30;
    static final int HISTORY_MAX = 50;

    static final Pattern SCHED_NAME = Pattern.compile(
        "^ghostide-backup-sched-\\d{8}-\\d{6}\\.ghostbak$");

    private BackupSchedule() {}

    static int freqOf(String s) {
        if ("daily".equals(s)) return DAILY;
        if ("weekly".equals(s)) return WEEKLY;
        return OFF;
    }

    static String freqName(int freq) {
        if (freq == DAILY) return "daily";
        if (freq == WEEKLY) return "weekly";
        return "off";
    }

    static int clamp(int v, int lo, int hi, int dflt) {
        return (v < lo || v > hi) ? dflt : v;
    }

    static int clampKeep(int keep) {
        if (keep < 1) return 1;
        if (keep > KEEP_MAX) return KEEP_MAX;
        return keep;
    }

    /* Calendar.DAY_OF_WEEK for an ISO weekday
       (0 = Mon .. 6 = Sun): Mon->2 .. Sat->7, Sun->1. */
    static int calDayOfWeek(int isoWeekday) {
        return isoWeekday == 6 ? Calendar.SUNDAY
            : isoWeekday + 2;
    }

    private static long slotOn(Calendar day, int hour,
            int minute) {
        Calendar c = (Calendar) day.clone();
        c.set(Calendar.HOUR_OF_DAY, hour);
        c.set(Calendar.MINUTE, minute);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        return c.getTimeInMillis() / 1000L;
    }

    /** The next slot strictly after afterSec, or -1
     *  when the schedule is off. */
    static long nextSlot(int freq, int weekday,
            int hour, int minute, long afterSec) {
        if (freq == OFF) return -1;
        Calendar day = Calendar.getInstance();
        day.setTimeInMillis(afterSec * 1000L);
        for (int add = 0; add < 9; add++) {
            Calendar d = (Calendar) day.clone();
            d.add(Calendar.DATE, add);
            if (freq == WEEKLY
                    && d.get(Calendar.DAY_OF_WEEK)
                        != calDayOfWeek(weekday))
                continue;
            long ts = slotOn(d, hour, minute);
            if (ts > afterSec) return ts;
        }
        return -1;
    }

    /** The most recent slot at or before nowSec, or
     *  -1 when the schedule is off. */
    static long latestSlot(int freq, int weekday,
            int hour, int minute, long nowSec) {
        if (freq == OFF) return -1;
        Calendar day = Calendar.getInstance();
        day.setTimeInMillis(nowSec * 1000L);
        for (int sub = 0; sub < 9; sub++) {
            Calendar d = (Calendar) day.clone();
            d.add(Calendar.DATE, -sub);
            if (freq == WEEKLY
                    && d.get(Calendar.DAY_OF_WEEK)
                        != calDayOfWeek(weekday))
                continue;
            long ts = slotOn(d, hour, minute);
            if (ts <= nowSec) return ts;
        }
        return -1;
    }

    /** {action, slot}: what the scheduler owes for
     *  one workspace. Mirrors sched_evaluate. */
    static long[] evaluate(int freq, int weekday,
            int hour, int minute, long lastSlot,
            long nowSec, long startedSec) {
        if (freq == OFF) return new long[]{ACT_NONE, -1};
        long slot = latestSlot(freq, weekday, hour,
            minute, nowSec);
        if (slot < 0 || slot <= lastSlot)
            return new long[]{ACT_NONE, -1};
        if (slot < startedSec)
            return new long[]{ACT_MISSED, slot};
        return new long[]{ACT_RUN, slot};
    }

    /** Which of the ascending-sorted scheduled
     *  backup names to delete so the newest `keep`
     *  survive. keep clamps to >= 1: the plan can
     *  never empty the set. Mirrors
     *  sched_prune_plan. */
    static List<String> prunePlan(List<String> namesAsc,
            int keep) {
        int k = Math.max(1, keep);
        List<String> out = new ArrayList<>();
        if (namesAsc.size() <= k) return out;
        out.addAll(namesAsc.subList(
            0, namesAsc.size() - k));
        return out;
    }

    static boolean isSchedName(String name) {
        return name != null
            && SCHED_NAME.matcher(name).matches();
    }

    /** First 16 hex of SHA-256 of the workspace
     *  path - the checkpoints wskey, reused as the
     *  passphrase store key (hex matches the token
     *  store's host pattern). */
    static String wskey(String absPath) {
        try {
            MessageDigest md = MessageDigest
                .getInstance("SHA-256");
            byte[] h = md.digest(absPath.getBytes(
                "UTF-8"));
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < 8; i++)
                sb.append(String.format(
                    "%02x", h[i] & 0xff));
            return sb.toString();
        } catch (Exception e) {
            return "ws";
        }
    }

    /** A failure reason safe for history and
     *  notifications: the workspace's absolute path
     *  collapses to its folder name. Mirrors
     *  _sched_sanitize. */
    static String sanitize(String reason, String wsPath) {
        String r = reason == null ? "" : reason;
        if (wsPath != null && !wsPath.isEmpty()
                && r.contains(wsPath)) {
            String name = wsPath;
            int slash = name.lastIndexOf('/');
            if (slash >= 0 && slash + 1 < name.length())
                name = name.substring(slash + 1);
            r = r.replace(wsPath, name);
        }
        return r.length() > 300 ? r.substring(0, 300) : r;
    }
}
