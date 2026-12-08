package com.ghostide.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;

import java.util.Map;

/**
 * v3.55.0: the Android alarm behind scheduled
 * backups. Framework AlarmManager only (no
 * AndroidX, no WorkManager): an inexact
 * setAndAllowWhileIdle for the next slot, so no
 * exact-alarm permission is needed - and none was
 * added; the manifest still carries exactly the
 * same 8 permissions.
 *
 * Honest limits, stated in the panel copy too:
 * alarms do not survive a reboot (re-arming on boot
 * would need RECEIVE_BOOT_COMPLETED, a permission
 * this build does not take), and a force-stopped
 * app fires nothing. So the alarm is re-armed every
 * time the app opens, after evaluateOnOpen has
 * marked whatever was missed; a slot Android
 * delivers late still runs, stamped with the actual
 * time.
 */
final class BackupAlarm {
    private static final int REQUEST = 35501;

    private BackupAlarm() {}

    private static PendingIntent intent(Context ctx) {
        Intent i = new Intent(ctx,
            BackupAlarmReceiver.class);
        return PendingIntent.getBroadcast(ctx, REQUEST,
            i, PendingIntent.FLAG_UPDATE_CURRENT
                | PendingIntent.FLAG_IMMUTABLE);
    }

    static void cancel(Context ctx) {
        try {
            AlarmManager am = (AlarmManager)
                ctx.getSystemService(
                    Context.ALARM_SERVICE);
            if (am != null) am.cancel(intent(ctx));
        } catch (Exception ignored) { }
    }

    /** (Re)arm for the phone workspace's next slot;
     *  cancels when paused or off. */
    static void arm(Context ctx) {
        try {
            String wsStr =
                BackupScheduleRunner.phoneWorkspace(ctx);
            Map<String, Object> store =
                BackupScheduleStore.load(
                    BackupScheduleStore.fileIn(
                        ctx.getFilesDir()));
            if (BackupScheduleStore.boolOf(
                    store, "pausedAll", false)) {
                cancel(ctx);
                return;
            }
            Map<String, Object> entry =
                BackupScheduleStore.entry(store, wsStr);
            Map<String, Object> cfg =
                BackupScheduleStore.cfgOf(entry);
            int freq = BackupSchedule.freqOf(
                BackupScheduleStore.strOf(
                    cfg, "freq", "off"));
            if (freq == BackupSchedule.OFF) {
                cancel(ctx);
                return;
            }
            long now = System.currentTimeMillis()
                / 1000L;
            long next = BackupSchedule.nextSlot(freq,
                (int) BackupScheduleStore.longOf(
                    cfg, "weekday", 0),
                (int) BackupScheduleStore.longOf(
                    cfg, "hour", 2),
                (int) BackupScheduleStore.longOf(
                    cfg, "minute", 0),
                now);
            if (next < 0) {
                cancel(ctx);
                return;
            }
            AlarmManager am = (AlarmManager)
                ctx.getSystemService(
                    Context.ALARM_SERVICE);
            if (am == null) return;
            am.setAndAllowWhileIdle(
                AlarmManager.RTC_WAKEUP, next * 1000L,
                intent(ctx));
        } catch (Exception ignored) { }
    }

    /** MainActivity's onCreate hook: account for
     *  what was missed while the app was away, then
     *  arm the next slot. Scheduling must never
     *  break app start, so everything is defensive. */
    static void onAppOpen(Context ctx) {
        try {
            BackupScheduleRunner.evaluateOnOpen(ctx);
        } catch (Throwable ignored) { }
        arm(ctx);
    }
}
