package com.ghostide.app;

import java.io.File;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Calendar;
import java.util.List;
import java.util.Map;

/** JVM proof suite for v3.55 scheduled backups:
    BackupSchedule slot math (the same fixtures as
    the Python suite - 2026-12-07 is a Monday,
    2026-12-13 a Sunday), the evaluate state
    machine, the prune plan, name/wskey/sanitize,
    and the BackupScheduleStore file round-trip.
    Run via run.sh. */
public class SbTest {
    static int ok = 0, fail = 0;
    static void check(boolean c, String label) {
        if (c) { ok++; System.out.println("  PASS " + label); }
        else { fail++; System.out.println("  FAIL " + label); }
    }

    static long localTs(int y, int mo, int d, int h,
            int mi) {
        Calendar c = Calendar.getInstance();
        c.set(y, mo - 1, d, h, mi, 0);
        c.set(Calendar.MILLISECOND, 0);
        return c.getTimeInMillis() / 1000L;
    }

    public static void main(String[] args)
            throws Exception {
        // Fixture sanity: the weekday the whole
        // suite's weekly cases lean on.
        Calendar probe = Calendar.getInstance();
        probe.set(2026, 11, 7, 12, 0, 0);
        check(probe.get(Calendar.DAY_OF_WEEK)
                == Calendar.MONDAY,
            "fixture: 2026-12-07 is a Monday");

        int D = BackupSchedule.DAILY,
            W = BackupSchedule.WEEKLY,
            O = BackupSchedule.OFF;

        // --- daily slots ---
        check(BackupSchedule.nextSlot(D, 0, 9, 30,
                localTs(2026, 12, 7, 9, 29))
            == localTs(2026, 12, 7, 9, 30),
            "daily: next is today's slot before it");
        check(BackupSchedule.latestSlot(D, 0, 9, 30,
                localTs(2026, 12, 7, 9, 29))
            == localTs(2026, 12, 6, 9, 30),
            "daily: latest is yesterday's before it");
        long onSlot = localTs(2026, 12, 7, 9, 30);
        check(BackupSchedule.latestSlot(D, 0, 9, 30,
                onSlot) == onSlot,
            "daily: latest includes the slot itself");
        check(BackupSchedule.nextSlot(D, 0, 9, 30,
                onSlot) == localTs(2026, 12, 8, 9, 30),
            "daily: next is strictly after the slot");

        // --- weekly slots + wrap (weekday 0 = Mon) ---
        check(BackupSchedule.nextSlot(W, 0, 9, 30,
                localTs(2026, 12, 13, 10, 0))
            == localTs(2026, 12, 14, 9, 30),
            "weekly: Sunday -> next is Monday");
        check(BackupSchedule.latestSlot(W, 0, 9, 30,
                localTs(2026, 12, 7, 10, 0))
            == localTs(2026, 12, 7, 9, 30),
            "weekly: latest is today's after it");
        check(BackupSchedule.nextSlot(W, 0, 9, 30,
                localTs(2026, 12, 7, 10, 0))
            == localTs(2026, 12, 14, 9, 30),
            "weekly: next wraps a full week");
        check(BackupSchedule.latestSlot(W, 0, 9, 30,
                localTs(2026, 12, 7, 8, 0))
            == localTs(2026, 11, 30, 9, 30),
            "weekly: latest reaches last week");

        // --- off ---
        check(BackupSchedule.nextSlot(O, 0, 9, 30,
                onSlot) == -1
            && BackupSchedule.latestSlot(O, 0, 9, 30,
                onSlot) == -1,
            "off: no slots");

        // --- evaluate ---
        long now = localTs(2026, 12, 7, 9, 35);
        long[] run = BackupSchedule.evaluate(D, 0, 9,
            30, 0, now, localTs(2026, 12, 7, 9, 0));
        check(run[0] == BackupSchedule.ACT_RUN
                && run[1] == onSlot,
            "evaluate: due after start runs");
        long[] missed = BackupSchedule.evaluate(D, 0,
            9, 30, 0, now, localTs(2026, 12, 7, 9, 34));
        check(missed[0] == BackupSchedule.ACT_MISSED
                && missed[1] == onSlot,
            "evaluate: due before start is missed");
        long[] none = BackupSchedule.evaluate(D, 0, 9,
            30, onSlot, now,
            localTs(2026, 12, 7, 9, 0));
        check(none[0] == BackupSchedule.ACT_NONE,
            "evaluate: accounted slot owes nothing");

        // --- prune plan ---
        List<String> names = new ArrayList<>();
        for (int i = 0; i < 10; i++)
            names.add(String.format("f%02d", i));
        check(BackupSchedule.prunePlan(names, 3)
                .equals(names.subList(0, 7)),
            "prune: keep 3 of 10 deletes the oldest 7");
        check(BackupSchedule.prunePlan(names, 1)
                .size() == 9,
            "prune: keep 1 leaves exactly one");
        check(BackupSchedule.prunePlan(names, 30)
                .isEmpty()
            && BackupSchedule.prunePlan(
                Arrays.asList("only"), 1).isEmpty(),
            "prune: never empties the set");

        // --- names / wskey / sanitize ---
        check(BackupSchedule.isSchedName(
                "ghostide-backup-sched-20261208"
                + "-093000.ghostbak"),
            "name: scheduled pattern matches");
        check(!BackupSchedule.isSchedName(
                "ghostide-backup-20261208"
                + "-093000.ghostbak"),
            "name: manual pattern does not match");
        check(BackupSchedule.wskey("abc").equals(
                "ba7816bf8f01cfea"),
            "wskey: SHA-256 vector");
        String san = BackupSchedule.sanitize(
            "boom at /secret/home/proj/backups now",
            "/secret/home/proj");
        check(!san.contains("/secret/home/proj")
                && san.contains("proj"),
            "sanitize: path collapses to folder name");

        // --- store round-trip ---
        File dir = new File(System.getProperty(
            "java.io.tmpdir"), "sbtest-" 
            + System.nanoTime());
        dir.mkdirs();
        File f = BackupScheduleStore.fileIn(dir);
        Map<String, Object> store =
            BackupScheduleStore.load(f);
        Map<String, Object> e =
            BackupScheduleStore.entry(store, "/x/ws");
        Map<String, Object> cfg =
            BackupScheduleStore.cfgOf(e);
        cfg.put("freq", "daily");
        cfg.put("hour", 3L);
        cfg.put("keep", 99L);  // clamps to 30 on entry
        e.put("cfg", cfg);
        BackupScheduleStore.record(store, "/x/ws",
            false, "reason one", null, "missed",
            1765000000L);
        BackupScheduleStore.save(f, store);
        Map<String, Object> back =
            BackupScheduleStore.load(f);
        Map<String, Object> e2 =
            BackupScheduleStore.entry(back, "/x/ws");
        Map<String, Object> cfg2 =
            BackupScheduleStore.cfgOf(e2);
        check("daily".equals(BackupScheduleStore
                .strOf(cfg2, "freq", "")),
            "store: cfg survives the round-trip");
        check(BackupScheduleStore.longOf(
                cfg2, "keep", 0) == 30,
            "store: keep clamps to 30");
        check(BackupScheduleStore.history(back).size()
                == 1,
            "store: history survives the round-trip");
        // A corrupt file loads as an empty store.
        java.nio.file.Files.write(f.toPath(),
            "{not json".getBytes("UTF-8"));
        check(BackupScheduleStore.workspaces(
                BackupScheduleStore.load(f)).isEmpty(),
            "store: corrupt file loads empty");
        // History caps at 50.
        Map<String, Object> s3 =
            BackupScheduleStore.load(f);
        for (int i = 0; i < 60; i++)
            BackupScheduleStore.record(s3, "/x/ws",
                true, "", "f", "schedule", 1000L + i);
        check(BackupScheduleStore.history(s3).size()
                == 50,
            "store: history caps at 50");

        System.out.println("SbTest: " + ok + " passed, "
            + fail + " failed");
        if (fail > 0) System.exit(1);
    }
}
