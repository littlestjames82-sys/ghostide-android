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
 * v3.62.0: multi-root workspaces, phone side.
 *
 * The phone's workspace is fixed (filesDir/workspace) -
 * that stays the PRIMARY root. Extra roots are named
 * folders the user creates inside the app's own storage
 * (filesDir/mroots/<id>), so no new permission and no
 * SAF dance are involved. This store is only the
 * registry: filesDir/mroots.json holds [{"id","name"}];
 * the folder for a root is derived from its id.
 *
 * Removing a root unregisters it; its folder and files
 * stay in app storage (the panel copy says so) - the
 * registry never deletes user files.
 *
 * The pure rules (id shape, id allocation, name
 * validation, JSON round-trip) are static and Android-
 * free so the JVM suites drive them directly; the
 * IdeServer glue adds file IO under one lock.
 */
final class RootsStore {
    static final String PRIMARY_ID = "primary";

    private RootsStore() {}

    static File fileIn(File filesDir) {
        return new File(filesDir, "mroots.json");
    }

    static File rootsDir(File filesDir) {
        return new File(filesDir, "mroots");
    }

    static File rootDir(File filesDir, String id) {
        return new File(rootsDir(filesDir), id);
    }

    static boolean isRootId(String id) {
        if (id == null || id.length() < 2 || id.charAt(0) != 'r')
            return false;
        for (int i = 1; i < id.length(); i++)
            if (!Character.isDigit(id.charAt(i))) return false;
        return true;
    }

    /** First free id: r2, r3, ... (r1 is never used, so a
     *  generated id can never shadow the primary's slot
     *  in a sorted list). */
    static String nextId(List<Map<String, Object>> entries) {
        int n = 2;
        while (true) {
            String cand = "r" + n;
            boolean used = false;
            for (Map<String, Object> e : entries) {
                if (cand.equals(Json.str(e, "id", ""))) {
                    used = true;
                    break;
                }
            }
            if (!used) return cand;
            n++;
        }
    }

    static String checkName(String name) {
        String n = name == null ? "" : name.trim();
        if (n.isEmpty()) return null;
        if (n.length() > 60) return null;
        return n;
    }

    /** Parse the registry text; anything malformed reads
     *  as an empty registry (a corrupt store must not
     *  take the file APIs down with it). Entries with a
     *  bad id or an empty name are dropped. */
    static List<Map<String, Object>> parse(String text) {
        List<Map<String, Object>> out = new ArrayList<>();
        if (text == null || text.trim().isEmpty()) return out;
        Object v;
        try {
            v = Json.parse(text);
        } catch (Exception e) {
            return out;
        }
        if (!(v instanceof List)) return out;
        for (Object o : (List<?>) v) {
            if (!(o instanceof Map)) continue;
            Map<String, Object> e = Json.obj(o);
            String id = Json.str(e, "id", "");
            String name = checkName(Json.str(e, "name", ""));
            if (!isRootId(id) || name == null) continue;
            Map<String, Object> clean =
                new LinkedHashMap<>();
            clean.put("id", id);
            clean.put("name", name);
            out.add(clean);
        }
        return out;
    }

    static String toJson(List<Map<String, Object>> entries) {
        StringBuilder b = new StringBuilder("[");
        for (int i = 0; i < entries.size(); i++) {
            if (i > 0) b.append(',');
            Map<String, Object> e = entries.get(i);
            b.append("{\"id\":")
             .append(Json.quote(Json.str(e, "id", "")))
             .append(",\"name\":")
             .append(Json.quote(Json.str(e, "name", "")))
             .append("}");
        }
        return b.append(']').toString();
    }

    /* ---------- file IO (server glue) ---------- */

    static synchronized List<Map<String, Object>> load(
            File filesDir) {
        File f = fileIn(filesDir);
        if (!f.isFile()) return new ArrayList<>();
        try {
            FileInputStream in = new FileInputStream(f);
            try {
                byte[] buf = new byte[(int) f.length()];
                int off = 0;
                int r;
                while ((r = in.read(buf, off,
                        buf.length - off)) > 0) off += r;
                return parse(new String(buf, 0, off,
                    StandardCharsets.UTF_8));
            } finally {
                in.close();
            }
        } catch (Exception e) {
            return new ArrayList<>();
        }
    }

    static synchronized void save(File filesDir,
            List<Map<String, Object>> entries)
            throws java.io.IOException {
        File f = fileIn(filesDir);
        File tmp = new File(filesDir, "mroots.json.tmp");
        FileOutputStream out = new FileOutputStream(tmp);
        try {
            out.write(toJson(entries).getBytes(
                StandardCharsets.UTF_8));
        } finally {
            out.close();
        }
        if (!tmp.renameTo(f))
            throw new java.io.IOException(
                "could not save the roots registry");
    }
}
