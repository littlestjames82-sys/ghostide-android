package com.ghostide.app;

import android.content.Context;

import java.io.File;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;

/**
 * v3.55.0: runs scheduled backups on the phone and
 * keeps the store's books - the mirror of server.py's
 * _sched_run_one / _sched_mark_missed. Used by the
 * HTTP routes (Run now), the alarm receiver (a due
 * slot) and the app-open evaluation (missed slots).
 *
 * A run goes through BackupService.createBackup -
 * the manual backup's own code path - so a scheduled
 * backup is the same envelope format, produced the
 * same way; only the file name differs
 * (ghostide-backup-sched-<stamp>.ghostbak), which is
 * what tags it in the backup list and what retention
 * may prune. Retention prunes scheduled files only,
 * to the newest cfg.keep, and never below one.
 *
 * The passphrase comes from the Keystore token store
 * (GitTokenKeystore.forBackup, keyed by the
 * workspace's wskey); it is never in the schedules
 * JSON, never in web storage, and a failure reason is
 * sanitized (BackupSchedule.sanitize) before it is
 * recorded, so no absolute path reaches the history
 * or a notification.
 */
final class BackupScheduleRunner {
    private BackupScheduleRunner() {}

    private static final BackupService.JsonSink NO_SINK =
        new BackupService.JsonSink() {
            @Override public void send(OutputStream out,
                    String json) { }
            @Override public void send(OutputStream out,
                    int status, String json) { }
        };

    static String phoneWorkspace(Context ctx) {
        return new File(ctx.getFilesDir(), "workspace")
            .getAbsolutePath();
    }

    private static File storeFile(Context ctx) {
        return BackupScheduleStore.fileIn(
            ctx.getFilesDir());
    }

    /** One scheduled (or Run-now) backup. Never
     *  throws: the outcome is recorded in the store
     *  and the history entry is returned. */
    static Map<String, Object> runOne(Context ctx,
            String wsStr, long slotSec, String source) {
        int keep = BackupSchedule.KEEP_DEFAULT;
        String pw = null;
        synchronized (BackupScheduleStore.class) {
            Map<String, Object> store =
                BackupScheduleStore.load(storeFile(ctx));
            Map<String, Object> entry =
                BackupScheduleStore.entry(store, wsStr);
            keep = (int) BackupScheduleStore.longOf(
                BackupScheduleStore.cfgOf(entry), "keep",
                BackupSchedule.KEEP_DEFAULT);
        }
        try {
            pw = GitTokenKeystore.forBackup(ctx)
                .tokenFor(BackupSchedule.wskey(wsStr));
        } catch (Exception ignored) { }
        boolean ok = false;
        String reason = "";
        String fname = null;
        File ws = new File(wsStr);
        if (pw == null) {
            reason = "no schedule passphrase is saved "
                + "for this workspace";
        } else if (!ws.isDirectory()) {
            reason = "the workspace folder no longer "
                + "exists";
        } else {
            try {
                BackupService svc = new BackupService(
                    ws, NO_SINK, IdeServer.VERSION);
                BackupService.Result r =
                    svc.createBackup(pw, true);
                fname = r.name;
                ok = true;
            } catch (Exception e) {
                reason = e.getMessage() == null
                    ? e.toString() : e.getMessage();
            }
        }
        Map<String, Object> rec;
        synchronized (BackupScheduleStore.class) {
            Map<String, Object> store =
                BackupScheduleStore.load(storeFile(ctx));
            Map<String, Object> entry =
                BackupScheduleStore.entry(store, wsStr);
            long now = System.currentTimeMillis()
                / 1000L;
            entry.put("lastRunTs", (double) now);
            entry.put("lastOk", ok);
            entry.put("lastReason",
                BackupSchedule.sanitize(reason, wsStr));
            if (slotSec > 0) {
                long prev = BackupScheduleStore.longOf(
                    entry, "lastSlot", 0);
                entry.put("lastSlot",
                    (double) Math.max(prev, slotSec));
            }
            if (ok) entry.put("missedSlot", null);
            rec = BackupScheduleStore.record(store,
                wsStr, ok,
                BackupSchedule.sanitize(reason, wsStr),
                fname, source, now);
            BackupScheduleStore.save(storeFile(ctx),
                store);
        }
        if (ok) prune(ws, keep);
        return rec;
    }

    /** Prune scheduled backups in one workspace to
     *  the newest `keep`. Manual backups are never
     *  matched by the name pattern. */
    static void prune(File ws, int keep) {
        File bdir = new File(ws, "backups");
        if (!bdir.isDirectory()) return;
        List<String> names = new ArrayList<>();
        File[] files = bdir.listFiles();
        if (files == null) return;
        for (File f : files) {
            if (f.isFile()
                    && BackupSchedule.isSchedName(
                        f.getName()))
                names.add(f.getName());
        }
        Collections.sort(names);
        for (String name : BackupSchedule.prunePlan(
                names, keep)) {
            try {
                new File(bdir, name).delete();
            } catch (Exception ignored) { }
        }
    }

    /** Record a slot as missed: it passed while the
     *  app could not run it. Never runs it late. */
    static void markMissed(Context ctx, String wsStr,
            long slotSec) {
        synchronized (BackupScheduleStore.class) {
            Map<String, Object> store =
                BackupScheduleStore.load(storeFile(ctx));
            Map<String, Object> entry =
                BackupScheduleStore.entry(store, wsStr);
            long prev = BackupScheduleStore.longOf(
                entry, "lastSlot", 0);
            entry.put("lastSlot",
                (double) Math.max(prev, slotSec));
            entry.put("missedSlot", (double) slotSec);
            BackupScheduleStore.record(store, wsStr,
                false,
                "missed: GhostIDE was not running at "
                    + "the scheduled time",
                null, "missed", slotSec);
            BackupScheduleStore.save(storeFile(ctx),
                store);
        }
    }

    /** Record a deferral (on-charge schedule, phone
     *  not charging): the slot is accounted as
     *  missed and the reason says why. */
    static void markDeferred(Context ctx, String wsStr,
            long slotSec) {
        synchronized (BackupScheduleStore.class) {
            Map<String, Object> store =
                BackupScheduleStore.load(storeFile(ctx));
            Map<String, Object> entry =
                BackupScheduleStore.entry(store, wsStr);
            long prev = BackupScheduleStore.longOf(
                entry, "lastSlot", 0);
            entry.put("lastSlot",
                (double) Math.max(prev, slotSec));
            entry.put("missedSlot", (double) slotSec);
            BackupScheduleStore.record(store, wsStr,
                false,
                "deferred: the phone is not charging",
                null, "deferred", slotSec);
            BackupScheduleStore.save(storeFile(ctx),
                store);
        }
    }

    /** App-open evaluation for the phone workspace:
     *  the newest unaccounted slot from before this
     *  start is marked missed (a run is impossible
     *  here - any past slot predates the start by
     *  construction of the check). */
    static void evaluateOnOpen(Context ctx) {
        String wsStr = phoneWorkspace(ctx);
        synchronized (BackupScheduleStore.class) {
            Map<String, Object> store =
                BackupScheduleStore.load(storeFile(ctx));
            if (BackupScheduleStore.boolOf(
                    store, "pausedAll", false))
                return;
            Map<String, Object> entry =
                BackupScheduleStore.entry(store, wsStr);
            Map<String, Object> cfg =
                BackupScheduleStore.cfgOf(entry);
            int freq = BackupSchedule.freqOf(
                BackupScheduleStore.strOf(
                    cfg, "freq", "off"));
            if (freq == BackupSchedule.OFF) return;
            long now = System.currentTimeMillis()
                / 1000L;
            long[] act = BackupSchedule.evaluate(
                freq,
                (int) BackupScheduleStore.longOf(
                    cfg, "weekday", 0),
                (int) BackupScheduleStore.longOf(
                    cfg, "hour", 2),
                (int) BackupScheduleStore.longOf(
                    cfg, "minute", 0),
                BackupScheduleStore.longOf(
                    entry, "lastSlot", 0),
                now, now);
            if (act[0] == BackupSchedule.ACT_MISSED)
                markMissed(ctx, wsStr, act[1]);
        }
    }
}
