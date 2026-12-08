package com.ghostide.app;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * v3.55.0: the scheduled-backup store file
 * (filesDir/backup-schedules.json) - the same shape
 * as the desktop's DATA_DIR copy:
 *
 *   {"pausedAll": bool,
 *    "workspaces": {"<abs path>": {
 *        "cfg": {"freq": "daily"|"weekly"|"off",
 *                "weekday": 0-6, "hour": 0-23,
 *                "minute": 0-59, "keep": 1-30,
 *                "onChargeOnly": bool},
 *        "lastSlot": sec, "lastRunTs": sec,
 *        "lastOk": bool, "lastReason": str,
 *        "missedSlot": sec|null,
 *        "lastRestoreTs": sec|null,
 *        "lastRestoreFile": str}},
 *    "history": [{"ts", "workspace", "name", "ok",
 *                 "reason", "file", "source"}]}
 *
 * The passphrase is NOT here: it lives in the
 * Keystore token store (GitTokenKeystore.forBackup),
 * keyed by the workspace's wskey. This file only ever
 * records THAT one is saved, via the API layer.
 *
 * All access is load-modify-save under one static
 * lock (the HTTP threads, the alarm receiver and the
 * activity all live in this process). Epochs are
 * seconds, like the desktop store. No Android types:
 * the JVM suites drive it against a temp folder.
 */
final class BackupScheduleStore {
    private static final Object LOCK = new Object();

    private BackupScheduleStore() {}

    static File fileIn(File filesDir) {
        return new File(filesDir, "backup-schedules.json");
    }

    /* ---------- typed getters (Json.num is int-only;
       epochs need long) ---------- */

    static long longOf(Map<String, Object> m, String key,
            long dflt) {
        Object v = m == null ? null : m.get(key);
        return v instanceof Number
            ? ((Number) v).longValue() : dflt;
    }

    static boolean boolOf(Map<String, Object> m,
            String key, boolean dflt) {
        Object v = m == null ? null : m.get(key);
        return v instanceof Boolean
            ? (Boolean) v : dflt;
    }

    static String strOf(Map<String, Object> m,
            String key, String dflt) {
        Object v = m == null ? null : m.get(key);
        return v instanceof String ? (String) v : dflt;
    }

    /* ---------- shape ---------- */

    static Map<String, Object> defaultCfg() {
        Map<String, Object> cfg = new LinkedHashMap<>();
        cfg.put("freq", "off");
        cfg.put("weekday", 0L);
        cfg.put("hour", 2L);
        cfg.put("minute", 0L);
        cfg.put("keep",
            (long) BackupSchedule.KEEP_DEFAULT);
        cfg.put("onChargeOnly", Boolean.FALSE);
        return cfg;
    }

    /** A validated cfg map: unknown freq -> off,
     *  numbers clamped (BackupSchedule rules). */
    static Map<String, Object> cleanCfg(
            Map<String, Object> raw) {
        Map<String, Object> cfg = defaultCfg();
        if (raw == null) return cfg;
        int freq = BackupSchedule.freqOf(
            strOf(raw, "freq", "off"));
        cfg.put("freq", BackupSchedule.freqName(freq));
        cfg.put("weekday", (long) BackupSchedule.clamp(
            (int) longOf(raw, "weekday", 0), 0, 6, 0));
        cfg.put("hour", (long) BackupSchedule.clamp(
            (int) longOf(raw, "hour", 2), 0, 23, 2));
        cfg.put("minute", (long) BackupSchedule.clamp(
            (int) longOf(raw, "minute", 0), 0, 59, 0));
        cfg.put("keep", (long) BackupSchedule.clampKeep(
            (int) longOf(raw, "keep",
                BackupSchedule.KEEP_DEFAULT)));
        cfg.put("onChargeOnly",
            boolOf(raw, "onChargeOnly", false));
        return cfg;
    }

    @SuppressWarnings("unchecked")
    static Map<String, Object> workspaces(
            Map<String, Object> store) {
        Object v = store.get("workspaces");
        if (!(v instanceof Map)) {
            v = new LinkedHashMap<String, Object>();
            store.put("workspaces", v);
        }
        return (Map<String, Object>) v;
    }

    @SuppressWarnings("unchecked")
    static List<Object> history(
            Map<String, Object> store) {
        Object v = store.get("history");
        if (!(v instanceof List)) {
            v = new ArrayList<Object>();
            store.put("history", v);
        }
        return (List<Object>) v;
    }

    /** The per-workspace entry, created (with a clean
     *  cfg) when absent. Mutates the store map. */
    @SuppressWarnings("unchecked")
    static Map<String, Object> entry(
            Map<String, Object> store, String ws) {
        Map<String, Object> all = workspaces(store);
        Object v = all.get(ws);
        Map<String, Object> e;
        if (v instanceof Map) {
            e = (Map<String, Object>) v;
        } else {
            e = new LinkedHashMap<>();
            all.put(ws, e);
        }
        Object c = e.get("cfg");
        e.put("cfg", cleanCfg(
            c instanceof Map
                ? (Map<String, Object>) c : null));
        return e;
    }

    @SuppressWarnings("unchecked")
    static Map<String, Object> cfgOf(
            Map<String, Object> entry) {
        Object c = entry.get("cfg");
        return c instanceof Map
            ? (Map<String, Object>) c : defaultCfg();
    }

    /** Append a history entry and cap the list.
     *  Reason is sanitized by the caller where it is
     *  produced (BackupSchedule.sanitize); the entry
     *  carries file+line-free facts only. */
    static Map<String, Object> record(
            Map<String, Object> store, String ws,
            boolean ok, String reason, String file,
            String source, long tsSec) {
        Map<String, Object> h = new LinkedHashMap<>();
        h.put("ts", (double) tsSec);
        h.put("workspace", ws);
        String name = ws;
        int slash = name.lastIndexOf('/');
        if (slash >= 0 && slash + 1 < name.length())
            name = name.substring(slash + 1);
        h.put("name", name);
        h.put("ok", ok);
        h.put("reason", reason == null ? "" : reason);
        h.put("file", file);
        h.put("source", source);
        List<Object> hist = history(store);
        hist.add(h);
        while (hist.size() > BackupSchedule.HISTORY_MAX)
            hist.remove(0);
        return h;
    }

    /* ---------- file IO ---------- */

    static Map<String, Object> load(File f) {
        synchronized (LOCK) {
            Map<String, Object> store =
                new LinkedHashMap<>();
            store.put("pausedAll", Boolean.FALSE);
            store.put("workspaces",
                new LinkedHashMap<String, Object>());
            store.put("history", new ArrayList<Object>());
            try {
                if (f.isFile()) {
                    String text = new String(readAll(f),
                        StandardCharsets.UTF_8);
                    Object parsed = Json.parse(text);
                    if (parsed instanceof Map) {
                        @SuppressWarnings("unchecked")
                        Map<String, Object> m =
                            (Map<String, Object>) parsed;
                        store.putAll(m);
                    }
                }
            } catch (Exception ignored) { }
            store.put("pausedAll",
                boolOf(store, "pausedAll", false));
            workspaces(store);
            history(store);
            return store;
        }
    }

    static void save(File f,
            Map<String, Object> store) {
        synchronized (LOCK) {
            try {
                File tmp = new File(f.getParentFile(),
                    f.getName() + ".tmp");
                StringBuilder sb = new StringBuilder();
                writeValue(sb, store);
                FileOutputStream out =
                    new FileOutputStream(tmp);
                out.write(sb.toString().getBytes(
                    StandardCharsets.UTF_8));
                out.close();
                if (!tmp.renameTo(f)) {
                    FileOutputStream out2 =
                        new FileOutputStream(f);
                    out2.write(sb.toString().getBytes(
                        StandardCharsets.UTF_8));
                    out2.close();
                    tmp.delete();
                }
            } catch (Exception ignored) { }
        }
    }

    private static byte[] readAll(File f)
            throws Exception {
        FileInputStream in = new FileInputStream(f);
        try {
            byte[] buf = new byte[(int) f.length()];
            int off = 0, n;
            while (off < buf.length
                    && (n = in.read(buf, off,
                        buf.length - off)) > 0)
                off += n;
            byte[] out = new byte[off];
            System.arraycopy(buf, 0, out, 0, off);
            return out;
        } finally {
            in.close();
        }
    }

    /* Minimal serializer for the store's own shape
       (maps, lists, strings, numbers, booleans,
       null). Numbers that are whole print without a
       fraction so the file reads like the desktop's. */
    static void writeValue(StringBuilder sb, Object v) {
        if (v == null) {
            sb.append("null");
        } else if (v instanceof String) {
            sb.append(Json.quote((String) v));
        } else if (v instanceof Boolean) {
            sb.append(v.toString());
        } else if (v instanceof Number) {
            double d = ((Number) v).doubleValue();
            if (d == Math.floor(d)
                    && Math.abs(d) < 1e15)
                sb.append(Long.toString((long) d));
            else
                sb.append(Double.toString(d));
        } else if (v instanceof Map) {
            sb.append("{");
            boolean first = true;
            @SuppressWarnings("unchecked")
            Map<String, Object> m =
                (Map<String, Object>) v;
            for (Map.Entry<String, Object> e
                    : m.entrySet()) {
                if (!first) sb.append(",");
                first = false;
                sb.append(Json.quote(e.getKey()))
                    .append(":");
                writeValue(sb, e.getValue());
            }
            sb.append("}");
        } else if (v instanceof List) {
            sb.append("[");
            boolean first = true;
            for (Object o : (List<?>) v) {
                if (!first) sb.append(",");
                first = false;
                writeValue(sb, o);
            }
            sb.append("]");
        } else {
            sb.append(Json.quote(String.valueOf(v)));
        }
    }
}
