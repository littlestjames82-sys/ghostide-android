package com.ghostide.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.BatteryManager;

import java.util.Map;

/**
 * v3.55.0: the scheduled-backup alarm lands here.
 * The work runs on a worker thread (goAsync): the
 * newest due slot is accounted exactly once -
 *
 * - paused or off: nothing runs; the next slot is
 *   armed and that is all.
 * - on-charge schedule and the phone is not
 *   charging: the slot is recorded as deferred
 *   (shown as missed in the panel, Run now offered);
 *   no backup is made and none is faked.
 * - otherwise the backup runs through
 *   BackupScheduleRunner, and a FAILURE posts one
 *   notification in the v3.38 completion shape:
 *   Supervision's title/body for kind "backup" -
 *   the workspace folder name and the outcome, and
 *   nothing else. The reason lives in the panel
 *   history, never in the notification. Success is
 *   silent (history + the backup list entry).
 *
 * The receiver then re-arms for the next slot.
 * Unexported; the only sender is BackupAlarm's own
 * PendingIntent.
 */
public class BackupAlarmReceiver
        extends BroadcastReceiver {

    @Override
    public void onReceive(final Context ctx,
            Intent intent) {
        final PendingResult pending = goAsync();
        Thread t = new Thread(new Runnable() {
            @Override public void run() {
                try {
                    fire(ctx);
                } catch (Throwable ignored) {
                } finally {
                    try {
                        BackupAlarm.arm(ctx);
                    } catch (Throwable ignored) { }
                    pending.finish();
                }
            }
        }, "ghostide-backup-alarm");
        t.setDaemon(true);
        t.start();
    }

    private void fire(Context ctx) {
        String wsStr =
            BackupScheduleRunner.phoneWorkspace(ctx);
        Map<String, Object> store =
            BackupScheduleStore.load(
                BackupScheduleStore.fileIn(
                    ctx.getFilesDir()));
        if (BackupScheduleStore.boolOf(
                store, "pausedAll", false))
            return;
        Map<String, Object> entry =
            BackupScheduleStore.entry(store, wsStr);
        Map<String, Object> cfg =
            BackupScheduleStore.cfgOf(entry);
        int freq = BackupSchedule.freqOf(
            BackupScheduleStore.strOf(cfg, "freq",
                "off"));
        if (freq == BackupSchedule.OFF) return;
        int weekday = (int) BackupScheduleStore.longOf(
            cfg, "weekday", 0);
        int hour = (int) BackupScheduleStore.longOf(
            cfg, "hour", 2);
        int minute = (int) BackupScheduleStore.longOf(
            cfg, "minute", 0);
        long now = System.currentTimeMillis() / 1000L;
        long slot = BackupSchedule.latestSlot(freq,
            weekday, hour, minute, now);
        long lastSlot = BackupScheduleStore.longOf(
            entry, "lastSlot", 0);
        if (slot < 0 || slot <= lastSlot) return;
        if (BackupScheduleStore.boolOf(
                cfg, "onChargeOnly", false)
                && !isCharging(ctx)) {
            BackupScheduleRunner.markDeferred(
                ctx, wsStr, slot);
            return;
        }
        Map<String, Object> rec =
            BackupScheduleRunner.runOne(
                ctx, wsStr, slot, "schedule");
        if (!BackupScheduleStore.boolOf(
                rec, "ok", false)) {
            String name = BackupScheduleStore.strOf(
                rec, "name", "workspace");
            postFailure(ctx, name, slot);
        }
    }

    private boolean isCharging(Context ctx) {
        try {
            Intent batt = ctx.registerReceiver(null,
                new IntentFilter(
                    Intent.ACTION_BATTERY_CHANGED));
            if (batt == null) return false;
            int status = batt.getIntExtra(
                BatteryManager.EXTRA_STATUS, -1);
            return status
                    == BatteryManager.BATTERY_STATUS_CHARGING
                || status
                    == BatteryManager.BATTERY_STATUS_FULL;
        } catch (Exception e) {
            return false;
        }
    }

    /* The v3.38 shape: kind + name + outcome only,
       on the shared Done channel, grouped with the
       other completions. No reason, no path, no
       file content - those live in the panel. */
    private void postFailure(Context ctx, String name,
            long slot) {
        try {
            NotificationManager nm =
                (NotificationManager) ctx
                    .getSystemService(
                        Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            if (nm.getNotificationChannel(
                    Supervision.DONE_CHANNEL) == null) {
                NotificationChannel ch =
                    new NotificationChannel(
                        Supervision.DONE_CHANNEL,
                        Supervision.DONE_CHANNEL_NAME,
                        NotificationManager
                            .IMPORTANCE_DEFAULT);
                nm.createNotificationChannel(ch);
            }
            Intent open = new Intent(ctx,
                MainActivity.class);
            open.putExtra(Supervision.EXTRA_COMPLETION,
                "backup");
            int id = 7000 + (int) (slot % 100000L);
            PendingIntent pi = PendingIntent
                .getActivity(ctx, id, open,
                    PendingIntent.FLAG_UPDATE_CURRENT
                        | PendingIntent
                            .FLAG_IMMUTABLE);
            Notification n = new Notification.Builder(
                    ctx, Supervision.DONE_CHANNEL)
                .setSmallIcon(
                    android.R.drawable.stat_notify_error)
                .setContentTitle(Supervision.doneTitle(
                    "backup", false))
                .setContentText(Supervision.doneBody(
                    name, false))
                .setGroup(Supervision.DONE_GROUP)
                .setAutoCancel(true)
                .setContentIntent(pi)
                .build();
            nm.notify(id, n);
        } catch (Exception ignored) { }
    }
}
